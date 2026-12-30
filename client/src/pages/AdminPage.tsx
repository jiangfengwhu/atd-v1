import type { SiteAnnouncementStatus } from '@shared/site-announcements';
import {
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  ExternalLink,
  FileText,
  Flag,
  Key,
  Loader2,
  Lock,
  LogOut,
  Megaphone,
  MessageSquare,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  Settings,
  ShieldAlert,
  Ticket,
  Trash2,
  TrendingUp,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import * as React from 'react';
import { AdminAnnouncementsPanel } from '@/components/AdminAnnouncementsPanel';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { ImageLightboxDialog } from '@/components/ImageLightboxDialog';
import { ThemeSwitcher } from '@/components/ThemeSwitcher';
import {
  TICKET_STATUS_META,
  TicketStatusBadge,
} from '@/components/TicketStatusBadge';
import { Badge } from '@/components/ui/badge';
import { Banner } from '@/components/ui/banner';
import { Button, type ButtonProps } from '@/components/ui/button';
import { Input, Textarea } from '@/components/ui/input';
import { useToast } from '@/components/ui/toast';
import { useTheme } from '@/hooks/useTheme';
import {
  type AdminFeedbackTicketItem,
  type AdminPostItem,
  type AdminReportItem,
  type AdminSettings,
  type AdminSiteAnnouncementCounts,
  type AdminSiteAnnouncementItem,
  type AdminTrendsStatusResponse,
  adminApi,
  type TrendFilterMode,
  type TrendGeo,
} from '@/lib/adminApi';
import {
  ApiError,
  resetUnauthorizedThrottle,
  subscribeUnauthorized,
} from '@/lib/apiClient';
import type {
  FeedbackTicketStatus,
  PostImageItem,
  ReportStatus,
  ReportTargetType,
} from '@/lib/apiTypes';
import {
  ADMIN_TABS,
  type AdminTab,
  buildAdminTabHref,
  buildModerationListHref,
  buildPostHref,
  buildUserHref,
  DEFAULT_ADMIN_TAB,
  isAdminTab,
  parseAdminTab,
} from '@/lib/routes';
import { syncPrivatePageSeoHead } from '@/lib/seo-head';
import { cn, formatRelativeTime } from '@/lib/utils';

const ADMIN_POSTS_PAGE_SIZE = 20;
const ADMIN_REPORTS_PAGE_SIZE = 20;
const MAX_REPORT_SNAPSHOT_IMAGES = 4;
const REPORT_SNAPSHOT_COLLAPSE_CHARS = 160;
const REPORT_SNAPSHOT_COLLAPSE_LINES = 4;

const TREND_TOPIC_STATUS_LABELS: Record<string, string> = {
  observed: '仅观测',
  published: '已发布',
  filtered: '已过滤',
  skipped: '已跳过',
  removed: '已清理',
};

interface ReportTargetTypeMeta {
  label: string;
  deletable: boolean;
  deleteActionLabel?: string;
  deleteConfirmTitle?: string;
}

const REPORT_TARGET_TYPE_META: Record<ReportTargetType, ReportTargetTypeMeta> =
  {
    post: {
      label: '动态',
      deletable: true,
      deleteActionLabel: '删帖并结案',
      deleteConfirmTitle: '确认删除被举报动态并结案？',
    },
    comment: {
      label: '评论',
      deletable: true,
      deleteActionLabel: '删评并结案',
      deleteConfirmTitle: '确认删除被举报评论并结案？',
    },
    user: {
      label: '用户',
      deletable: false,
    },
    message: {
      label: '私信',
      deletable: false,
    },
    moderation_list: {
      label: '治理名单',
      deletable: true,
      deleteActionLabel: '删除名单并结案',
      deleteConfirmTitle: '确认删除被举报治理名单并结案？',
    },
  };

const REPORT_TYPE_FILTER_OPTIONS: ReadonlyArray<{
  key: 'all' | ReportTargetType;
  label: string;
}> = [
  { key: 'all', label: '全部类型' },
  { key: 'post', label: REPORT_TARGET_TYPE_META.post.label },
  { key: 'comment', label: REPORT_TARGET_TYPE_META.comment.label },
  { key: 'user', label: REPORT_TARGET_TYPE_META.user.label },
  { key: 'message', label: REPORT_TARGET_TYPE_META.message.label },
  {
    key: 'moderation_list',
    label: REPORT_TARGET_TYPE_META.moderation_list.label,
  },
];

const ACTIVE_TICKET_STATUSES: ReadonlySet<FeedbackTicketStatus> = new Set([
  'pending',
  'confirmed',
  'in_progress',
]);

function getReportTargetTypeLabel(targetType: ReportTargetType): string {
  return REPORT_TARGET_TYPE_META[targetType]?.label ?? targetType;
}

function formatModerationListModeLabel(mode: string): string {
  if (mode === 'block') return '拉黑';
  if (mode === 'mute') return '屏蔽';
  return mode;
}

function formatReportSnapshotContent(report: AdminReportItem): string {
  const snapshot = report.snapshot;
  if (
    report.targetType === 'moderation_list' ||
    snapshot?.type === 'moderation_list'
  ) {
    const name = typeof snapshot?.name === 'string' ? snapshot.name.trim() : '';
    const description =
      typeof snapshot?.description === 'string'
        ? snapshot.description.trim()
        : '';
    const recommendedMode =
      typeof snapshot?.recommendedMode === 'string'
        ? snapshot.recommendedMode.trim()
        : '';
    const lines: string[] = [];
    if (name) {
      lines.push(`治理名单：${name}`);
    }
    if (recommendedMode) {
      lines.push(`推荐模式：${formatModerationListModeLabel(recommendedMode)}`);
    }
    if (description) {
      lines.push(`简介：${description}`);
    }
    if (lines.length > 0) {
      return lines.join('\n');
    }
  }

  if (typeof snapshot?.content === 'string') {
    return snapshot.content;
  }
  if (typeof snapshot?.bio === 'string') {
    return `${String(snapshot?.nickname || '')}：${snapshot.bio}`;
  }
  if (typeof snapshot?.nickname === 'string') {
    return `用户：${snapshot.nickname}`;
  }
  return report.contentSnapshot;
}

function formatTrendTopicStatus(status: string): string {
  return TREND_TOPIC_STATUS_LABELS[status] ?? status;
}

function extractSnapshotImages(
  snapshot: Record<string, unknown> | null,
): PostImageItem[] {
  if (!snapshot) return [];
  const out: PostImageItem[] = [];
  const seen = new Set<string>();
  if (Array.isArray(snapshot.images)) {
    for (const item of snapshot.images) {
      if (out.length >= MAX_REPORT_SNAPSHOT_IMAGES) break;
      if (typeof item === 'string') {
        const url = item.trim();
        if (url && !seen.has(url)) {
          seen.add(url);
          out.push({ url, alt: '' });
        }
      } else if (item && typeof item === 'object' && !Array.isArray(item)) {
        const rec = item as { url?: unknown; alt?: unknown };
        const url = typeof rec.url === 'string' ? rec.url.trim() : '';
        if (!url || seen.has(url)) continue;
        seen.add(url);
        const alt = typeof rec.alt === 'string' ? rec.alt.trim() : '';
        out.push({ url, alt });
      }
    }
  }
  if (out.length > 0) return out;
  const fallback =
    typeof snapshot.imageUrl === 'string' ? snapshot.imageUrl.trim() : '';
  return fallback ? [{ url: fallback, alt: '' }] : [];
}

function isLongSnapshotText(text: string): boolean {
  if (!text) return false;
  return (
    text.length > REPORT_SNAPSHOT_COLLAPSE_CHARS ||
    text.split('\n').length > REPORT_SNAPSHOT_COLLAPSE_LINES
  );
}

function formatFullTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString('zh-CN', { hour12: false });
}

const TICKET_REPLY_TEMPLATES: Partial<Record<FeedbackTicketStatus, string>> = {
  confirmed: '已确认收到你的反馈，我们已将此需求纳入评估与排期队列！',
  in_progress: '该反馈正在研发处理中，有新进展会第一时间在此同步。',
  launched: '好消息！你反馈的功能/体验优化现已正式上线，欢迎前往体验。',
  closed: '感谢你的反馈，该工单已归档关闭。',
};

const ADMIN_TAB_ITEMS: ReadonlyArray<{
  key: AdminTab;
  label: string;
  Icon: React.ComponentType<{ className?: string }>;
}> = [
  { key: 'reports', label: '审核队列', Icon: Flag },
  { key: 'tickets', label: '反馈工单', Icon: Ticket },
  { key: 'posts', label: '内容管理', Icon: FileText },
  { key: 'announcements', label: '全站公告', Icon: Megaphone },
  { key: 'trends', label: '热点采集', Icon: TrendingUp },
  { key: 'settings', label: '系统设置', Icon: Settings },
];

function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = React.useState(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia(query).matches
      : true,
  );

  React.useEffect(() => {
    if (
      typeof window === 'undefined' ||
      typeof window.matchMedia !== 'function'
    ) {
      return;
    }
    const mql = window.matchMedia(query);
    setMatches(mql.matches);
    const onChange = (event: MediaQueryListEvent) => {
      setMatches(event.matches);
    };
    mql.addEventListener('change', onChange);
    return () => mql.removeEventListener('change', onChange);
  }, [query]);

  return matches;
}

interface AdminPasswordFormSectionProps {
  Icon: React.ComponentType<{ className?: string }>;
  sectionClassName?: string;
  currentPasswordInputRef: React.Ref<HTMLInputElement>;
  currentPassword: string;
  onCurrentPasswordChange: (value: string) => void;
  newPassword: string;
  onNewPasswordChange: (value: string) => void;
  confirmPassword: string;
  onConfirmPasswordChange: (value: string) => void;
  newPasswordPlaceholder: string;
  error: string | null;
  onDismissError: () => void;
  saving: boolean;
  submitLabel: string;
  submitVariant?: ButtonProps['variant'];
  onSubmit: (e: React.FormEvent) => void;
}

function AdminPasswordFormSection({
  Icon,
  sectionClassName,
  currentPasswordInputRef,
  currentPassword,
  onCurrentPasswordChange,
  newPassword,
  onNewPasswordChange,
  confirmPassword,
  onConfirmPasswordChange,
  newPasswordPlaceholder,
  error,
  onDismissError,
  saving,
  submitLabel,
  submitVariant,
  onSubmit,
}: AdminPasswordFormSectionProps) {
  return (
    <section
      className={cn(
        'rounded-2xl border border-line-subtle bg-surface p-6',
        sectionClassName,
      )}
    >
      <div className="mb-4 flex items-center gap-2">
        <Icon className="h-4 w-4 text-mention-fg" />
        <h2 className="text-base font-bold text-ink-primary">修改管理员密码</h2>
      </div>

      <form onSubmit={onSubmit} noValidate className="space-y-4">
        <div className="space-y-1.5">
          <label
            htmlFor="cur-pwd"
            className="text-xs font-semibold text-ink-secondary"
          >
            当前密码
          </label>
          <Input
            ref={currentPasswordInputRef}
            id="cur-pwd"
            type="password"
            required
            value={currentPassword}
            onChange={(e) => onCurrentPasswordChange(e.target.value)}
            placeholder="输入当前管理员密码"
          />
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="new-pwd"
            className="text-xs font-semibold text-ink-secondary"
          >
            新密码（至少 12 位）
          </label>
          <Input
            id="new-pwd"
            type="password"
            required
            value={newPassword}
            onChange={(e) => onNewPasswordChange(e.target.value)}
            placeholder={newPasswordPlaceholder}
          />
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="confirm-pwd"
            className="text-xs font-semibold text-ink-secondary"
          >
            确认新密码
          </label>
          <Input
            id="confirm-pwd"
            type="password"
            required
            value={confirmPassword}
            onChange={(e) => onConfirmPasswordChange(e.target.value)}
            placeholder="再次输入新密码"
          />
        </div>

        {error && (
          <Banner variant="danger" onDismiss={onDismissError}>
            {error}
          </Banner>
        )}

        <Button
          type="submit"
          variant={submitVariant}
          disabled={saving}
          className="w-full rounded-xl"
        >
          {saving && <Loader2 className="h-4 w-4 animate-spin" />}
          {submitLabel}
        </Button>
      </form>
    </section>
  );
}

interface AdminOffsetPaginationProps {
  total: number;
  offset: number;
  pageSize: number;
  loading: boolean;
  disableNext: boolean;
  onPrev: () => void;
  onNext: () => void;
  testIdPrefix: string;
}

function AdminOffsetPagination({
  total,
  offset,
  pageSize,
  loading,
  disableNext,
  onPrev,
  onNext,
  testIdPrefix,
}: AdminOffsetPaginationProps) {
  if (total <= 0) return null;

  const currentPage = Math.floor(offset / pageSize) + 1;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-line-subtle pt-4 text-xs text-ink-muted">
      <span data-testid={`${testIdPrefix}-pagination-info`}>
        第 {currentPage} / {totalPages} 页 · 共 {total} 条
      </span>
      <div className="flex items-center gap-2">
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={offset === 0 || loading}
          data-testid={`${testIdPrefix}-prev-btn`}
          onClick={onPrev}
        >
          <ChevronLeft className="h-3.5 w-3.5" />
          上一页
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={disableNext || loading}
          data-testid={`${testIdPrefix}-next-btn`}
          onClick={onNext}
        >
          下一页
          <ChevronRight className="h-3.5 w-3.5" />
        </Button>
      </div>
    </div>
  );
}

export function AdminPage() {
  const { theme, resolvedTheme, setTheme } = useTheme();
  const { showToast } = useToast();
  const isWideHeader = useMediaQuery('(min-width: 640px)');
  const [activeTab, setActiveTab] = React.useState<AdminTab>(() =>
    parseAdminTab(window.location.search),
  );
  const tabRefs = React.useRef<
    Partial<Record<AdminTab, HTMLButtonElement | null>>
  >({});
  const currentPasswordInputRef = React.useRef<HTMLInputElement | null>(null);
  const [checking, setChecking] = React.useState(true);
  const [authenticated, setAuthenticated] = React.useState(false);
  const [mustChangeDefault, setMustChangeDefault] = React.useState(false);

  // Login form
  const [loginPassword, setLoginPassword] = React.useState('');
  const [loggingIn, setLoggingIn] = React.useState(false);
  const [loginError, setLoginError] = React.useState<string | null>(null);

  // Settings form
  const [settings, setSettings] = React.useState<AdminSettings | null>(null);
  const [resendApiKey, setResendApiKey] = React.useState('');
  const [resendFromEmail, setResendFromEmail] = React.useState('');
  const [siteName, setSiteName] = React.useState('');
  const [savingSettings, setSavingSettings] = React.useState(false);
  const [settingsErr, setSettingsErr] = React.useState<string | null>(null);
  const [clearKeyConfirmOpen, setClearKeyConfirmOpen] = React.useState(false);
  const [clearingKey, setClearingKey] = React.useState(false);
  const [clearKeyError, setClearKeyError] = React.useState<string | null>(null);

  // Dashboard loading state & settings module error
  const [loadingDashboard, setLoadingDashboard] = React.useState(false);
  const [hasLoadedDashboardOnce, setHasLoadedDashboardOnce] =
    React.useState(false);
  const [loadingSettings, setLoadingSettings] = React.useState(false);
  const [settingsLoadErr, setSettingsLoadErr] = React.useState<string | null>(
    null,
  );

  // Password form
  const [currentPassword, setCurrentPassword] = React.useState('');
  const [newPassword, setNewPassword] = React.useState('');
  const [confirmPassword, setConfirmPassword] = React.useState('');
  const [savingPwd, setSavingPwd] = React.useState(false);
  const [pwdErr, setPwdErr] = React.useState<string | null>(null);

  // Posts moderation
  const [posts, setPosts] = React.useState<AdminPostItem[]>([]);
  const [postsTotal, setPostsTotal] = React.useState(0);
  const [postsHasMore, setPostsHasMore] = React.useState(false);
  const [postsOffset, setPostsOffset] = React.useState(0);
  const [postsQuery, setPostsQuery] = React.useState('');
  const [postsSearchInput, setPostsSearchInput] = React.useState('');
  const [loadingPosts, setLoadingPosts] = React.useState(false);
  const [postsErr, setPostsErr] = React.useState<string | null>(null);
  const [deletingId, setDeletingId] = React.useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = React.useState<AdminPostItem | null>(
    null,
  );
  const [deleteError, setDeleteError] = React.useState<string | null>(null);

  // Content reports moderation
  const [reports, setReports] = React.useState<AdminReportItem[]>([]);
  const [reportsTotal, setReportsTotal] = React.useState(0);
  const [reportsOffset, setReportsOffset] = React.useState(0);
  const [reportCounts, setReportCounts] = React.useState<{
    pending: number;
    resolved: number;
    dismissed: number;
  }>({ pending: 0, resolved: 0, dismissed: 0 });
  const [reportStatusFilter, setReportStatusFilter] = React.useState<
    'all' | ReportStatus
  >('pending');
  const [reportTypeFilter, setReportTypeFilter] = React.useState<
    'all' | ReportTargetType
  >('all');
  const [reportNoteDrafts, setReportNoteDrafts] = React.useState<
    Record<string, string>
  >({});
  const [expandedReportSnapshots, setExpandedReportSnapshots] = React.useState<
    Record<string, boolean>
  >({});
  const [lightboxState, setLightboxState] = React.useState<{
    images: PostImageItem[];
    initialIndex: number;
  } | null>(null);
  const [loadingReports, setLoadingReports] = React.useState(false);
  const [handlingReportId, setHandlingReportId] = React.useState<string | null>(
    null,
  );
  const [deleteReportTarget, setDeleteReportTarget] =
    React.useState<AdminReportItem | null>(null);
  const [deleteReportError, setDeleteReportError] = React.useState<
    string | null
  >(null);
  const [reportErr, setReportErr] = React.useState<string | null>(null);
  const [reportActionErrors, setReportActionErrors] = React.useState<
    Record<string, { message: string; status: ReportStatus }>
  >({});

  // Feedback tickets
  const [tickets, setTickets] = React.useState<AdminFeedbackTicketItem[]>([]);

  // Site announcements
  const [announcements, setAnnouncements] = React.useState<
    AdminSiteAnnouncementItem[]
  >([]);
  const [announcementCounts, setAnnouncementCounts] =
    React.useState<AdminSiteAnnouncementCounts>({
      all: 0,
      active: 0,
      scheduled: 0,
      expired: 0,
      draft: 0,
    });
  const [announcementStatusFilter, setAnnouncementStatusFilter] =
    React.useState<'all' | SiteAnnouncementStatus>('all');
  const [loadingAnnouncements, setLoadingAnnouncements] = React.useState(false);
  const [announcementsLoadErr, setAnnouncementsLoadErr] = React.useState<
    string | null
  >(null);
  const [loadingTickets, setLoadingTickets] = React.useState(false);
  const [ticketsLoadErr, setTicketsLoadErr] = React.useState<string | null>(
    null,
  );
  const [ticketFilter, setTicketFilter] = React.useState<
    'all' | FeedbackTicketStatus
  >('all');
  const [ticketStatusDrafts, setTicketStatusDrafts] = React.useState<
    Record<string, FeedbackTicketStatus>
  >({});
  const [ticketReplyDrafts, setTicketReplyDrafts] = React.useState<
    Record<string, string>
  >({});
  const [replyingTicketId, setReplyingTicketId] = React.useState<string | null>(
    null,
  );
  const [ticketErr, setTicketErr] = React.useState<string | null>(null);

  // Google Trends auto-collection panel
  const [trendsStatus, setTrendsStatus] =
    React.useState<AdminTrendsStatusResponse | null>(null);
  const [loadingTrends, setLoadingTrends] = React.useState(false);
  const [trendsLoadErr, setTrendsLoadErr] = React.useState<string | null>(null);
  const [trendEnabled, setTrendEnabled] = React.useState(true);
  const [trendGeo, setTrendGeo] = React.useState<TrendGeo>('US');
  const [trendMaxPosts, setTrendMaxPosts] = React.useState(3);
  const [trendFilterMode, setTrendFilterMode] =
    React.useState<TrendFilterMode>('tech_only');
  const [savingTrendsConfig, setSavingTrendsConfig] = React.useState(false);
  const [syncingTrends, setSyncingTrends] = React.useState(false);
  const [confirmTemplatePublishOpen, setConfirmTemplatePublishOpen] =
    React.useState(false);
  const [templatePublishError, setTemplatePublishError] = React.useState<
    string | null
  >(null);
  const [trendsErr, setTrendsErr] = React.useState<string | null>(null);

  const loadPosts = React.useCallback(
    async (nextOffset: number, nextQuery: string) => {
      setLoadingPosts(true);
      setPostsErr(null);
      try {
        const postRes = await adminApi.adminListPosts({
          q: nextQuery,
          limit: ADMIN_POSTS_PAGE_SIZE,
          offset: nextOffset,
        });
        setPosts(postRes.posts);
        setPostsTotal(postRes.total);
        setPostsHasMore(postRes.hasMore);
        setPostsOffset(nextOffset);
        setPostsQuery(nextQuery);
      } catch (err) {
        setPostsErr(err instanceof ApiError ? err.message : '加载帖子列表失败');
      } finally {
        setLoadingPosts(false);
      }
    },
    [],
  );

  const reloadSettings = React.useCallback(async () => {
    setLoadingSettings(true);
    setSettingsLoadErr(null);
    try {
      const cfg = await adminApi.adminGetSettings();
      setSettings(cfg);
      setResendFromEmail(cfg.resendFromEmail);
      setSiteName(cfg.siteName);
      setSettingsErr(null);
    } catch (err) {
      setSettingsLoadErr(
        err instanceof ApiError
          ? `系统设置加载失败：${err.message}`
          : '系统设置加载失败，请稍后重试',
      );
    } finally {
      setLoadingSettings(false);
    }
  }, []);

  const reloadTickets = React.useCallback(async () => {
    setLoadingTickets(true);
    setTicketsLoadErr(null);
    try {
      const ticketRes = await adminApi.adminListFeedbackTickets();
      setTickets(ticketRes.tickets);
    } catch (err) {
      setTicketsLoadErr(
        err instanceof ApiError
          ? `反馈工单加载失败：${err.message}`
          : '反馈工单加载失败，请稍后重试',
      );
    } finally {
      setLoadingTickets(false);
    }
  }, []);

  const reloadTrends = React.useCallback(async () => {
    setLoadingTrends(true);
    setTrendsLoadErr(null);
    try {
      const trendsRes = await adminApi.adminGetTrendsStatus();
      setTrendsStatus(trendsRes);
      setTrendEnabled(trendsRes.config.enabled);
      setTrendGeo(trendsRes.config.geo);
      setTrendMaxPosts(trendsRes.config.maxPostsPerRun);
      setTrendFilterMode(trendsRes.config.filterMode);
    } catch (err) {
      setTrendsLoadErr(
        err instanceof ApiError
          ? `热点采集状态加载失败：${err.message}`
          : '热点采集状态加载失败，请稍后重试',
      );
    } finally {
      setLoadingTrends(false);
    }
  }, []);

  const reloadAnnouncements = React.useCallback(
    async (
      nextStatus: 'all' | SiteAnnouncementStatus = announcementStatusFilter,
    ) => {
      setLoadingAnnouncements(true);
      setAnnouncementsLoadErr(null);
      try {
        const res = await adminApi.adminListAnnouncements(nextStatus);
        setAnnouncements(res.announcements);
        setAnnouncementCounts(res.counts);
      } catch (err) {
        setAnnouncementsLoadErr(
          err instanceof ApiError
            ? `全站公告加载失败：${err.message}`
            : '全站公告加载失败，请稍后重试',
        );
      } finally {
        setLoadingAnnouncements(false);
      }
    },
    [announcementStatusFilter],
  );

  const loadDashboard = React.useCallback(async () => {
    setLoadingDashboard(true);
    setSettingsLoadErr(null);
    setPostsErr(null);
    setTicketsLoadErr(null);
    setTrendsLoadErr(null);
    setReportErr(null);
    setAnnouncementsLoadErr(null);
    try {
      const [
        settingsRes,
        postsRes,
        ticketsRes,
        trendsRes,
        reportsRes,
        announcementsRes,
      ] = await Promise.allSettled([
        adminApi.adminGetSettings(),
        adminApi.adminListPosts({ limit: ADMIN_POSTS_PAGE_SIZE, offset: 0 }),
        adminApi.adminListFeedbackTickets(),
        adminApi.adminGetTrendsStatus(),
        adminApi.adminListReports({
          status: 'pending',
          targetType: 'all',
          limit: ADMIN_REPORTS_PAGE_SIZE,
          offset: 0,
        }),
        adminApi.adminListAnnouncements('all'),
      ]);

      if (settingsRes.status === 'fulfilled') {
        const cfg = settingsRes.value;
        setSettings(cfg);
        setResendFromEmail(cfg.resendFromEmail);
        setSiteName(cfg.siteName);
      } else {
        const err = settingsRes.reason;
        setSettingsLoadErr(
          err instanceof ApiError
            ? `系统设置加载失败：${err.message}`
            : '系统设置加载失败，请稍后重试',
        );
      }

      if (postsRes.status === 'fulfilled') {
        const postRes = postsRes.value;
        setPosts(postRes.posts);
        setPostsTotal(postRes.total);
        setPostsHasMore(postRes.hasMore);
        setPostsOffset(0);
        setPostsQuery('');
        setPostsSearchInput('');
      } else {
        const err = postsRes.reason;
        setPostsErr(
          err instanceof ApiError
            ? `帖子列表加载失败：${err.message}`
            : '加载帖子列表失败',
        );
      }

      if (ticketsRes.status === 'fulfilled') {
        setTickets(ticketsRes.value.tickets);
      } else {
        const err = ticketsRes.reason;
        setTicketsLoadErr(
          err instanceof ApiError
            ? `反馈工单加载失败：${err.message}`
            : '反馈工单加载失败，请稍后重试',
        );
      }

      if (trendsRes.status === 'fulfilled') {
        const trendsVal = trendsRes.value;
        setTrendsStatus(trendsVal);
        setTrendEnabled(trendsVal.config.enabled);
        setTrendGeo(trendsVal.config.geo);
        setTrendMaxPosts(trendsVal.config.maxPostsPerRun);
        setTrendFilterMode(trendsVal.config.filterMode);
      } else {
        const err = trendsRes.reason;
        setTrendsLoadErr(
          err instanceof ApiError
            ? `热点采集状态加载失败：${err.message}`
            : '热点采集状态加载失败，请稍后重试',
        );
      }

      if (reportsRes.status === 'fulfilled') {
        const repRes = reportsRes.value;
        setReportStatusFilter('pending');
        setReportTypeFilter('all');
        setReports(repRes.reports);
        setReportsTotal(repRes.total);
        setReportsOffset(0);
        setReportCounts(repRes.counts);
      } else {
        const err = reportsRes.reason;
        setReportErr(
          err instanceof ApiError
            ? `举报队列加载失败：${err.message}`
            : '加载举报列表失败',
        );
      }

      if (announcementsRes.status === 'fulfilled') {
        setAnnouncementStatusFilter('all');
        setAnnouncements(announcementsRes.value.announcements);
        setAnnouncementCounts(announcementsRes.value.counts);
      } else {
        const err = announcementsRes.reason;
        setAnnouncementsLoadErr(
          err instanceof ApiError
            ? `全站公告加载失败：${err.message}`
            : '全站公告加载失败，请稍后重试',
        );
      }
    } finally {
      setLoadingDashboard(false);
      setHasLoadedDashboardOnce(true);
    }
  }, []);

  const reloadReports = React.useCallback(
    async (
      nextStatus: 'all' | ReportStatus = reportStatusFilter,
      nextType: 'all' | ReportTargetType = reportTypeFilter,
      nextOffset: number = reportsOffset,
    ) => {
      setLoadingReports(true);
      setReportErr(null);
      try {
        const res = await adminApi.adminListReports({
          status: nextStatus,
          targetType: nextType,
          limit: ADMIN_REPORTS_PAGE_SIZE,
          offset: nextOffset,
        });
        if (res.reports.length === 0 && nextOffset > 0) {
          const fallbackOffset =
            res.total > 0
              ? Math.max(
                  0,
                  Math.floor((res.total - 1) / ADMIN_REPORTS_PAGE_SIZE) *
                    ADMIN_REPORTS_PAGE_SIZE,
                )
              : 0;
          const prevRes = await adminApi.adminListReports({
            status: nextStatus,
            targetType: nextType,
            limit: ADMIN_REPORTS_PAGE_SIZE,
            offset: fallbackOffset,
          });
          setReports(prevRes.reports);
          setReportsTotal(prevRes.total);
          setReportsOffset(fallbackOffset);
          setReportCounts(prevRes.counts);
        } else {
          setReports(res.reports);
          setReportsTotal(res.total);
          setReportsOffset(nextOffset);
          setReportCounts(res.counts);
        }
      } catch (err) {
        setReportErr(
          err instanceof ApiError ? err.message : '加载举报列表失败',
        );
      } finally {
        setLoadingReports(false);
      }
    },
    [reportStatusFilter, reportTypeFilter, reportsOffset],
  );

  React.useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const rawTab = params.get('tab');
    if (rawTab !== null && !isAdminTab(rawTab.trim())) {
      window.history.replaceState(
        null,
        '',
        buildAdminTabHref(DEFAULT_ADMIN_TAB, window.location.pathname),
      );
      setActiveTab(DEFAULT_ADMIN_TAB);
    }

    const onPopState = () => {
      setActiveTab(parseAdminTab(window.location.search));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const selectTab = React.useCallback(
    (
      nextTab: AdminTab,
      options?: { replace?: boolean; focusTab?: boolean },
    ) => {
      setActiveTab(nextTab);
      const nextHref = buildAdminTabHref(nextTab, window.location.pathname);
      const currentHref = `${window.location.pathname}${window.location.search}`;
      if (currentHref !== nextHref) {
        if (options?.replace) {
          window.history.replaceState(null, '', nextHref);
        } else {
          window.history.pushState(null, '', nextHref);
        }
      }
      if (options?.focusTab) {
        tabRefs.current[nextTab]?.focus();
      }
    },
    [],
  );

  const handleTabKeyDown = React.useCallback(
    (e: React.KeyboardEvent<HTMLButtonElement>, currentIndex: number) => {
      let nextIndex: number | null = null;
      if (e.key === 'ArrowRight') {
        nextIndex = (currentIndex + 1) % ADMIN_TABS.length;
      } else if (e.key === 'ArrowLeft') {
        nextIndex = (currentIndex - 1 + ADMIN_TABS.length) % ADMIN_TABS.length;
      } else if (e.key === 'Home') {
        nextIndex = 0;
      } else if (e.key === 'End') {
        nextIndex = ADMIN_TABS.length - 1;
      }
      if (nextIndex === null) return;
      e.preventDefault();
      selectTab(ADMIN_TABS[nextIndex], { focusTab: true });
    },
    [selectTab],
  );

  React.useEffect(() => {
    if (!authenticated || !mustChangeDefault) return;
    currentPasswordInputRef.current?.focus();
  }, [authenticated, mustChangeDefault]);

  React.useEffect(() => {
    return subscribeUnauthorized('admin', () => {
      setAuthenticated(false);
      setMustChangeDefault(false);
      setHasLoadedDashboardOnce(false);
      setSettingsLoadErr(null);
      setPostsErr(null);
      setTicketsLoadErr(null);
      setTrendsLoadErr(null);
      setReportErr(null);
      setReportActionErrors({});
      setClearKeyConfirmOpen(false);
      setConfirmTemplatePublishOpen(false);
      setTemplatePublishError(null);
      setDeleteTarget(null);
      setDeleteReportTarget(null);
      setLightboxState(null);
      setLoginError('管理员会话已过期，请重新登录');
    });
  }, []);

  React.useEffect(() => {
    syncPrivatePageSeoHead();
  }, []);

  React.useEffect(() => {
    document.title = '系统管理后台';
    adminApi
      .adminMe()
      .then((res) => {
        if (res.authenticated) {
          const mustChange = Boolean(res.mustChangeDefaultPassword);
          setAuthenticated(true);
          setMustChangeDefault(mustChange);
          setChecking(false);
          if (!mustChange) {
            void loadDashboard();
          }
        } else {
          setChecking(false);
        }
      })
      .catch((err) => {
        setLoginError(
          err instanceof ApiError
            ? err.message
            : '检查登录状态失败，请刷新重试',
        );
        setChecking(false);
      });
  }, [loadDashboard]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    setLoggingIn(true);
    try {
      const res = await adminApi.adminLogin(loginPassword);
      resetUnauthorizedThrottle('admin');
      const mustChange = Boolean(res.mustChangeDefaultPassword);
      setAuthenticated(true);
      setMustChangeDefault(mustChange);
      setLoginPassword('');
      if (!mustChange) {
        await loadDashboard();
      }
    } catch (err) {
      setLoginError(err instanceof ApiError ? err.message : '登录失败');
    } finally {
      setLoggingIn(false);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSettingsErr(null);
    if (!settings || settingsLoadErr) {
      setSettingsErr('当前站点配置尚未加载完成，请先重新加载配置后再保存');
      return;
    }
    setSavingSettings(true);
    try {
      const payload: {
        resendApiKey?: string;
        resendFromEmail?: string;
        siteName?: string;
      } = {
        resendFromEmail: resendFromEmail.trim(),
        siteName: siteName.trim(),
      };
      if (resendApiKey.trim()) {
        payload.resendApiKey = resendApiKey.trim();
      }
      const res = await adminApi.adminSaveSettings(payload);
      setResendApiKey('');
      setSettings((prev) =>
        prev
          ? {
              ...prev,
              hasResendApiKey: res.hasResendApiKey,
              resendApiKeyMasked: res.resendApiKeyMasked,
              resendFromEmail: res.resendFromEmail,
              siteName: res.siteName,
            }
          : prev,
      );
      showToast('配置已保存并即时生效', 'success');
    } catch (err) {
      setSettingsErr(err instanceof ApiError ? err.message : '保存配置失败');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleConfirmClearResendKey = async () => {
    if (clearingKey) return;
    setSettingsErr(null);
    setClearKeyError(null);
    setClearingKey(true);
    try {
      const res = await adminApi.adminSaveSettings({ resendApiKey: '' });
      setSettings((prev) =>
        prev
          ? {
              ...prev,
              hasResendApiKey: res.hasResendApiKey,
              resendApiKeyMasked: res.resendApiKeyMasked,
            }
          : prev,
      );
      setClearKeyConfirmOpen(false);
      showToast('已清空 Resend API Key', 'success');
    } catch (err) {
      setClearKeyError(
        err instanceof ApiError ? err.message : '清空失败，请稍后重试',
      );
    } finally {
      setClearingKey(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwdErr(null);
    if (!currentPassword) {
      setPwdErr('请输入当前管理员密码');
      return;
    }
    if (newPassword === 'admin') {
      setPwdErr('新密码不能设置为默认密码 admin');
      return;
    }
    if (newPassword.length < 12 || newPassword.length > 128) {
      setPwdErr('新密码长度需在 12 到 128 个字符之间');
      return;
    }
    if (!confirmPassword) {
      setPwdErr('请再次输入确认新密码');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwdErr('两次输入的新密码不一致');
      return;
    }
    setSavingPwd(true);
    try {
      const wasMustChange = mustChangeDefault;
      await adminApi.adminChangePassword(currentPassword, newPassword);
      setMustChangeDefault(false);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      showToast('管理员密码修改成功', 'success');
      if (wasMustChange) {
        void loadDashboard();
      }
    } catch (err) {
      setPwdErr(err instanceof ApiError ? err.message : '修改密码失败');
    } finally {
      setSavingPwd(false);
    }
  };

  const syncDeletedContentState = React.useCallback(
    async (targetType: ReportTargetType, targetId: string) => {
      if (targetType === 'post') {
        const remainingInPage = posts.filter((p) => p.id !== targetId);
        const wasInCurrentPage = remainingInPage.length !== posts.length;
        const nextTotal =
          !postsQuery || wasInCurrentPage
            ? Math.max(0, postsTotal - 1)
            : postsTotal;
        setSettings((prev) =>
          prev
            ? {
                ...prev,
                stats: {
                  ...prev.stats,
                  postsCount: Math.max(0, prev.stats.postsCount - 1),
                },
              }
            : prev,
        );
        if (remainingInPage.length === 0 && postsOffset > 0) {
          await loadPosts(
            Math.max(0, postsOffset - ADMIN_POSTS_PAGE_SIZE),
            postsQuery,
          );
        } else {
          setPosts(remainingInPage);
          setPostsTotal(nextTotal);
          setPostsHasMore(postsOffset + remainingInPage.length < nextTotal);
        }
        return;
      }

      if (targetType === 'comment') {
        setSettings((prev) =>
          prev
            ? {
                ...prev,
                stats: {
                  ...prev.stats,
                  commentsCount: Math.max(0, prev.stats.commentsCount - 1),
                },
              }
            : prev,
        );
      }
    },
    [loadPosts, posts, postsOffset, postsQuery, postsTotal],
  );

  const handleConfirmDeletePost = async () => {
    if (!deleteTarget || deletingId) return;
    const id = deleteTarget.id;
    setDeletingId(id);
    setDeleteError(null);
    try {
      await adminApi.adminDeletePost(id);
      setDeleteTarget(null);
      await syncDeletedContentState('post', id);
      showToast('帖子已下架删除', 'success');
    } catch (err) {
      setDeleteError(
        err instanceof ApiError ? err.message : '下架删除失败，请稍后重试',
      );
    } finally {
      setDeletingId(null);
    }
  };

  const handleLogout = async () => {
    await adminApi.adminLogout().catch(() => {});
    setAuthenticated(false);
    setHasLoadedDashboardOnce(false);
    setSettingsLoadErr(null);
    setTicketsLoadErr(null);
    setTrendsLoadErr(null);
    setSettings(null);
    setClearKeyConfirmOpen(false);
    setClearKeyError(null);
    setPosts([]);
    setPostsTotal(0);
    setPostsHasMore(false);
    setPostsOffset(0);
    setPostsQuery('');
    setPostsSearchInput('');
    setPostsErr(null);
    setTickets([]);
    setReports([]);
    setReportsTotal(0);
    setReportsOffset(0);
    setReportStatusFilter('pending');
    setReportTypeFilter('all');
    setReportCounts({ pending: 0, resolved: 0, dismissed: 0 });
    setExpandedReportSnapshots({});
    setLightboxState(null);
    setDeleteTarget(null);
    setDeleteError(null);
    setDeleteReportTarget(null);
    setDeleteReportError(null);
    setReportActionErrors({});
    setConfirmTemplatePublishOpen(false);
    setTemplatePublishError(null);
    setTrendsStatus(null);
  };

  const clearReportActionError = React.useCallback((reportId: string) => {
    setReportActionErrors((prev) => {
      if (!(reportId in prev)) return prev;
      const next = { ...prev };
      delete next[reportId];
      return next;
    });
  }, []);

  const handleReportAction = async (
    report: AdminReportItem,
    status: ReportStatus,
    deleteTarget = false,
  ) => {
    setHandlingReportId(report.id);
    clearReportActionError(report.id);
    try {
      const note = (
        reportNoteDrafts[report.id] ??
        report.resolutionNote ??
        ''
      ).trim();
      const res = await adminApi.adminHandleReport(report.id, {
        status,
        resolutionNote: note,
        deleteTarget,
      });
      showToast(
        res.deletedTarget
          ? `已删除目标内容并将举报标记为「${res.report.statusLabel}」`
          : `举报已更新为「${res.report.statusLabel}」`,
        'success',
      );
      if (res.deletedTarget) {
        await syncDeletedContentState(report.targetType, report.targetId);
      }
      await reloadReports(reportStatusFilter, reportTypeFilter, reportsOffset);
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : '处理举报失败';
      if (deleteTarget) {
        setDeleteReportError(msg);
      } else {
        setReportActionErrors((prev) => ({
          ...prev,
          [report.id]: { message: msg, status },
        }));
      }
      throw err;
    } finally {
      setHandlingReportId(null);
    }
  };

  const handleConfirmDeleteReportTarget = async () => {
    if (!deleteReportTarget || handlingReportId) return;
    setDeleteReportError(null);
    try {
      await handleReportAction(deleteReportTarget, 'resolved', true);
      setDeleteReportTarget(null);
    } catch {
      // Error already surfaced in deleteReportError
    }
  };

  const handleSaveTrendsConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setTrendsErr(null);
    setSavingTrendsConfig(true);
    try {
      const res = await adminApi.adminUpdateTrendsConfig({
        enabled: trendEnabled,
        geo: trendGeo,
        maxPostsPerRun: trendMaxPosts,
        filterMode: trendFilterMode,
      });
      setTrendsStatus((prev) =>
        prev ? { ...prev, config: res.config } : prev,
      );
      showToast('热点采集配置已保存并即时生效', 'success');
    } catch (err) {
      setTrendsErr(err instanceof ApiError ? err.message : '保存趋势配置失败');
    } finally {
      setSavingTrendsConfig(false);
    }
  };

  const refreshTrendsAfterSync = React.useCallback(
    async (options: { shouldRefreshPostsAndStats: boolean }) => {
      const tasks: Promise<unknown>[] = [
        adminApi.adminGetTrendsStatus().then((freshTrends) => {
          setTrendsStatus(freshTrends);
          setTrendsLoadErr(null);
        }),
      ];

      if (options.shouldRefreshPostsAndStats) {
        tasks.push(
          loadPosts(postsOffset, postsQuery),
          adminApi.adminGetSettings().then((freshSettings) => {
            setSettings((prev) =>
              prev ? { ...prev, stats: freshSettings.stats } : freshSettings,
            );
          }),
        );
      }

      await Promise.allSettled(tasks);
    },
    [loadPosts, postsOffset, postsQuery],
  );

  const handleManualTrendsSync = async (publishTemplates = false) => {
    if (publishTemplates) {
      setTemplatePublishError(null);
    } else {
      setTrendsErr(null);
    }
    setSyncingTrends(true);
    try {
      const res = await adminApi.adminTriggerTrendsSync({
        geo: trendGeo,
        maxPostsPerRun: trendMaxPosts,
        filterMode: trendFilterMode,
        publishTemplates,
      });
      if (publishTemplates) {
        showToast(
          `手动模板发帖完成：抓取 ${res.run.fetchedCount} 条，命中 ${res.run.matchedCount} 条，新发帖 ${res.run.publishedCount} 篇，更新观测 ${res.run.updatedCount} 条`,
          'success',
        );
      } else {
        showToast(
          `仅观测同步完成：抓取 ${res.run.fetchedCount} 条，命中 ${res.run.matchedCount} 条，更新观测 ${res.run.updatedCount} 条（未发布模板贴）`,
          'success',
        );
      }
      setTemplatePublishError(null);
      setConfirmTemplatePublishOpen(false);
      await refreshTrendsAfterSync({
        shouldRefreshPostsAndStats:
          publishTemplates && res.run.publishedCount > 0,
      });
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : '手动同步失败';
      if (publishTemplates) {
        setTemplatePublishError(msg);
      } else {
        setTrendsErr(msg);
      }
      adminApi
        .adminGetTrendsStatus()
        .then((fresh) => setTrendsStatus(fresh))
        .catch(() => {});
    } finally {
      setSyncingTrends(false);
    }
  };

  const getTicketTargetStatus = (
    ticket: AdminFeedbackTicketItem,
  ): FeedbackTicketStatus => {
    const existing = ticketStatusDrafts[ticket.id];
    if (existing) return existing;
    return ticket.status === 'pending' ? 'confirmed' : 'launched';
  };

  const handleSelectTicketStatus = (
    ticketId: string,
    nextStatus: FeedbackTicketStatus,
  ) => {
    setTicketStatusDrafts((prev) => ({ ...prev, [ticketId]: nextStatus }));
    setTicketReplyDrafts((prev) => {
      const current = (prev[ticketId] || '').trim();
      const isTemplate = Object.values(TICKET_REPLY_TEMPLATES).includes(
        current,
      );
      if (!current || isTemplate) {
        return {
          ...prev,
          [ticketId]: TICKET_REPLY_TEMPLATES[nextStatus] ?? '',
        };
      }
      return prev;
    });
  };

  const handleReplyTicket = async (ticket: AdminFeedbackTicketItem) => {
    const targetStatus = getTicketTargetStatus(ticket);
    const replyContent = (
      ticketReplyDrafts[ticket.id] ??
      TICKET_REPLY_TEMPLATES[targetStatus] ??
      ''
    ).trim();

    if (!replyContent) {
      setTicketErr('请输入工单回复内容');
      return;
    }

    setReplyingTicketId(ticket.id);
    setTicketErr(null);
    try {
      const res = await adminApi.adminReplyFeedbackTicket(ticket.id, {
        status: targetStatus,
        content: replyContent,
      });
      setTickets((prev) =>
        prev.map((item) =>
          item.id === ticket.id
            ? {
                ...item,
                ...res.ticket,
                post: {
                  ...item.post,
                  commentsCount: item.post.commentsCount + 1,
                },
              }
            : item,
        ),
      );
      setTicketReplyDrafts((prev) => ({ ...prev, [ticket.id]: '' }));
      showToast(
        `工单已更新为「${res.ticket.statusLabel}」并在原帖下发表官方回复`,
        'success',
      );
    } catch (err) {
      setTicketErr(err instanceof ApiError ? err.message : '回复工单失败');
    } finally {
      setReplyingTicketId(null);
    }
  };

  const activeTicketsCount = React.useMemo(
    () =>
      tickets.filter((ticket) => ACTIVE_TICKET_STATUSES.has(ticket.status))
        .length,
    [tickets],
  );

  const filteredTickets =
    ticketFilter === 'all'
      ? tickets
      : tickets.filter((t) => t.status === ticketFilter);

  if (checking) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-canvas text-ink-muted">
        <Loader2 className="h-6 w-6 animate-spin" />
      </div>
    );
  }

  if (!authenticated) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-canvas px-4 text-ink-primary">
        <div className="relative w-full max-w-sm rounded-3xl border border-line-subtle bg-surface p-7 shadow-2xl">
          <div className="absolute right-5 top-5">
            <ThemeSwitcher
              theme={theme}
              resolvedTheme={resolvedTheme}
              setTheme={setTheme}
              testId="admin-theme-toggle"
              variant="menu"
              align="right"
            />
          </div>

          <div className="mb-5 flex h-11 w-11 items-center justify-center rounded-2xl bg-accent-soft text-accent-text">
            <Lock className="h-5 w-5" />
          </div>
          <h1 className="text-xl font-bold text-ink-primary">管理控制台</h1>
          <p className="mt-1 text-xs text-ink-muted">
            请输入管理员密码以配置 Resend 邮件密钥与社区内容。
          </p>

          <form onSubmit={handleLogin} className="mt-6 space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="admin-password"
                className="text-xs font-medium text-ink-secondary"
              >
                管理员密码
              </label>
              <Input
                id="admin-password"
                type="password"
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                placeholder="请输入管理员密码"
              />
            </div>

            {loginError && (
              <Banner variant="danger" onDismiss={() => setLoginError(null)}>
                {loginError}
              </Banner>
            )}

            <Button
              type="submit"
              disabled={loggingIn}
              className="h-10 w-full rounded-xl"
            >
              {loggingIn ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              进入后台
            </Button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-canvas text-ink-primary">
      <header className="border-b border-line-subtle bg-surface">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent text-accent-foreground">
              <Lock className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <h1 className="truncate text-base font-bold text-ink-primary">
                社区管理后台
              </h1>
              <p className="truncate text-xs text-ink-muted">
                审核队列 · 工单处理 · 内容治理 · 系统设置
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <ThemeSwitcher
              theme={theme}
              resolvedTheme={resolvedTheme}
              setTheme={setTheme}
              testId="admin-theme-toggle"
              variant={isWideHeader ? 'segmented' : 'menu'}
              align="right"
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                window.location.href = '/';
              }}
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              返回社区
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={handleLogout}
            >
              <LogOut className="h-3.5 w-3.5" />
              退出
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-4 px-4 py-5 sm:space-y-5 sm:px-6">
        {mustChangeDefault ? (
          <div
            data-testid="admin-force-password-change-panel"
            className="mx-auto max-w-lg space-y-4 py-4"
          >
            <Banner
              variant="warning"
              data-testid="admin-default-pwd-banner"
              className="rounded-2xl p-4"
            >
              <div className="flex items-start gap-2.5 text-xs leading-relaxed">
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
                <div>
                  <p className="text-sm font-bold text-warning-fg">
                    安全强制要求：请先修改默认管理员密码
                  </p>
                  <p className="mt-0.5 text-warning-fg/90">
                    当前实例仍在使用默认初始密码，在完成高强度密码（至少 12
                    位）轮换前，所有高权限管理功能已被锁定。
                  </p>
                </div>
              </div>
            </Banner>

            <AdminPasswordFormSection
              Icon={Key}
              sectionClassName="shadow-card"
              currentPasswordInputRef={currentPasswordInputRef}
              currentPassword={currentPassword}
              onCurrentPasswordChange={setCurrentPassword}
              newPassword={newPassword}
              onNewPasswordChange={setNewPassword}
              confirmPassword={confirmPassword}
              onConfirmPasswordChange={setConfirmPassword}
              newPasswordPlaceholder="输入至少 12 位新密码"
              error={pwdErr}
              onDismissError={() => setPwdErr(null)}
              saving={savingPwd}
              submitLabel="更新管理员密码并进入后台"
              onSubmit={handleChangePassword}
            />
          </div>
        ) : loadingDashboard && !hasLoadedDashboardOnce ? (
          <div
            role="status"
            data-testid="admin-dashboard-skeleton"
            aria-busy="true"
            aria-label="正在加载管理后台数据"
            className="space-y-6"
          >
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              {[0, 1, 2].map((idx) => (
                <div
                  key={idx}
                  className="animate-pulse rounded-2xl border border-line-subtle bg-surface p-5"
                >
                  <div className="h-3.5 w-20 rounded bg-surface-muted" />
                  <div className="mt-3 h-7 w-16 rounded bg-surface-muted" />
                </div>
              ))}
            </div>
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              {[0, 1].map((idx) => (
                <div
                  key={idx}
                  className="animate-pulse space-y-4 rounded-2xl border border-line-subtle bg-surface p-6"
                >
                  <div className="h-5 w-40 rounded bg-surface-muted" />
                  <div className="h-9 w-full rounded-xl bg-surface-muted" />
                  <div className="h-9 w-full rounded-xl bg-surface-muted" />
                  <div className="h-9 w-full rounded-xl bg-surface-muted" />
                </div>
              ))}
            </div>
            <div className="animate-pulse space-y-3 rounded-2xl border border-line-subtle bg-surface p-6">
              <div className="h-5 w-48 rounded bg-surface-muted" />
              <div className="h-24 w-full rounded-xl bg-surface-muted" />
              <div className="h-24 w-full rounded-xl bg-surface-muted" />
            </div>
            <div className="animate-pulse space-y-3 rounded-2xl border border-line-subtle bg-surface p-6">
              <div className="h-5 w-36 rounded bg-surface-muted" />
              <div className="h-16 w-full rounded-xl bg-surface-muted" />
              <div className="h-16 w-full rounded-xl bg-surface-muted" />
            </div>
          </div>
        ) : (
          <>
            {settingsLoadErr && (
              <Banner
                variant="danger"
                data-testid="admin-dashboard-error-banner"
                onDismiss={() => setSettingsLoadErr(null)}
                className="flex-wrap items-center rounded-2xl p-4"
                action={
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={loadingSettings || loadingDashboard}
                    data-testid="admin-dashboard-retry-btn"
                    onClick={() => {
                      void reloadSettings();
                    }}
                    className="shrink-0 rounded-xl"
                  >
                    {loadingSettings ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <RefreshCw className="h-3.5 w-3.5" />
                    )}
                    重新加载
                  </Button>
                }
              >
                <div className="flex items-start gap-2.5 text-xs leading-relaxed">
                  <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{settingsLoadErr}</span>
                </div>
              </Banner>
            )}

            {/* Compact Site Overview Metrics */}
            {settings && (
              <div
                data-testid="admin-stats-bar"
                className="grid grid-cols-3 gap-2.5 sm:gap-4"
              >
                <div className="rounded-2xl border border-line-subtle bg-surface px-3 py-2.5 sm:px-4 sm:py-3">
                  <div className="flex items-center justify-between gap-1 text-xs font-medium text-ink-muted">
                    <span className="truncate">注册用户</span>
                    <Users className="h-3.5 w-3.5 shrink-0 text-ink-muted" />
                  </div>
                  <p className="mt-1 text-lg font-extrabold text-ink-primary sm:text-xl">
                    {settings.stats.usersCount}
                  </p>
                </div>
                <div className="rounded-2xl border border-line-subtle bg-surface px-3 py-2.5 sm:px-4 sm:py-3">
                  <div className="flex items-center justify-between gap-1 text-xs font-medium text-ink-muted">
                    <span className="truncate">图文帖子</span>
                    <FileText className="h-3.5 w-3.5 shrink-0 text-ink-muted" />
                  </div>
                  <p
                    data-testid="admin-stats-posts-count"
                    className="mt-1 text-lg font-extrabold text-ink-primary sm:text-xl"
                  >
                    {settings.stats.postsCount}
                  </p>
                </div>
                <div className="rounded-2xl border border-line-subtle bg-surface px-3 py-2.5 sm:px-4 sm:py-3">
                  <div className="flex items-center justify-between gap-1 text-xs font-medium text-ink-muted">
                    <span className="truncate">互动评论</span>
                    <MessageSquare className="h-3.5 w-3.5 shrink-0 text-ink-muted" />
                  </div>
                  <p
                    data-testid="admin-stats-comments-count"
                    className="mt-1 text-lg font-extrabold text-ink-primary sm:text-xl"
                  >
                    {settings.stats.commentsCount}
                  </p>
                </div>
              </div>
            )}

            {/* Workflow Tab Navigation */}
            <div
              role="tablist"
              aria-label="管理后台功能分栏"
              aria-orientation="horizontal"
              data-testid="admin-tabs-nav"
              className="flex items-center gap-1 overflow-x-auto rounded-2xl border border-line-subtle bg-surface p-1.5 shadow-card"
            >
              {ADMIN_TAB_ITEMS.map(({ key, label, Icon }, idx) => {
                const isActive = activeTab === key;
                const badgeCount =
                  key === 'reports'
                    ? reportCounts.pending
                    : key === 'tickets'
                      ? activeTicketsCount
                      : key === 'posts'
                        ? postsTotal
                        : key === 'announcements'
                          ? announcementCounts.active
                          : null;
                const hasTabError =
                  (key === 'reports' && Boolean(reportErr)) ||
                  (key === 'tickets' && Boolean(ticketsLoadErr)) ||
                  (key === 'posts' && Boolean(postsErr)) ||
                  (key === 'announcements' && Boolean(announcementsLoadErr)) ||
                  (key === 'trends' && Boolean(trendsLoadErr)) ||
                  (key === 'settings' && Boolean(settingsLoadErr));

                return (
                  <button
                    key={key}
                    ref={(el) => {
                      tabRefs.current[key] = el;
                    }}
                    type="button"
                    role="tab"
                    id={`admin-tab-${key}`}
                    aria-selected={isActive}
                    aria-controls={`admin-tabpanel-${key}`}
                    tabIndex={isActive ? 0 : -1}
                    data-testid={`admin-tab-${key}`}
                    onClick={() => selectTab(key)}
                    onKeyDown={(e) => handleTabKeyDown(e, idx)}
                    className={cn(
                      'inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl px-3 py-2 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
                      isActive
                        ? 'bg-accent text-accent-foreground shadow-sm'
                        : 'text-ink-secondary hover:bg-surface-muted hover:text-ink-primary',
                    )}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" />
                    <span>{label}</span>
                    {badgeCount !== null && (
                      <span
                        data-testid={`admin-tab-badge-${key}`}
                        className={cn(
                          'inline-flex min-w-[1.25rem] items-center justify-center rounded-full px-1.5 py-0.5 text-[11px] font-bold leading-none',
                          isActive
                            ? 'bg-white/20 text-accent-foreground'
                            : key === 'reports' && badgeCount > 0
                              ? 'bg-warning-bg text-warning-fg ring-1 ring-inset ring-warning-border/60'
                              : 'bg-surface-muted text-ink-secondary',
                        )}
                      >
                        {badgeCount}
                      </span>
                    )}
                    {hasTabError && !isActive && (
                      <span
                        aria-hidden="true"
                        className="h-1.5 w-1.5 shrink-0 rounded-full bg-danger"
                      />
                    )}
                  </button>
                );
              })}
            </div>

            <div
              role="tabpanel"
              id={`admin-tabpanel-${activeTab}`}
              aria-labelledby={`admin-tab-${activeTab}`}
              data-testid={`admin-tabpanel-${activeTab}`}
            >
              {activeTab === 'announcements' && (
                <AdminAnnouncementsPanel
                  announcements={announcements}
                  counts={announcementCounts}
                  statusFilter={announcementStatusFilter}
                  loading={loadingAnnouncements}
                  loadError={announcementsLoadErr}
                  onFilterChange={(nextStatus) => {
                    setAnnouncementStatusFilter(nextStatus);
                    void reloadAnnouncements(nextStatus);
                  }}
                  onReload={reloadAnnouncements}
                />
              )}

              {activeTab === 'settings' && (
                <div
                  data-testid="admin-settings-section"
                  className="grid grid-cols-1 gap-6 lg:grid-cols-2"
                >
                  {/* Resend & Site Settings */}
                  <section className="rounded-2xl border border-line-subtle bg-surface p-6">
                    <div className="mb-4 flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Key className="h-4 w-4 text-accent-text" />
                        <h2 className="text-base font-bold text-ink-primary">
                          Resend 邮件与站点配置
                        </h2>
                      </div>
                      {settings?.hasResendApiKey && (
                        <Badge variant="success">
                          <CheckCircle2 className="h-3 w-3" />
                          已配置 ({settings.resendApiKeyMasked})
                        </Badge>
                      )}
                    </div>

                    {(() => {
                      const isSettingsFormLocked =
                        settings === null || Boolean(settingsLoadErr);
                      return (
                        <form
                          onSubmit={handleSaveSettings}
                          className="space-y-4"
                        >
                          {isSettingsFormLocked && (
                            <Banner
                              variant="danger"
                              data-testid="admin-settings-load-guard"
                              className="flex-wrap items-center"
                              action={
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  disabled={loadingSettings || loadingDashboard}
                                  data-testid="admin-settings-reload-btn"
                                  onClick={() => {
                                    void reloadSettings();
                                  }}
                                  className="shrink-0 rounded-xl"
                                >
                                  {loadingSettings ? (
                                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                  ) : (
                                    <RefreshCw className="h-3.5 w-3.5" />
                                  )}
                                  重新加载配置
                                </Button>
                              }
                            >
                              <span>
                                {settingsLoadErr ??
                                  '尚未加载到当前站点配置，为防止空值覆盖线上参数，已禁止编辑与保存，请先重新加载配置。'}
                              </span>
                            </Banner>
                          )}

                          <div className="space-y-1.5">
                            <label
                              htmlFor="resend-api-key"
                              className="text-xs font-semibold text-ink-secondary"
                            >
                              Resend API Key
                            </label>
                            <Input
                              id="resend-api-key"
                              type="password"
                              value={resendApiKey}
                              disabled={isSettingsFormLocked || savingSettings}
                              onChange={(e) => setResendApiKey(e.target.value)}
                              placeholder="re_...（留空则保持当前配置）"
                            />
                            {settings?.hasResendApiKey && (
                              <div className="flex items-center justify-between text-[11px] text-ink-muted">
                                <span>
                                  当前脱敏密钥：{settings.resendApiKeyMasked}
                                </span>
                                <button
                                  type="button"
                                  data-testid="admin-clear-resend-key-btn"
                                  disabled={
                                    isSettingsFormLocked || savingSettings
                                  }
                                  onClick={() => {
                                    setClearKeyError(null);
                                    setClearKeyConfirmOpen(true);
                                  }}
                                  className="text-danger-fg hover:underline disabled:cursor-not-allowed disabled:opacity-50"
                                >
                                  清空密钥
                                </button>
                              </div>
                            )}
                          </div>

                          <div className="space-y-1.5">
                            <label
                              htmlFor="resend-from-email"
                              className="text-xs font-semibold text-ink-secondary"
                            >
                              发件人邮箱（From Email）
                            </label>
                            <Input
                              id="resend-from-email"
                              value={resendFromEmail}
                              disabled={isSettingsFormLocked || savingSettings}
                              onChange={(e) =>
                                setResendFromEmail(e.target.value)
                              }
                              placeholder="onboarding@resend.dev"
                            />
                          </div>

                          <div className="space-y-1.5">
                            <label
                              htmlFor="site-name"
                              className="text-xs font-semibold text-ink-secondary"
                            >
                              社区名称
                            </label>
                            <Input
                              id="site-name"
                              value={siteName}
                              disabled={isSettingsFormLocked || savingSettings}
                              onChange={(e) => setSiteName(e.target.value)}
                              placeholder="dev社区"
                            />
                          </div>

                          {settingsErr && (
                            <Banner
                              variant="danger"
                              onDismiss={() => setSettingsErr(null)}
                            >
                              {settingsErr}
                            </Banner>
                          )}

                          <Button
                            type="submit"
                            data-testid="admin-save-settings-btn"
                            disabled={savingSettings || isSettingsFormLocked}
                            className="w-full rounded-xl"
                          >
                            {savingSettings && (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            )}
                            保存配置
                          </Button>
                        </form>
                      );
                    })()}
                  </section>

                  {/* Change Admin Password */}
                  <AdminPasswordFormSection
                    Icon={Lock}
                    currentPasswordInputRef={currentPasswordInputRef}
                    currentPassword={currentPassword}
                    onCurrentPasswordChange={setCurrentPassword}
                    newPassword={newPassword}
                    onNewPasswordChange={setNewPassword}
                    confirmPassword={confirmPassword}
                    onConfirmPasswordChange={setConfirmPassword}
                    newPasswordPlaceholder="输入新密码"
                    error={pwdErr}
                    onDismissError={() => setPwdErr(null)}
                    saving={savingPwd}
                    submitLabel="更新管理员密码"
                    submitVariant="outline"
                    onSubmit={handleChangePassword}
                  />
                </div>
              )}

              {/* Google Trends Observe-Only & Curated Pipeline Panel */}
              {activeTab === 'trends' && (
                <section
                  data-testid="admin-trends-section"
                  className="rounded-2xl border border-line-subtle bg-surface p-6"
                >
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <TrendingUp className="h-4 w-4 text-success" />
                      <h2 className="text-base font-bold text-ink-primary">
                        Google Trends 热点观测采集与策展监控（@热点观察）
                      </h2>
                      <Badge variant={trendEnabled ? 'success' : 'neutral'}>
                        {trendEnabled ? '定时观测已开启' : '定时观测已暂停'}
                      </Badge>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={syncingTrends}
                        data-testid="trends-manual-publish-templates-btn"
                        onClick={() => {
                          setTemplatePublishError(null);
                          setConfirmTemplatePublishOpen(true);
                        }}
                        className="rounded-xl text-xs"
                      >
                        手动模板发帖
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        disabled={syncingTrends}
                        data-testid="trends-manual-sync-btn"
                        onClick={() => {
                          void handleManualTrendsSync(false);
                        }}
                        className="rounded-xl"
                      >
                        {syncingTrends ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <RefreshCw className="h-3.5 w-3.5" />
                        )}
                        立即同步一次（仅观测）
                      </Button>
                    </div>
                  </div>

                  <form
                    onSubmit={handleSaveTrendsConfig}
                    className="grid grid-cols-1 gap-4 rounded-xl border border-line-subtle bg-surface-subtle p-4 sm:grid-cols-2 lg:grid-cols-5"
                  >
                    <div className="space-y-1.5">
                      <span className="text-xs font-semibold text-ink-secondary">
                        Cron 定时观测采集
                      </span>
                      <button
                        type="button"
                        aria-pressed={trendEnabled}
                        data-testid="trends-enabled-toggle"
                        onClick={() => setTrendEnabled((prev) => !prev)}
                        className={cn(
                          'flex h-9 w-full items-center justify-center rounded-xl border text-xs font-semibold transition',
                          trendEnabled
                            ? 'border-success-border bg-success-bg text-success-fg hover:bg-success-bg/80'
                            : 'border-line-strong bg-surface text-ink-secondary hover:bg-surface-muted',
                        )}
                      >
                        {trendEnabled
                          ? '已开启（每 4 小时，仅观测）'
                          : '已暂停'}
                      </button>
                    </div>

                    <div className="space-y-1.5">
                      <label
                        htmlFor="trends-geo"
                        className="text-xs font-semibold text-ink-secondary"
                      >
                        目标地区
                      </label>
                      <select
                        id="trends-geo"
                        data-testid="trends-geo-select"
                        value={trendGeo}
                        onChange={(e) =>
                          setTrendGeo(e.target.value as TrendGeo)
                        }
                        className="h-9 w-full rounded-xl border border-line-strong bg-surface px-3 text-xs font-medium text-ink-primary focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
                      >
                        <option value="US">美国 (US)</option>
                        <option value="TW">中国台湾 (TW)</option>
                        <option value="HK">中国香港 (HK)</option>
                        <option value="JP">日本 (JP)</option>
                        <option value="SG">新加坡 (SG)</option>
                        <option value="GB">英国 (GB)</option>
                      </select>
                    </div>

                    <div className="space-y-1.5">
                      <label
                        htmlFor="trends-max-posts"
                        className="text-xs font-semibold text-ink-muted"
                      >
                        单次模板发帖上限 (1-10)
                      </label>
                      <Input
                        id="trends-max-posts"
                        data-testid="trends-max-posts-input"
                        type="number"
                        min={1}
                        max={10}
                        value={trendMaxPosts}
                        onChange={(e) => {
                          const next = Number.parseInt(e.target.value, 10);
                          setTrendMaxPosts(
                            Number.isFinite(next)
                              ? Math.max(1, Math.min(10, next))
                              : 3,
                          );
                        }}
                        className="h-9"
                      />
                      <p className="text-[11px] text-ink-muted">
                        仅显式手动模板发帖时生效，不影响 Cron 观测
                      </p>
                    </div>

                    <div className="space-y-1.5">
                      <label
                        htmlFor="trends-filter-mode"
                        className="text-xs font-semibold text-ink-secondary"
                      >
                        关键词过滤策略
                      </label>
                      <select
                        id="trends-filter-mode"
                        data-testid="trends-filter-mode-select"
                        value={trendFilterMode}
                        onChange={(e) =>
                          setTrendFilterMode(e.target.value as TrendFilterMode)
                        }
                        className="h-9 w-full rounded-xl border border-line-strong bg-surface px-3 text-xs font-medium text-ink-primary focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
                      >
                        <option value="tech_only">仅开发者/科技热点</option>
                        <option value="balanced">科技优先 + 高热度均衡</option>
                        <option value="all">全部热点（排除黑名单）</option>
                      </select>
                    </div>

                    <div className="flex items-end">
                      <Button
                        type="submit"
                        variant="outline"
                        disabled={savingTrendsConfig}
                        data-testid="trends-save-config-btn"
                        className="h-9 w-full rounded-xl"
                      >
                        {savingTrendsConfig && (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        )}
                        保存趋势配置
                      </Button>
                    </div>
                  </form>

                  {trendsLoadErr && (
                    <Banner
                      variant="danger"
                      data-testid="admin-trends-error-banner"
                      onDismiss={() => setTrendsLoadErr(null)}
                      className="mt-3 flex-wrap items-center"
                      action={
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={loadingTrends}
                          data-testid="admin-trends-retry-btn"
                          onClick={() => {
                            void reloadTrends();
                          }}
                          className="shrink-0 rounded-xl"
                        >
                          {loadingTrends ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <RefreshCw className="h-3.5 w-3.5" />
                          )}
                          重试
                        </Button>
                      }
                    >
                      <span>{trendsLoadErr}</span>
                    </Banner>
                  )}
                  {trendsErr && (
                    <Banner
                      variant="danger"
                      onDismiss={() => setTrendsErr(null)}
                      className="mt-3"
                    >
                      {trendsErr}
                    </Banner>
                  )}

                  {trendsStatus && (
                    <div className="mt-5 space-y-4">
                      {trendsStatus.pipelineHealth && (
                        <div
                          data-testid="trends-pipeline-health"
                          className="space-y-3"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-ink-secondary">
                              策展迁移管线健康度（@热点观察）
                            </span>
                            <Badge
                              variant={
                                trendsStatus.pipelineHealth.isStaleOver6h
                                  ? 'warning'
                                  : 'success'
                              }
                            >
                              {trendsStatus.pipelineHealth.isStaleOver6h
                                ? '超过 6 小时未更新'
                                : '更新正常（6 小时内）'}
                            </Badge>
                          </div>

                          {trendsStatus.pipelineHealth.isStaleOver6h && (
                            <Banner
                              variant="warning"
                              data-testid="trends-pipeline-stale-banner"
                            >
                              策展迁移管线断更告警：@热点观察 已超过 6
                              小时未发布新策展帖
                              {trendsStatus.pipelineHealth.latestPublishedAt
                                ? `（最近发布：${formatRelativeTime(trendsStatus.pipelineHealth.latestPublishedAt)}）`
                                : '（当前尚无已发布策展帖）'}
                              ，请检查每 6 小时 PR 迁移主链路是否按期合并。
                            </Banner>
                          )}

                          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                            <div className="rounded-xl border border-line-subtle bg-surface-subtle px-3.5 py-2.5">
                              <p className="text-[11px] text-ink-muted">
                                策展累计发帖
                              </p>
                              <p
                                data-testid="trends-pipeline-total-posts"
                                className="mt-1 text-base font-bold text-ink-primary"
                              >
                                {
                                  trendsStatus.pipelineHealth
                                    .totalPublishedPosts
                                }{' '}
                                <span className="text-xs font-normal text-ink-muted">
                                  篇
                                </span>
                              </p>
                            </div>
                            <div className="rounded-xl border border-line-subtle bg-surface-subtle px-3.5 py-2.5">
                              <p className="text-[11px] text-ink-muted">
                                最近发布时间
                              </p>
                              <p
                                data-testid="trends-pipeline-latest-published"
                                title={
                                  trendsStatus.pipelineHealth.latestPublishedAt
                                    ? formatFullTimestamp(
                                        trendsStatus.pipelineHealth
                                          .latestPublishedAt,
                                      )
                                    : undefined
                                }
                                className={cn(
                                  'mt-1 text-sm font-bold',
                                  trendsStatus.pipelineHealth.isStaleOver6h
                                    ? 'text-warning-fg'
                                    : 'text-ink-primary',
                                )}
                              >
                                {trendsStatus.pipelineHealth.latestPublishedAt
                                  ? formatRelativeTime(
                                      trendsStatus.pipelineHealth
                                        .latestPublishedAt,
                                    )
                                  : '暂无发布'}
                              </p>
                            </div>
                            <div className="rounded-xl border border-line-subtle bg-surface-subtle px-3.5 py-2.5">
                              <p className="text-[11px] text-ink-muted">
                                无封面贴数
                              </p>
                              <p
                                data-testid="trends-pipeline-missing-cover"
                                className={cn(
                                  'mt-1 text-base font-bold',
                                  trendsStatus.pipelineHealth
                                    .missingCoverCount > 0
                                    ? 'text-warning-fg'
                                    : 'text-ink-primary',
                                )}
                              >
                                {trendsStatus.pipelineHealth.missingCoverCount}{' '}
                                <span className="text-xs font-normal text-ink-muted">
                                  篇
                                </span>
                              </p>
                            </div>
                            <div className="rounded-xl border border-line-subtle bg-surface-subtle px-3.5 py-2.5">
                              <p className="text-[11px] text-ink-muted">
                                未标注语言贴数
                              </p>
                              <p
                                data-testid="trends-pipeline-missing-language"
                                className={cn(
                                  'mt-1 text-base font-bold',
                                  trendsStatus.pipelineHealth
                                    .missingLanguageCount > 0
                                    ? 'text-warning-fg'
                                    : 'text-ink-primary',
                                )}
                              >
                                {
                                  trendsStatus.pipelineHealth
                                    .missingLanguageCount
                                }{' '}
                                <span className="text-xs font-normal text-ink-muted">
                                  篇
                                </span>
                              </p>
                            </div>
                          </div>
                        </div>
                      )}

                      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                        <div>
                          <div className="mb-2 flex items-center justify-between text-xs font-semibold text-ink-secondary">
                            <span>
                              最近同步批次日志 ({trendsStatus.stats.totalRuns})
                            </span>
                            <span>
                              同步模板发帖 {trendsStatus.stats.totalPublished}{' '}
                              篇
                            </span>
                          </div>
                          {trendsStatus.recentRuns.length === 0 ? (
                            <p className="rounded-xl border border-dashed border-line-strong py-6 text-center text-xs text-ink-muted">
                              暂无同步记录，可点击右上角「立即同步一次」或等待
                              Cron 触发
                            </p>
                          ) : (
                            <div
                              data-testid="trends-runs-list"
                              className="space-y-2 max-h-64 overflow-y-auto pr-1"
                            >
                              {trendsStatus.recentRuns.map((run) => (
                                <div
                                  key={run.id}
                                  className="rounded-xl border border-line-subtle bg-surface-subtle px-3 py-2 text-xs"
                                >
                                  <div className="flex items-center justify-between gap-2">
                                    <div className="flex items-center gap-1.5">
                                      <Badge
                                        variant={
                                          run.status === 'success'
                                            ? 'success'
                                            : run.status === 'failed'
                                              ? 'danger'
                                              : run.status === 'running'
                                                ? 'info'
                                                : 'neutral'
                                        }
                                        className="px-2 text-[10px]"
                                      >
                                        {run.status === 'success'
                                          ? '成功'
                                          : run.status === 'failed'
                                            ? '失败'
                                            : run.status === 'skipped'
                                              ? '已跳过'
                                              : '执行中'}
                                      </Badge>
                                      <span className="font-semibold text-ink-primary">
                                        {run.triggerSource === 'cron'
                                          ? '定时'
                                          : '手动'}{' '}
                                        · {run.geo}
                                      </span>
                                    </div>
                                    <span className="text-[11px] text-ink-muted">
                                      {formatRelativeTime(run.startedAt)}
                                    </span>
                                  </div>
                                  <p className="mt-1 text-[11px] text-ink-muted">
                                    抓取 {run.fetchedCount} · 命中{' '}
                                    {run.matchedCount} · 发帖{' '}
                                    {run.publishedCount} · 更新{' '}
                                    {run.updatedCount}
                                  </p>
                                  {run.errorMessage && (
                                    <p className="mt-1 break-all text-[11px] text-danger-fg">
                                      {run.errorMessage}
                                    </p>
                                  )}
                                </div>
                              ))}
                            </div>
                          )}
                        </div>

                        <div>
                          <div className="mb-2 flex items-center justify-between text-xs font-semibold text-ink-secondary">
                            <span>最近追踪趋势词</span>
                            <span>
                              去重窗口 {trendsStatus.config.dedupWindowHours}h
                            </span>
                          </div>
                          {trendsStatus.recentTopics.length === 0 ? (
                            <p className="rounded-xl border border-dashed border-line-strong py-6 text-center text-xs text-ink-muted">
                              暂无趋势词快照
                            </p>
                          ) : (
                            <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                              {trendsStatus.recentTopics.map((topic) => (
                                <div
                                  key={topic.id}
                                  className="flex items-center justify-between gap-2 rounded-xl border border-line-subtle bg-surface-subtle px-3 py-2 text-xs"
                                >
                                  <div className="min-w-0">
                                    <p className="truncate font-semibold text-ink-primary">
                                      {topic.rawTitle}{' '}
                                      <span className="font-normal text-ink-muted">
                                        #{topic.normalizedTag}
                                      </span>
                                    </p>
                                    <p className="text-[11px] text-ink-muted">
                                      {topic.geo} · 热度{' '}
                                      {topic.approxTraffic || 'N/A'} · 状态{' '}
                                      {formatTrendTopicStatus(topic.status)}
                                    </p>
                                  </div>
                                  {topic.postId && (
                                    <a
                                      href={`/posts/${encodeURIComponent(topic.postId)}`}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex shrink-0 items-center gap-1 text-[11px] font-semibold text-accent-text hover:underline"
                                    >
                                      查看帖子
                                      <ExternalLink className="h-3 w-3" />
                                    </a>
                                  )}
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  )}
                </section>
              )}

              {/* Content Reports Moderation Queue */}
              {activeTab === 'reports' && (
                <section
                  data-testid="admin-reports-section"
                  className="rounded-2xl border border-line-subtle bg-surface p-6"
                >
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <Flag className="h-4 w-4 text-danger-fg" />
                      <h2 className="text-base font-bold text-ink-primary">
                        举报审核队列
                      </h2>
                      <Badge
                        variant={
                          reportCounts.pending > 0 ? 'warning' : 'neutral'
                        }
                        className="px-2 text-xs"
                      >
                        待处理 {reportCounts.pending}
                      </Badge>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {(
                          [
                            { key: 'all', label: '全部状态' },
                            {
                              key: 'pending',
                              label: `待处理 (${reportCounts.pending})`,
                            },
                            {
                              key: 'resolved',
                              label: `已处理 (${reportCounts.resolved})`,
                            },
                            {
                              key: 'dismissed',
                              label: `已驳回 (${reportCounts.dismissed})`,
                            },
                          ] as const
                        ).map((item) => (
                          <button
                            key={item.key}
                            type="button"
                            data-testid={`report-status-filter-${item.key}`}
                            onClick={() => {
                              setReportStatusFilter(item.key);
                              setReportsOffset(0);
                              setReportActionErrors({});
                              void reloadReports(item.key, reportTypeFilter, 0);
                            }}
                            className={cn(
                              'rounded-full px-3 py-1 text-xs font-semibold transition',
                              reportStatusFilter === item.key
                                ? 'bg-accent text-accent-foreground shadow-sm'
                                : 'bg-surface-muted text-ink-secondary hover:bg-surface-muted/80 hover:text-ink-primary',
                            )}
                          >
                            {item.label}
                          </button>
                        ))}
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {REPORT_TYPE_FILTER_OPTIONS.map((item) => (
                          <button
                            key={item.key}
                            type="button"
                            data-testid={`report-type-filter-${item.key}`}
                            onClick={() => {
                              setReportTypeFilter(item.key);
                              setReportsOffset(0);
                              setReportActionErrors({});
                              void reloadReports(
                                reportStatusFilter,
                                item.key,
                                0,
                              );
                            }}
                            className={cn(
                              'rounded-full px-2.5 py-1 text-xs font-medium transition',
                              reportTypeFilter === item.key
                                ? 'border border-accent bg-accent-soft text-accent-text'
                                : 'border border-line-subtle bg-surface-subtle text-ink-secondary hover:text-ink-primary',
                            )}
                          >
                            {item.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {reportErr && (
                    <Banner
                      variant="danger"
                      data-testid="admin-reports-error-banner"
                      onDismiss={() => setReportErr(null)}
                      className="mb-4 flex-wrap items-center"
                      action={
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={loadingReports}
                          data-testid="admin-reports-retry-btn"
                          onClick={() => {
                            void reloadReports(
                              reportStatusFilter,
                              reportTypeFilter,
                              reportsOffset,
                            );
                          }}
                          className="shrink-0 rounded-xl"
                        >
                          {loadingReports ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <RefreshCw className="h-3.5 w-3.5" />
                          )}
                          重试
                        </Button>
                      }
                    >
                      <span>{reportErr}</span>
                    </Banner>
                  )}

                  {loadingReports ? (
                    <div className="flex justify-center py-8 text-ink-muted">
                      <Loader2 className="h-5 w-5 animate-spin" />
                    </div>
                  ) : reports.length === 0 ? (
                    <p className="py-8 text-center text-xs text-ink-muted">
                      当前筛选条件下暂无举报记录
                    </p>
                  ) : (
                    <div className="space-y-4">
                      {reports.map((report) => {
                        const isHandling = handlingReportId === report.id;
                        const actionError = reportActionErrors[report.id];
                        const noteValue =
                          reportNoteDrafts[report.id] ??
                          report.resolutionNote ??
                          '';
                        const targetTypeMeta =
                          REPORT_TARGET_TYPE_META[report.targetType];
                        const targetTypeLabel = getReportTargetTypeLabel(
                          report.targetType,
                        );
                        const snapshotContent =
                          formatReportSnapshotContent(report);
                        const snapshotImages = extractSnapshotImages(
                          report.snapshot,
                        );
                        const snapshotIsLong =
                          isLongSnapshotText(snapshotContent);
                        const isSnapshotExpanded = Boolean(
                          expandedReportSnapshots[report.id],
                        );
                        const relatedPostId =
                          report.targetType === 'post'
                            ? report.targetId
                            : typeof report.snapshot?.postId === 'string'
                              ? report.snapshot.postId
                              : null;
                        const targetPostHref =
                          relatedPostId && report.targetExists
                            ? buildPostHref(
                                relatedPostId,
                                report.targetType === 'comment'
                                  ? { commentId: report.targetId }
                                  : undefined,
                              )
                            : null;
                        const targetUserHref =
                          report.targetType === 'user'
                            ? buildUserHref(report.targetId)
                            : null;
                        const targetModerationListHref =
                          report.targetType === 'moderation_list' &&
                          report.targetExists
                            ? buildModerationListHref(report.targetId)
                            : null;
                        const targetAuthorHref = report.targetAuthor.id
                          ? buildUserHref(report.targetAuthor.id)
                          : null;
                        const handledFullTime = report.handledAt
                          ? formatFullTimestamp(report.handledAt)
                          : null;

                        return (
                          <div
                            key={report.id}
                            data-testid={`admin-report-card-${report.id}`}
                            className="rounded-2xl border border-line-subtle bg-surface-subtle/60 p-4"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-2">
                                <Badge
                                  variant={
                                    report.status === 'pending'
                                      ? 'warning'
                                      : report.status === 'resolved'
                                        ? 'success'
                                        : 'neutral'
                                  }
                                >
                                  {report.statusLabel}
                                </Badge>
                                <Badge variant="neutral">
                                  {targetTypeLabel}
                                </Badge>
                                <Badge variant="danger">
                                  {report.reasonLabel}
                                </Badge>
                                {!report.targetExists && (
                                  <Badge variant="neutral">原内容已删除</Badge>
                                )}
                              </div>

                              <div className="flex flex-wrap items-center gap-2 text-xs text-ink-muted">
                                <span
                                  title={formatFullTimestamp(report.createdAt)}
                                >
                                  举报于 {formatRelativeTime(report.createdAt)}
                                </span>
                                {report.handledAt && handledFullTime && (
                                  <span
                                    data-testid={`report-handled-at-${report.id}`}
                                    title={`结案时间：${handledFullTime}`}
                                    className="inline-flex items-center gap-1 rounded-full bg-surface px-2 py-0.5 text-[11px] font-medium text-ink-secondary"
                                  >
                                    <Clock className="h-3 w-3 text-ink-muted" />
                                    结案于{' '}
                                    {formatRelativeTime(report.handledAt)}
                                    <span className="hidden sm:inline">
                                      （{handledFullTime}）
                                    </span>
                                  </span>
                                )}
                                {targetPostHref && (
                                  <a
                                    href={targetPostHref}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    data-testid={`report-target-link-${report.id}`}
                                    className="inline-flex items-center gap-1 font-semibold text-accent-text hover:underline"
                                  >
                                    {report.targetType === 'comment'
                                      ? '定位原评论'
                                      : '查看原帖'}
                                    <ExternalLink className="h-3 w-3" />
                                  </a>
                                )}
                                {targetUserHref && (
                                  <a
                                    href={targetUserHref}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    data-testid={`report-user-link-${report.id}`}
                                    className="inline-flex items-center gap-1 font-semibold text-accent-text hover:underline"
                                  >
                                    查看用户主页
                                    <ExternalLink className="h-3 w-3" />
                                  </a>
                                )}
                                {targetModerationListHref && (
                                  <a
                                    href={targetModerationListHref}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    data-testid={`report-moderation-list-link-${report.id}`}
                                    className="inline-flex items-center gap-1 font-semibold text-accent-text hover:underline"
                                  >
                                    查看治理名单
                                    <ExternalLink className="h-3 w-3" />
                                  </a>
                                )}
                              </div>
                            </div>

                            <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-secondary">
                              <span>
                                举报人：
                                <strong className="text-ink-primary">
                                  {report.reporter.nickname}
                                </strong>
                                {report.reporter.email
                                  ? ` (${report.reporter.email})`
                                  : ''}
                              </span>
                              <span>
                                被举报作者：
                                {targetAuthorHref ? (
                                  <a
                                    href={targetAuthorHref}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    data-testid={`report-author-link-${report.id}`}
                                    className="inline-flex items-center gap-0.5 font-bold text-accent-text hover:underline"
                                  >
                                    {report.targetAuthor.nickname}
                                    <ExternalLink className="h-3 w-3" />
                                  </a>
                                ) : (
                                  <strong className="text-ink-primary">
                                    {report.targetAuthor.nickname}
                                  </strong>
                                )}
                                {report.targetAuthor.email
                                  ? ` (${report.targetAuthor.email})`
                                  : ''}
                              </span>
                            </div>

                            {report.details && (
                              <p className="mt-2 text-xs text-ink-primary">
                                <span className="font-semibold text-ink-muted">
                                  补充说明：
                                </span>
                                {report.details}
                              </p>
                            )}

                            {(snapshotContent || snapshotImages.length > 0) && (
                              <div className="mt-2.5 rounded-xl border border-line-subtle bg-surface px-3.5 py-2.5 text-xs">
                                <div className="mb-1 text-[11px] font-semibold text-ink-muted">
                                  举报时内容快照（即使原内容已删除仍保留）
                                </div>
                                {snapshotContent && (
                                  <div>
                                    <p
                                      data-testid={`report-snapshot-content-${report.id}`}
                                      className={cn(
                                        'whitespace-pre-wrap break-words text-ink-secondary',
                                        snapshotIsLong &&
                                          !isSnapshotExpanded &&
                                          'line-clamp-4',
                                      )}
                                    >
                                      {snapshotContent}
                                    </p>
                                    {snapshotIsLong && (
                                      <button
                                        type="button"
                                        data-testid={`report-snapshot-expand-${report.id}`}
                                        onClick={() =>
                                          setExpandedReportSnapshots(
                                            (prev) => ({
                                              ...prev,
                                              [report.id]: !prev[report.id],
                                            }),
                                          )
                                        }
                                        className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-semibold text-accent-text hover:underline"
                                      >
                                        {isSnapshotExpanded ? (
                                          <>
                                            <ChevronUp className="h-3 w-3" />
                                            收起
                                          </>
                                        ) : (
                                          <>
                                            <ChevronDown className="h-3 w-3" />
                                            展开全文
                                          </>
                                        )}
                                      </button>
                                    )}
                                  </div>
                                )}
                                {snapshotImages.length > 0 && (
                                  <div
                                    data-testid={`report-snapshot-images-${report.id}`}
                                    className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-4"
                                  >
                                    {snapshotImages.map((img, idx) => (
                                      <button
                                        key={img.url}
                                        type="button"
                                        data-testid={`report-snapshot-image-${report.id}-${idx}`}
                                        aria-label={`查看大图 ${idx + 1} / ${snapshotImages.length}`}
                                        onClick={() =>
                                          setLightboxState({
                                            images: snapshotImages,
                                            initialIndex: idx,
                                          })
                                        }
                                        className="group relative overflow-hidden rounded-lg border border-line-subtle bg-surface-subtle focus:outline-none focus:ring-2 focus:ring-accent"
                                      >
                                        <img
                                          src={img.url}
                                          alt={
                                            img.alt || `举报快照图片 ${idx + 1}`
                                          }
                                          loading="lazy"
                                          className="h-24 w-full object-cover transition duration-150 group-hover:scale-105"
                                        />
                                      </button>
                                    ))}
                                  </div>
                                )}
                              </div>
                            )}

                            <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-end">
                              <Textarea
                                rows={2}
                                value={noteValue}
                                onChange={(e) =>
                                  setReportNoteDrafts((prev) => ({
                                    ...prev,
                                    [report.id]: e.target.value,
                                  }))
                                }
                                placeholder="填写处理备注（可选）..."
                                className="min-h-[56px] flex-1 text-xs"
                              />
                              <div className="flex flex-wrap items-center gap-2">
                                {(report.status === 'resolved' ||
                                  report.status === 'dismissed') && (
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    disabled={isHandling}
                                    data-testid={`report-reopen-btn-${report.id}`}
                                    onClick={() => {
                                      void handleReportAction(
                                        report,
                                        'pending',
                                        false,
                                      ).catch(() => {});
                                    }}
                                  >
                                    {isHandling ? (
                                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                    ) : (
                                      <RotateCcw className="h-3.5 w-3.5" />
                                    )}
                                    重新打开
                                  </Button>
                                )}
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  disabled={
                                    isHandling || report.status === 'dismissed'
                                  }
                                  data-testid={`report-dismiss-btn-${report.id}`}
                                  onClick={() => {
                                    void handleReportAction(
                                      report,
                                      'dismissed',
                                      false,
                                    ).catch(() => {});
                                  }}
                                >
                                  <XCircle className="h-3.5 w-3.5" />
                                  驳回忽略
                                </Button>
                                <Button
                                  type="button"
                                  size="sm"
                                  disabled={
                                    isHandling || report.status === 'resolved'
                                  }
                                  data-testid={`report-resolve-btn-${report.id}`}
                                  onClick={() => {
                                    void handleReportAction(
                                      report,
                                      'resolved',
                                      false,
                                    ).catch(() => {});
                                  }}
                                >
                                  {isHandling ? (
                                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                  ) : (
                                    <CheckCircle2 className="h-3.5 w-3.5" />
                                  )}
                                  标记已处理
                                </Button>
                                {targetTypeMeta?.deletable &&
                                  report.targetExists && (
                                    <Button
                                      type="button"
                                      size="sm"
                                      variant="destructive"
                                      disabled={isHandling}
                                      data-testid={`report-delete-resolve-btn-${report.id}`}
                                      onClick={() => {
                                        setDeleteReportError(null);
                                        setDeleteReportTarget(report);
                                      }}
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                      {targetTypeMeta.deleteActionLabel ??
                                        '删除并结案'}
                                    </Button>
                                  )}
                              </div>
                            </div>

                            {actionError && (
                              <Banner
                                variant="danger"
                                data-testid={`admin-report-action-error-${report.id}`}
                                onDismiss={() =>
                                  clearReportActionError(report.id)
                                }
                                className="mt-3 flex-wrap items-center"
                                action={
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    disabled={isHandling}
                                    data-testid={`admin-report-action-retry-btn-${report.id}`}
                                    onClick={() => {
                                      void handleReportAction(
                                        report,
                                        actionError.status,
                                        false,
                                      ).catch(() => {});
                                    }}
                                    className="shrink-0 rounded-xl"
                                  >
                                    {isHandling ? (
                                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                    ) : (
                                      <RefreshCw className="h-3.5 w-3.5" />
                                    )}
                                    重试
                                  </Button>
                                }
                              >
                                <span>{actionError.message}</span>
                              </Banner>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  <AdminOffsetPagination
                    total={reportsTotal}
                    offset={reportsOffset}
                    pageSize={ADMIN_REPORTS_PAGE_SIZE}
                    loading={loadingReports}
                    disableNext={reportsOffset + reports.length >= reportsTotal}
                    testIdPrefix="admin-reports"
                    onPrev={() => {
                      setReportActionErrors({});
                      void reloadReports(
                        reportStatusFilter,
                        reportTypeFilter,
                        Math.max(0, reportsOffset - ADMIN_REPORTS_PAGE_SIZE),
                      );
                    }}
                    onNext={() => {
                      setReportActionErrors({});
                      void reloadReports(
                        reportStatusFilter,
                        reportTypeFilter,
                        reportsOffset + ADMIN_REPORTS_PAGE_SIZE,
                      );
                    }}
                  />
                </section>
              )}

              {/* Feedback Tickets Management */}
              {activeTab === 'tickets' && (
                <section
                  data-testid="admin-feedback-tickets-section"
                  className="rounded-2xl border border-line-subtle bg-surface p-6"
                >
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <Ticket className="h-4 w-4 text-accent-text" />
                      <h2 className="text-base font-bold text-ink-primary">
                        反馈工单管理（@官方反馈）
                      </h2>
                      <Badge
                        variant="neutral"
                        data-testid="admin-tickets-summary-badge"
                        className="px-2 text-xs"
                      >
                        待处理 {activeTicketsCount} / 共 {tickets.length}
                      </Badge>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {(
                        [
                          'all',
                          'pending',
                          'confirmed',
                          'in_progress',
                          'launched',
                          'closed',
                        ] as const
                      ).map((st) => (
                        <button
                          key={st}
                          type="button"
                          onClick={() => setTicketFilter(st)}
                          className={cn(
                            'rounded-full px-3 py-1 text-xs font-semibold transition',
                            ticketFilter === st
                              ? 'bg-accent text-accent-foreground shadow-sm'
                              : 'bg-surface-muted text-ink-secondary hover:bg-surface-muted/80 hover:text-ink-primary',
                          )}
                        >
                          {st === 'all' ? '全部' : TICKET_STATUS_META[st].label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {ticketsLoadErr && (
                    <Banner
                      variant="danger"
                      data-testid="admin-tickets-error-banner"
                      onDismiss={() => setTicketsLoadErr(null)}
                      className="mb-4 flex-wrap items-center"
                      action={
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={loadingTickets}
                          data-testid="admin-tickets-retry-btn"
                          onClick={() => {
                            void reloadTickets();
                          }}
                          className="shrink-0 rounded-xl"
                        >
                          {loadingTickets ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <RefreshCw className="h-3.5 w-3.5" />
                          )}
                          重试
                        </Button>
                      }
                    >
                      <span>{ticketsLoadErr}</span>
                    </Banner>
                  )}
                  {ticketErr && (
                    <Banner
                      variant="danger"
                      onDismiss={() => setTicketErr(null)}
                      className="mb-4"
                    >
                      {ticketErr}
                    </Banner>
                  )}

                  {filteredTickets.length === 0 ? (
                    <p className="py-8 text-center text-xs text-ink-muted">
                      暂无匹配的反馈工单
                    </p>
                  ) : (
                    <div className="space-y-4">
                      {filteredTickets.map((ticket) => {
                        const targetStatus = getTicketTargetStatus(ticket);
                        const draftText =
                          ticketReplyDrafts[ticket.id] ??
                          TICKET_REPLY_TEMPLATES[targetStatus] ??
                          '';
                        const isSubmitting = replyingTicketId === ticket.id;

                        return (
                          <div
                            key={ticket.id}
                            data-testid={`admin-ticket-${ticket.id}`}
                            className="space-y-3 rounded-2xl border border-line-subtle bg-surface-subtle p-4"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-2">
                                <TicketStatusBadge
                                  status={ticket.status}
                                  prefix=""
                                />
                                <span className="text-xs font-semibold text-ink-primary">
                                  {ticket.author.nickname}
                                </span>
                                <span className="text-[11px] text-ink-muted">
                                  ({ticket.author.email})
                                </span>
                                <span className="text-[11px] text-ink-muted">
                                  · {formatRelativeTime(ticket.createdAt)}
                                </span>
                              </div>

                              <a
                                href={`/posts/${encodeURIComponent(ticket.postId)}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-xs font-semibold text-accent-text hover:underline"
                              >
                                查看原帖 ({ticket.post.commentsCount} 评论)
                                <ExternalLink className="h-3 w-3" />
                              </a>
                            </div>

                            <p className="whitespace-pre-wrap rounded-xl border border-line-subtle bg-surface px-3.5 py-2.5 text-sm text-ink-primary">
                              {ticket.post.content}
                            </p>

                            {ticket.statusNote && (
                              <p className="text-xs text-ink-muted">
                                最新官方答复：
                                <span className="text-ink-secondary">
                                  {ticket.statusNote}
                                </span>
                              </p>
                            )}

                            <div className="flex flex-col gap-2.5 pt-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="mr-1 text-xs font-semibold text-ink-secondary">
                                  流转至状态：
                                </span>
                                {(
                                  [
                                    'confirmed',
                                    'in_progress',
                                    'launched',
                                    'closed',
                                  ] as const
                                ).map((st) => (
                                  <button
                                    key={st}
                                    type="button"
                                    data-testid={`ticket-status-btn-${ticket.id}-${st}`}
                                    onClick={() =>
                                      handleSelectTicketStatus(ticket.id, st)
                                    }
                                    className={cn(
                                      'rounded-full border px-3 py-1 text-xs font-semibold transition',
                                      targetStatus === st
                                        ? 'border-accent bg-accent text-accent-foreground'
                                        : 'border-line-strong bg-surface text-ink-secondary hover:bg-surface-muted hover:text-ink-primary',
                                    )}
                                  >
                                    {TICKET_STATUS_META[st].label}
                                  </button>
                                ))}
                              </div>

                              <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
                                <Textarea
                                  rows={2}
                                  value={draftText}
                                  onChange={(e) =>
                                    setTicketReplyDrafts((prev) => ({
                                      ...prev,
                                      [ticket.id]: e.target.value,
                                    }))
                                  }
                                  placeholder="输入官方回复内容，将同步评论到原帖下并通知反馈者..."
                                  className="min-h-[64px] flex-1 text-xs"
                                />
                                <Button
                                  type="button"
                                  size="sm"
                                  disabled={isSubmitting || !draftText.trim()}
                                  data-testid={`ticket-reply-submit-${ticket.id}`}
                                  onClick={() => handleReplyTicket(ticket)}
                                  className="h-9 shrink-0 rounded-xl px-4"
                                >
                                  {isSubmitting ? (
                                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                  ) : (
                                    <Send className="h-3.5 w-3.5" />
                                  )}
                                  确认并回复原帖
                                </Button>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>
              )}

              {/* Posts Moderation */}
              {activeTab === 'posts' && (
                <section
                  data-testid="admin-posts-section"
                  className="rounded-2xl border border-line-subtle bg-surface p-6"
                >
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <h2 className="text-base font-bold text-ink-primary">
                        内容管理
                      </h2>
                      <Badge
                        variant="neutral"
                        data-testid="admin-posts-total-badge"
                        className="px-2 text-xs"
                      >
                        共 {postsTotal} 条
                      </Badge>
                    </div>

                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        void loadPosts(0, postsSearchInput.trim());
                      }}
                      className="flex w-full flex-wrap items-center gap-2 sm:w-auto"
                    >
                      <div className="relative flex-1 sm:w-64">
                        <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-muted" />
                        <Input
                          data-testid="admin-posts-search-input"
                          value={postsSearchInput}
                          onChange={(e) => setPostsSearchInput(e.target.value)}
                          placeholder="搜索正文、作者昵称或邮箱..."
                          className="h-9 pl-8 pr-8 text-xs"
                        />
                        {(postsSearchInput || postsQuery) && (
                          <button
                            type="button"
                            aria-label="清空搜索"
                            data-testid="admin-posts-search-clear"
                            onClick={() => {
                              setPostsSearchInput('');
                              void loadPosts(0, '');
                            }}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-ink-muted hover:text-ink-primary"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                      <Button
                        type="submit"
                        size="sm"
                        variant="outline"
                        disabled={loadingPosts}
                        data-testid="admin-posts-search-submit"
                        className="h-9 rounded-xl"
                      >
                        {loadingPosts ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Search className="h-3.5 w-3.5" />
                        )}
                        搜索
                      </Button>
                    </form>
                  </div>

                  {postsErr && (
                    <Banner
                      variant="danger"
                      data-testid="admin-posts-error-banner"
                      onDismiss={() => setPostsErr(null)}
                      className="mb-4 flex-wrap items-center"
                      action={
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={loadingPosts}
                          data-testid="admin-posts-retry-btn"
                          onClick={() => {
                            void loadPosts(postsOffset, postsQuery);
                          }}
                          className="shrink-0 rounded-xl"
                        >
                          {loadingPosts ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <RefreshCw className="h-3.5 w-3.5" />
                          )}
                          重试
                        </Button>
                      }
                    >
                      <span>{postsErr}</span>
                    </Banner>
                  )}

                  {loadingPosts ? (
                    <div className="flex justify-center py-8 text-ink-muted">
                      <Loader2 className="h-5 w-5 animate-spin" />
                    </div>
                  ) : posts.length === 0 ? (
                    <p className="py-8 text-center text-xs text-ink-muted">
                      {postsQuery
                        ? `未找到包含「${postsQuery}」的帖子`
                        : '暂无社区图文'}
                    </p>
                  ) : (
                    <div className="divide-y divide-line-subtle">
                      {posts.map((post) => (
                        <div
                          key={post.id}
                          data-testid={`admin-post-row-${post.id}`}
                          className="flex items-center justify-between gap-4 py-3.5 first:pt-0 last:pb-0"
                        >
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-semibold text-ink-primary">
                              {post.contentPreview || post.content}
                            </p>
                            <p className="mt-0.5 truncate text-xs text-ink-muted">
                              {post.author.nickname} ({post.author.email}) ·{' '}
                              {formatRelativeTime(post.createdAt)} · 点赞{' '}
                              {post.likesCount} · 评论 {post.commentsCount}
                            </p>
                          </div>
                          <div className="flex shrink-0 items-center gap-2">
                            <a
                              href={`/posts/${encodeURIComponent(post.id)}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              data-testid={`admin-post-view-link-${post.id}`}
                              className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-accent-text transition hover:bg-accent-soft hover:underline"
                            >
                              查看原帖
                              <ExternalLink className="h-3.5 w-3.5" />
                            </a>
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              disabled={deletingId === post.id}
                              onClick={() => {
                                setDeleteError(null);
                                setDeleteTarget(post);
                              }}
                              className="shrink-0 text-danger-fg hover:bg-danger-bg hover:text-danger-fg"
                            >
                              {deletingId === post.id ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Trash2 className="h-3.5 w-3.5" />
                              )}
                              下架删除
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  <AdminOffsetPagination
                    total={postsTotal}
                    offset={postsOffset}
                    pageSize={ADMIN_POSTS_PAGE_SIZE}
                    loading={loadingPosts}
                    disableNext={!postsHasMore}
                    testIdPrefix="admin-posts"
                    onPrev={() => {
                      void loadPosts(
                        Math.max(0, postsOffset - ADMIN_POSTS_PAGE_SIZE),
                        postsQuery,
                      );
                    }}
                    onNext={() => {
                      void loadPosts(
                        postsOffset + ADMIN_POSTS_PAGE_SIZE,
                        postsQuery,
                      );
                    }}
                  />
                </section>
              )}
            </div>
          </>
        )}
      </main>

      <ImageLightboxDialog
        open={Boolean(lightboxState)}
        onOpenChange={(open) => {
          if (!open) setLightboxState(null);
        }}
        images={lightboxState?.images}
        initialIndex={lightboxState?.initialIndex ?? 0}
        fallbackAlt="举报内容快照原图"
      />

      <ConfirmDialog
        open={clearKeyConfirmOpen}
        onOpenChange={(open) => {
          if (!clearingKey && !open) {
            setClearKeyConfirmOpen(false);
            setClearKeyError(null);
          }
        }}
        title="确认清空 Resend API Key？"
        description="清空后若生产环境未配置 RESEND_API_KEY 环境变量回退，邮箱验证码登录接口将直接返回 503，导致用户无法通过邮箱验证码登录。确认要继续清空吗？"
        confirmLabel="确认清空密钥"
        cancelLabel="取消"
        variant="destructive"
        loading={clearingKey}
        error={clearKeyError}
        onConfirm={handleConfirmClearResendKey}
        testId="admin-clear-resend-key-confirm-dialog"
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!deletingId && !open) {
            setDeleteTarget(null);
            setDeleteError(null);
          }
        }}
        title="确认下架并删除该动态？"
        description="下架删除后将永久移除该动态及其全部评论与互动数据，此操作无法撤销。"
        confirmLabel="确认下架删除"
        cancelLabel="取消"
        variant="destructive"
        loading={Boolean(deletingId)}
        error={deleteError}
        onConfirm={handleConfirmDeletePost}
        testId="admin-delete-post-confirm-dialog"
      >
        {deleteTarget && (
          <div className="rounded-2xl border border-line-subtle bg-surface-subtle p-3.5 text-xs">
            <div className="flex items-center justify-between gap-2 text-ink-muted">
              <span className="truncate font-semibold text-ink-primary">
                作者：{deleteTarget.author.nickname}
              </span>
              <span className="shrink-0">
                {deleteTarget.commentsCount} 条评论
              </span>
            </div>
            <p className="mt-1.5 line-clamp-3 whitespace-pre-wrap text-ink-secondary">
              {deleteTarget.contentPreview || deleteTarget.content}
            </p>
          </div>
        )}
      </ConfirmDialog>
      <ConfirmDialog
        open={confirmTemplatePublishOpen}
        onOpenChange={(open) => {
          if (!syncingTrends) {
            setConfirmTemplatePublishOpen(open);
            if (!open) {
              setTemplatePublishError(null);
            }
          }
        }}
        title="确认启用手动模板发帖？"
        description={`默认同步仅执行趋势观测采集。确认后将按当前筛选策略最多发布 ${trendMaxPosts} 篇旧版模板贴（自动标注中文 language='zh'），可能影响社区策展内容一致性。确认继续吗？`}
        confirmLabel="确认发布模板贴"
        cancelLabel="取消"
        variant="destructive"
        loading={syncingTrends}
        error={templatePublishError}
        onConfirm={() => {
          void handleManualTrendsSync(true);
        }}
        testId="admin-trends-publish-templates-confirm-dialog"
      />
      <ConfirmDialog
        open={Boolean(deleteReportTarget)}
        onOpenChange={(open) => {
          if (!handlingReportId && !open) {
            setDeleteReportTarget(null);
            setDeleteReportError(null);
          }
        }}
        title={
          (deleteReportTarget
            ? REPORT_TARGET_TYPE_META[deleteReportTarget.targetType]
                ?.deleteConfirmTitle
            : undefined) ?? '确认删除被举报内容并结案？'
        }
        description="删除后该内容将从社区永久移除（举报快照记录仍会保留用于审计），并将本条举报标记为已处理。"
        confirmLabel="确认删除并结案"
        cancelLabel="取消"
        variant="destructive"
        loading={Boolean(handlingReportId)}
        error={deleteReportError}
        onConfirm={handleConfirmDeleteReportTarget}
        testId="admin-delete-report-target-confirm-dialog"
      />
    </div>
  );
}
