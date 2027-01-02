import * as Tabs from '@radix-ui/react-tabs';
import {
  Ban,
  BellOff,
  Check,
  Download,
  EyeOff,
  Flag,
  Hash,
  Layers,
  Loader2,
  Lock,
  Pencil,
  Plus,
  RotateCcw,
  Shield,
  ShieldAlert,
  Trash2,
  Upload,
  VolumeX,
  X,
} from 'lucide-react';
import * as React from 'react';
import { AvatarBadge } from '@/components/AvatarBadge';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import {
  LazyDialogBoundary,
  LazySectionBoundary,
} from '@/components/LazyBoundaries';
import { OfficialBadge } from '@/components/OfficialBadge';

const LazyCsvImportDialog = React.lazy(() =>
  import('@/components/CsvImportDialog').then((m) => ({
    default: m.CsvImportDialog,
  })),
);

const LazyPrivacyAccountSection = React.lazy(() =>
  import('@/components/PrivacyAccountSection').then((m) => ({
    default: m.PrivacyAccountSection,
  })),
);

const ModerationListsTabPanel = React.lazy(() =>
  import('@/components/ModerationListsTabPanel').then((m) => ({
    default: m.ModerationListsTabPanel,
  })),
);

import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  SettingsDialogBody,
  SettingsDialogContent,
} from '@/components/ui/dialog';
import type { ToastVariant } from '@/components/ui/toast';
import type {
  BlockedUserItem,
  HiddenPostItem,
  MutedThreadItem,
  MutedUserItem,
  MutedWordAction,
  MutedWordActorScope,
  MutedWordContext,
  MutedWordItem,
  MutedWordTarget,
  MyReportCounts,
  MyReportItem,
  PostSubscriptionPolicy,
  ReportStatus,
  ReportTargetType,
  UserProfile,
} from '@/lib/api';
import { ApiError } from '@/lib/apiClient';
import {
  emitSafetySyncForCsvImport,
  getEffectiveImportChanges,
} from '@/lib/csvImportFeedback';
import {
  downloadCategoryCsv,
  type ExportCsvCategory,
  ExportRateLimitError,
  formatExportCooldown,
} from '@/lib/exportApi';
import { MUTE_DURATION_OPTIONS } from '@/lib/muteOptions';
import {
  createMutedWord,
  deleteMutedWord,
  listBlockedUsers,
  listHiddenPosts,
  listMutedThreads,
  listMutedUsers,
  listMutedWords,
  listMyReports,
  unblockUser,
  unhidePost,
  unmuteThread,
  unmuteUser,
  updateMutedWord,
} from '@/lib/safetyApi';
import {
  createInitialLazySafetyListStates,
  DEFAULT_TAB_BY_SAFETY_GROUP,
  formatMutedWordDisplayTerm,
  getCsvImportRefreshTarget,
  getDefaultMutedWordWholeWord,
  getDefaultTabForSafetyGroup,
  getMutedWordWholeWordHint,
  getSafetyGroupForTab,
  getSafetyRemovalConfirmCopy,
  getVisibleSafetyGroups,
  isLazySafetyListTab,
  type LazySafetyListKey,
  type LazySafetyListStateMap,
  type PendingSafetyRemoval,
  resolveInitialSafetyTab,
  resolveMutedWordEditState,
  SAFETY_LIST_FALLBACK_ERRORS,
  type SafetyListsGroupId,
  type SafetyListsTab,
  setLazySafetyListState,
  shouldFetchLazySafetyList,
  validateMutedWordSubmission,
} from '@/lib/safetyListsHelpers';
import { emitSafetySync } from '@/lib/safetySync';
import { cn, formatRelativeTime } from '@/lib/utils';

const DEFAULT_MAX_MUTED_WORDS = 50;

const TARGET_LABELS: Record<MutedWordTarget, string> = {
  both: '正文与话题',
  content: '仅正文',
  tag: '仅话题',
};

const ACTOR_SCOPE_LABELS: Record<MutedWordActorScope, string> = {
  all: '全部用户',
  exclude_following: '排除已关注',
};

const ACTION_LABELS: Record<MutedWordAction, string> = {
  warn: '折叠警告',
  hide: '彻底隐藏',
};

const CONTEXT_OPTIONS: Array<{
  value: MutedWordContext;
  label: string;
  shortLabel: string;
  testId: string;
}> = [
  {
    value: 'home',
    label: '首页关注与列表',
    shortLabel: '首页',
    testId: 'muted-word-context-home',
  },
  {
    value: 'discover',
    label: '发现与搜索',
    shortLabel: '发现',
    testId: 'muted-word-context-discover',
  },
  {
    value: 'profile',
    label: '个人主页',
    shortLabel: '主页',
    testId: 'muted-word-context-profile',
  },
  {
    value: 'notifications',
    label: '通知',
    shortLabel: '通知',
    testId: 'muted-word-notifications-checkbox',
  },
];

const DEFAULT_FORM_CONTEXTS: MutedWordContext[] = [
  'home',
  'discover',
  'profile',
];

function getRuleContexts(rule: MutedWordItem): MutedWordContext[] {
  const base =
    Array.isArray(rule.contexts) && rule.contexts.length > 0
      ? rule.contexts
      : DEFAULT_FORM_CONTEXTS;
  const set = new Set<MutedWordContext>(base);
  if (rule.muteNotifications) {
    set.add('notifications');
  } else {
    set.delete('notifications');
  }
  return CONTEXT_OPTIONS.map((opt) => opt.value).filter((ctx) => set.has(ctx));
}

function formatRuleFeedContextsSummary(rule: MutedWordItem): string {
  const activeFeedContexts = CONTEXT_OPTIONS.filter(
    (opt) =>
      opt.value !== 'notifications' &&
      (rule.contexts?.includes(opt.value) ?? true),
  );
  if (activeFeedContexts.length === 0) return '';
  if (activeFeedContexts.length === 3) return '全信息流';
  return activeFeedContexts.map((opt) => opt.shortLabel).join(' / ');
}

function formatRemainingExpiry(expiresAt: string | null): string {
  if (!expiresAt) return '永久';
  const diffMs = new Date(expiresAt).getTime() - Date.now();
  if (!Number.isFinite(diffMs) || diffMs <= 0) return '即将到期';
  const hours = Math.ceil(diffMs / (60 * 60 * 1000));
  if (hours < 24) return `剩余约 ${hours} 小时`;
  const days = Math.ceil(hours / 24);
  return `剩余约 ${days} 天`;
}

function inferDurationHours(expiresAt: string | null): number | null {
  if (!expiresAt) return null;
  const diffMs = new Date(expiresAt).getTime() - Date.now();
  if (!Number.isFinite(diffMs) || diffMs <= 0) return 24;
  const remainingHours = Math.ceil(diffMs / (60 * 60 * 1000));
  const finiteOptions = MUTE_DURATION_OPTIONS.filter(
    (opt): opt is { label: string; shortLabel: string; hours: number } =>
      opt.hours !== null,
  );
  for (const opt of finiteOptions) {
    if (remainingHours <= opt.hours) {
      return opt.hours;
    }
  }
  return finiteOptions[finiteOptions.length - 1]?.hours ?? 24 * 30;
}

const SAFETY_TAB_TRIGGER_BASE_CLASS = cn(
  'inline-flex h-8 shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-lg px-2.5 text-xs font-semibold transition',
  'data-[state=active]:bg-surface data-[state=active]:text-ink-primary data-[state=active]:shadow-sm',
  'data-[state=inactive]:text-ink-secondary hover:text-ink-primary',
);

interface SafetyUserListItem {
  id: string;
  nickname: string;
  avatarSeed: string;
  avatarUrl: string;
  isOfficial?: boolean;
  officialBadge?: string;
}

interface SafetyUserListSectionProps<TUser extends SafetyUserListItem> {
  users: TUser[];
  emptyMessage: string;
  actionLabel: string;
  busyId: string | null;
  renderSubtitle: (user: TUser) => React.ReactNode;
  onSelectUser: (userId: string) => void;
  onAction: (user: TUser) => void;
}

function SafetyUserListSection<TUser extends SafetyUserListItem>({
  users,
  emptyMessage,
  actionLabel,
  busyId,
  renderSubtitle,
  onSelectUser,
  onAction,
}: SafetyUserListSectionProps<TUser>) {
  if (users.length === 0) {
    return (
      <p className="rounded-xl border border-dashed border-line-strong py-10 text-center text-xs text-ink-muted">
        {emptyMessage}
      </p>
    );
  }

  return (
    <ul className="space-y-2">
      {users.map((u) => (
        <li
          key={u.id}
          className="flex items-center justify-between gap-3 rounded-xl border border-line-subtle bg-surface-subtle px-3.5 py-2.5"
        >
          <button
            type="button"
            onClick={() => onSelectUser(u.id)}
            className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
          >
            <AvatarBadge
              nickname={u.nickname}
              seed={u.avatarSeed}
              avatarUrl={u.avatarUrl}
              size="sm"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <p className="truncate text-xs font-bold text-ink-primary">
                  {u.nickname}
                </p>
                {u.isOfficial && <OfficialBadge label={u.officialBadge} />}
              </div>
              <p className="text-[11px] text-ink-muted">{renderSubtitle(u)}</p>
            </div>
          </button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={busyId === u.id}
            onClick={() => onAction(u)}
            className="h-7 shrink-0 px-2.5 text-xs"
          >
            {busyId === u.id ? (
              <Loader2 className="h-3 w-3 animate-spin" />
            ) : (
              actionLabel
            )}
          </Button>
        </li>
      ))}
    </ul>
  );
}

function SafetyListErrorState({
  tabName,
  message,
  retrying,
  onRetry,
}: {
  tabName: string;
  message: string;
  retrying: boolean;
  onRetry: () => void;
}) {
  return (
    <div
      role="alert"
      data-testid={`safety-list-error-${tabName}`}
      className="flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-danger-border/60 bg-danger-bg/30 px-4 py-10 text-center"
    >
      <p className="text-xs font-medium text-danger-fg">{message}</p>
      <Button
        type="button"
        size="sm"
        variant="outline"
        disabled={retrying}
        onClick={onRetry}
        data-testid={`safety-list-retry-btn-${tabName}`}
        className="h-7 gap-1.5 px-3 text-xs"
      >
        {retrying ? (
          <Loader2 className="h-3 w-3 animate-spin" />
        ) : (
          <RotateCcw className="h-3 w-3" />
        )}
        重新加载
      </Button>
    </div>
  );
}

export type { SafetyListsTab };

const MY_REPORTS_PAGE_SIZE = 20;

const MY_REPORT_TARGET_LABELS: Record<ReportTargetType, string> = {
  post: '动态',
  comment: '评论',
  user: '用户',
  message: '私信',
  moderation_list: '治理名单',
};

type MyReportFilterStatus = 'all' | ReportStatus;

const MY_REPORT_FILTER_OPTIONS: Array<{
  value: MyReportFilterStatus;
  label: string;
}> = [
  { value: 'all', label: '全部' },
  { value: 'pending', label: '待处理' },
  { value: 'resolved', label: '已处理' },
  { value: 'dismissed', label: '已驳回' },
];

const MY_REPORT_STATUS_BADGE_CLASS: Record<ReportStatus, string> = {
  pending: 'border border-warning-border/40 bg-warning-bg/75 text-warning-fg',
  resolved: 'border border-success-border/40 bg-success-bg/75 text-success-fg',
  dismissed: 'border border-line-subtle bg-surface-muted text-ink-secondary',
};

const EMPTY_MY_REPORT_COUNTS: MyReportCounts = {
  all: 0,
  pending: 0,
  resolved: 0,
  dismissed: 0,
};

function MyReportsTabSection({
  active,
  onTotalUpdated,
}: {
  active: boolean;
  onTotalUpdated?: (total: number) => void;
}) {
  const [statusFilter, setStatusFilter] =
    React.useState<MyReportFilterStatus>('all');
  const [reports, setReports] = React.useState<MyReportItem[]>([]);
  const [counts, setCounts] = React.useState<MyReportCounts>(
    EMPTY_MY_REPORT_COUNTS,
  );
  const [hasMore, setHasMore] = React.useState(false);
  const [loading, setLoading] = React.useState(false);
  const [loadingMore, setLoadingMore] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const requestSeqRef = React.useRef(0);

  const loadReports = React.useCallback(
    async (
      nextStatus: MyReportFilterStatus,
      options?: { append?: boolean; offset?: number },
    ) => {
      const seq = ++requestSeqRef.current;
      const append = options?.append === true;
      const offset = options?.offset ?? 0;
      if (append) {
        setLoadingMore(true);
      } else {
        setLoading(true);
      }
      setError(null);
      try {
        const res = await listMyReports({
          status: nextStatus,
          limit: MY_REPORTS_PAGE_SIZE,
          offset,
        });
        if (seq !== requestSeqRef.current) return;
        setReports((prev) =>
          append ? [...prev, ...res.reports] : res.reports,
        );
        setCounts(res.counts);
        setHasMore(res.hasMore);
        onTotalUpdated?.(res.counts.all);
      } catch (err) {
        if (seq !== requestSeqRef.current) return;
        setError(
          err instanceof ApiError
            ? err.message
            : '加载举报记录失败，请稍后重试',
        );
      } finally {
        if (seq === requestSeqRef.current) {
          setLoading(false);
          setLoadingMore(false);
        }
      }
    },
    [onTotalUpdated],
  );

  React.useEffect(() => {
    if (!active) return;
    void loadReports(statusFilter, { append: false, offset: 0 });
  }, [active, statusFilter, loadReports]);

  return (
    <div className="space-y-3" data-testid="safety-reports-panel">
      <div className="flex flex-wrap items-center gap-1.5">
        {MY_REPORT_FILTER_OPTIONS.map((opt) => {
          const selected = statusFilter === opt.value;
          const count = counts[opt.value];
          return (
            <button
              key={opt.value}
              type="button"
              aria-pressed={selected}
              data-testid={`safety-reports-filter-${opt.value}`}
              onClick={() => setStatusFilter(opt.value)}
              className={cn(
                'inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-medium transition',
                selected
                  ? 'border-accent bg-accent-soft text-accent-text'
                  : 'border-line-subtle bg-surface text-ink-secondary hover:bg-surface-muted',
              )}
            >
              <span>{opt.label}</span>
              <span className="text-[11px] opacity-80">({count})</span>
            </button>
          );
        })}
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-10">
          <Loader2 className="h-5 w-5 animate-spin text-accent" />
        </div>
      ) : error && reports.length === 0 ? (
        <div
          data-testid="safety-reports-error-state"
          className="rounded-xl border border-danger-border bg-danger-bg/40 p-5 text-center"
        >
          <p className="text-xs text-danger-fg">{error}</p>
          <Button
            type="button"
            size="sm"
            variant="outline"
            data-testid="safety-reports-retry-btn"
            onClick={() =>
              void loadReports(statusFilter, { append: false, offset: 0 })
            }
            className="mt-3 h-7 gap-1 px-3 text-xs"
          >
            <RotateCcw className="h-3 w-3" />
            重新加载
          </Button>
        </div>
      ) : reports.length === 0 ? (
        <div
          data-testid="safety-reports-empty-state"
          className="rounded-xl border border-dashed border-line-strong bg-surface-subtle/60 px-4 py-8 text-center"
        >
          <Flag className="mx-auto mb-2 h-6 w-6 text-ink-muted" />
          <p className="text-sm font-medium text-ink-primary">
            {statusFilter === 'all' ? '暂无举报记录' : '当前筛选下暂无举报记录'}
          </p>
          <p className="mt-1 text-xs text-ink-muted">
            你在社区中提交的动态、评论、用户、私信或治理名单举报，处理进度与结案说明都会在这里展示。
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {error && (
            <Banner
              variant="danger"
              action={
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    void loadReports(statusFilter, {
                      append: true,
                      offset: reports.length,
                    })
                  }
                  className="h-7 gap-1 px-2.5 text-xs"
                >
                  <RotateCcw className="h-3 w-3" />
                  重试
                </Button>
              }
            >
              {error}
            </Banner>
          )}
          {reports.map((report) => {
            const targetLabel =
              MY_REPORT_TARGET_LABELS[report.targetType] ?? '内容';
            return (
              <div
                key={report.id}
                data-testid={`safety-report-item-${report.id}`}
                className="rounded-xl border border-line-subtle bg-surface p-3 space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="inline-flex items-center rounded-md bg-surface-muted px-2 py-0.5 text-[11px] font-medium text-ink-secondary">
                      {targetLabel}
                    </span>
                    <span className="text-xs font-semibold text-ink-primary">
                      {report.reasonLabel}
                    </span>
                  </div>
                  <span
                    className={cn(
                      'inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold',
                      MY_REPORT_STATUS_BADGE_CLASS[report.status],
                    )}
                  >
                    {report.statusLabel}
                  </span>
                </div>

                {(report.snapshotSummary.authorNickname ||
                  report.snapshotSummary.previewText) && (
                  <div className="rounded-lg bg-surface-subtle px-2.5 py-2 text-xs text-ink-secondary space-y-0.5">
                    {report.snapshotSummary.authorNickname && (
                      <p className="font-medium text-ink-primary">
                        对象：{report.snapshotSummary.authorNickname}
                      </p>
                    )}
                    {report.snapshotSummary.previewText && (
                      <p className="line-clamp-2">
                        {report.snapshotSummary.previewText}
                      </p>
                    )}
                  </div>
                )}

                {report.details && (
                  <p className="text-xs text-ink-secondary">
                    <span className="font-medium text-ink-muted">
                      补充说明：
                    </span>
                    {report.details}
                  </p>
                )}

                {report.resolutionNote && (
                  <div className="rounded-lg border border-line-subtle bg-accent-soft/30 px-2.5 py-1.5 text-xs text-ink-primary">
                    <span className="font-semibold text-accent-text">
                      结案说明：
                    </span>
                    {report.resolutionNote}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-ink-muted">
                  <span>提交于 {formatRelativeTime(report.createdAt)}</span>
                  {report.handledAt && (
                    <span>处理于 {formatRelativeTime(report.handledAt)}</span>
                  )}
                </div>
              </div>
            );
          })}

          {hasMore && (
            <div className="flex justify-center pt-1">
              <Button
                type="button"
                size="sm"
                variant="outline"
                data-testid="safety-reports-load-more-btn"
                disabled={loadingMore}
                onClick={() =>
                  void loadReports(statusFilter, {
                    append: true,
                    offset: reports.length,
                  })
                }
                className="h-8 gap-1.5 px-4 text-xs"
              >
                {loadingMore && (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                )}
                加载更多
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

interface SafetyListsSharedProps {
  user?: UserProfile | null;
  initialTab?: SafetyListsTab;
  onOpenUser?: (userId: string) => void;
  onOpenPost?: (postId: string) => void;
  onOpenModerationList?: (listId: string) => void;
  onOpenDataExport?: () => void;
  onPrivacyUpdated?: (isPrivate: boolean, pendingCount: number) => void;
  onHideCollectionsUpdated?: (hideCollections: boolean) => void;
  onNoindexUpdated?: (noindex: boolean) => void;
  onHideFromLoggedOutUpdated?: (hideFromLoggedOut: boolean) => void;
  onPostSubscriptionPolicyUpdated?: (policy: PostSubscriptionPolicy) => void;
  onChanged?: (message: string, tone?: ToastVariant) => void;
}

export interface SafetyListsPanelProps extends SafetyListsSharedProps {
  active: boolean;
  onRequestClose?: () => void;
}

export interface SafetyListsDialogProps extends SafetyListsSharedProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function SafetyListsPanel({
  active,
  user = null,
  initialTab = 'blocks',
  onRequestClose,
  onOpenUser,
  onOpenPost,
  onOpenModerationList,
  onOpenDataExport,
  onPrivacyUpdated,
  onHideCollectionsUpdated,
  onNoindexUpdated,
  onHideFromLoggedOutUpdated,
  onPostSubscriptionPolicyUpdated,
  onChanged,
}: SafetyListsPanelProps) {
  const hasUser = Boolean(user);
  const [tab, setTab] = React.useState<SafetyListsTab>(() =>
    resolveInitialSafetyTab(initialTab, hasUser),
  );
  const activeGroup = getSafetyGroupForTab(tab);
  const visibleGroups = React.useMemo(
    () => getVisibleSafetyGroups(hasUser),
    [hasUser],
  );
  const lastTabByGroupRef = React.useRef<
    Record<SafetyListsGroupId, SafetyListsTab>
  >({
    ...DEFAULT_TAB_BY_SAFETY_GROUP,
    [getSafetyGroupForTab(resolveInitialSafetyTab(initialTab, hasUser))]:
      resolveInitialSafetyTab(initialTab, hasUser),
  });
  const [followRequestsTotal, setFollowRequestsTotal] = React.useState(0);
  const [moderationListsCount, setModerationListsCount] = React.useState<
    number | null
  >(null);
  const [reportsCount, setReportsCount] = React.useState<number | null>(null);
  const [listStates, setListStates] = React.useState<LazySafetyListStateMap>(
    () => createInitialLazySafetyListStates(),
  );
  const listStatesRef = React.useRef<LazySafetyListStateMap>(listStates);
  const sessionVersionRef = React.useRef(0);
  const requestSeqRef = React.useRef<Record<LazySafetyListKey, number>>({
    blocks: 0,
    mutes: 0,
    words: 0,
    threads: 0,
    hidden_posts: 0,
  });
  const prevActiveRef = React.useRef(false);
  const prevInitialTabRef = React.useRef(initialTab);
  const pendingInitialTabRef = React.useRef<SafetyListsTab | null>(null);
  const [exportingCsv, setExportingCsv] = React.useState(false);
  const [importTarget, setImportTarget] = React.useState<{
    category: ExportCsvCategory;
    title: string;
  } | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [blocks, setBlocks] = React.useState<BlockedUserItem[]>([]);
  const [mutes, setMutes] = React.useState<MutedUserItem[]>([]);
  const [mutedWords, setMutedWords] = React.useState<MutedWordItem[]>([]);
  const [mutedThreads, setMutedThreads] = React.useState<MutedThreadItem[]>([]);
  const [mutedThreadsTotal, setMutedThreadsTotal] = React.useState(0);
  const [mutedThreadsHasMore, setMutedThreadsHasMore] = React.useState(false);
  const [loadingMoreThreads, setLoadingMoreThreads] = React.useState(false);
  const [hiddenPosts, setHiddenPosts] = React.useState<HiddenPostItem[]>([]);
  const [hiddenPostsTotal, setHiddenPostsTotal] = React.useState(0);
  const [hiddenPostsHasMore, setHiddenPostsHasMore] = React.useState(false);
  const [loadingMoreHiddenPosts, setLoadingMoreHiddenPosts] =
    React.useState(false);
  const [maxMutedWords, setMaxMutedWords] = React.useState(
    DEFAULT_MAX_MUTED_WORDS,
  );
  const [busyId, setBusyId] = React.useState<string | null>(null);
  const [pendingRemoval, setPendingRemoval] =
    React.useState<PendingSafetyRemoval | null>(null);
  const [confirmLoading, setConfirmLoading] = React.useState(false);
  const [confirmError, setConfirmError] = React.useState<string | null>(null);

  const [wordInput, setWordInput] = React.useState('');
  const [wordTarget, setWordTarget] = React.useState<MutedWordTarget>('both');
  const [wordActorScope, setWordActorScope] =
    React.useState<MutedWordActorScope>('all');
  const [wordAction, setWordAction] = React.useState<MutedWordAction>('hide');
  const [wordContexts, setWordContexts] = React.useState<MutedWordContext[]>(
    DEFAULT_FORM_CONTEXTS,
  );
  const [wordWholeWord, setWordWholeWord] = React.useState(false);
  const [wordWholeWordTouched, setWordWholeWordTouched] = React.useState(false);
  const [wordDurationHours, setWordDurationHours] = React.useState<
    number | null
  >(null);
  const [editingRuleId, setEditingRuleId] = React.useState<string | null>(null);
  const [wordSubmitting, setWordSubmitting] = React.useState(false);
  const [wordFormError, setWordFormError] = React.useState<string | null>(null);
  const wordInputRef = React.useRef<HTMLInputElement>(null);

  const resetWordForm = React.useCallback(() => {
    setWordInput('');
    setWordTarget('both');
    setWordActorScope('all');
    setWordAction('hide');
    setWordContexts(DEFAULT_FORM_CONTEXTS);
    setWordWholeWord(false);
    setWordWholeWordTouched(false);
    setWordDurationHours(null);
    setEditingRuleId(null);
    setWordFormError(null);
  }, []);

  const handleToggleWordContext = React.useCallback(
    (ctx: MutedWordContext, checked: boolean) => {
      setWordContexts((prev) => {
        const next = new Set(prev);
        if (checked) {
          next.add(ctx);
        } else {
          next.delete(ctx);
        }
        return CONTEXT_OPTIONS.map((opt) => opt.value).filter((item) =>
          next.has(item),
        );
      });
      if (wordFormError) setWordFormError(null);
    },
    [wordFormError],
  );

  const {
    normalizedWordInput,
    editingRule,
    conflictingRule,
    matchedExistingRule,
    isUpdatingExistingWord,
  } = React.useMemo(
    () =>
      resolveMutedWordEditState({
        mutedWords,
        editingRuleId,
        wordInput,
      }),
    [mutedWords, editingRuleId, wordInput],
  );

  const updateListState = React.useCallback(
    (
      key: LazySafetyListKey,
      updater: (
        prev: LazySafetyListStateMap[LazySafetyListKey],
      ) => LazySafetyListStateMap[LazySafetyListKey],
    ) => {
      setListStates((prev) => {
        const next = setLazySafetyListState(prev, key, updater(prev[key]));
        listStatesRef.current = next;
        return next;
      });
    },
    [],
  );

  const loadSingleList = React.useCallback(
    async (key: LazySafetyListKey) => {
      const seq = requestSeqRef.current[key] + 1;
      requestSeqRef.current[key] = seq;
      const sessionVersion = sessionVersionRef.current;

      updateListState(key, (prev) => ({
        ...prev,
        loading: true,
        error: null,
      }));

      try {
        switch (key) {
          case 'blocks': {
            const blocksRes = await listBlockedUsers();
            if (
              sessionVersionRef.current !== sessionVersion ||
              requestSeqRef.current[key] !== seq
            ) {
              return;
            }
            setBlocks(blocksRes.users);
            break;
          }
          case 'mutes': {
            const mutesRes = await listMutedUsers();
            if (
              sessionVersionRef.current !== sessionVersion ||
              requestSeqRef.current[key] !== seq
            ) {
              return;
            }
            setMutes(mutesRes.users);
            break;
          }
          case 'words': {
            const wordsRes = await listMutedWords();
            if (
              sessionVersionRef.current !== sessionVersion ||
              requestSeqRef.current[key] !== seq
            ) {
              return;
            }
            setMutedWords(wordsRes.rules);
            if (
              typeof wordsRes.maxRules === 'number' &&
              wordsRes.maxRules > 0
            ) {
              setMaxMutedWords(wordsRes.maxRules);
            }
            break;
          }
          case 'threads': {
            const threadsRes = await listMutedThreads({
              limit: 20,
              offset: 0,
            });
            if (
              sessionVersionRef.current !== sessionVersion ||
              requestSeqRef.current[key] !== seq
            ) {
              return;
            }
            setMutedThreads(threadsRes.threads);
            setMutedThreadsTotal(threadsRes.total);
            setMutedThreadsHasMore(threadsRes.hasMore);
            break;
          }
          case 'hidden_posts': {
            const hiddenPostsRes = await listHiddenPosts({
              limit: 20,
              offset: 0,
            });
            if (
              sessionVersionRef.current !== sessionVersion ||
              requestSeqRef.current[key] !== seq
            ) {
              return;
            }
            setHiddenPosts(hiddenPostsRes.posts);
            setHiddenPostsTotal(hiddenPostsRes.total);
            setHiddenPostsHasMore(hiddenPostsRes.hasMore);
            break;
          }
        }

        updateListState(key, () => ({
          loading: false,
          loaded: true,
          error: null,
        }));
      } catch (err) {
        if (
          sessionVersionRef.current !== sessionVersion ||
          requestSeqRef.current[key] !== seq
        ) {
          return;
        }
        const message =
          err instanceof ApiError
            ? err.message
            : SAFETY_LIST_FALLBACK_ERRORS[key];
        updateListState(key, () => ({
          loading: false,
          loaded: false,
          error: message,
        }));
      }
    },
    [updateListState],
  );

  const handleSelectTab = React.useCallback((nextTab: SafetyListsTab) => {
    lastTabByGroupRef.current[getSafetyGroupForTab(nextTab)] = nextTab;
    setTab(nextTab);
  }, []);

  const handleSelectGroup = React.useCallback(
    (groupId: SafetyListsGroupId) => {
      const targetTab =
        lastTabByGroupRef.current[groupId] ??
        getDefaultTabForSafetyGroup(groupId);
      handleSelectTab(targetTab);
    },
    [handleSelectTab],
  );

  React.useEffect(() => {
    const wasActive = prevActiveRef.current;
    const prevInitialTab = prevInitialTabRef.current;
    prevActiveRef.current = active;
    prevInitialTabRef.current = initialTab;

    if (!active) {
      sessionVersionRef.current += 1;
      pendingInitialTabRef.current = null;
      const resetStates = createInitialLazySafetyListStates();
      listStatesRef.current = resetStates;
      setListStates(resetStates);
      resetWordForm();
      setPendingRemoval(null);
      setConfirmError(null);
      setError(null);
      return;
    }

    if (!wasActive || prevInitialTab !== initialTab) {
      const resolvedTab = resolveInitialSafetyTab(initialTab, hasUser);
      lastTabByGroupRef.current = {
        ...DEFAULT_TAB_BY_SAFETY_GROUP,
        [getSafetyGroupForTab(resolvedTab)]: resolvedTab,
      };
      resetWordForm();
      setPendingRemoval(null);
      setConfirmError(null);
      setError(null);
      if (tab !== resolvedTab) {
        pendingInitialTabRef.current = resolvedTab;
        setTab(resolvedTab);
      }
    }
  }, [active, initialTab, hasUser, resetWordForm, tab]);

  React.useEffect(() => {
    if (!active) return;
    if (pendingInitialTabRef.current !== null) {
      if (tab !== pendingInitialTabRef.current) {
        return;
      }
      pendingInitialTabRef.current = null;
    }
    if (shouldFetchLazySafetyList(active, tab, listStatesRef.current)) {
      void loadSingleList(tab);
    }
  }, [active, tab, loadSingleList]);

  const handleRemoveSafetyUser = async <
    TUser extends { id: string; nickname: string },
  >({
    targetUser,
    removeRequest,
    removeFromList,
    syncAction,
    successMessage,
    fallbackErrorMessage,
  }: {
    targetUser: TUser;
    removeRequest: (userId: string) => Promise<unknown>;
    removeFromList: (userId: string) => void;
    syncAction: 'unblock' | 'unmute';
    successMessage: string;
    fallbackErrorMessage: string;
  }): Promise<boolean> => {
    if (busyId) return false;
    setBusyId(targetUser.id);
    setError(null);
    setConfirmError(null);
    try {
      await removeRequest(targetUser.id);
      removeFromList(targetUser.id);
      emitSafetySync({
        userId: targetUser.id,
        action: syncAction,
        nickname: targetUser.nickname,
      });
      onChanged?.(successMessage);
      return true;
    } catch (err) {
      const message =
        err instanceof ApiError ? err.message : fallbackErrorMessage;
      setConfirmError(message);
      return false;
    } finally {
      setBusyId(null);
    }
  };

  const handleUnblock = (targetUser: BlockedUserItem) =>
    handleRemoveSafetyUser({
      targetUser,
      removeRequest: (userId) => unblockUser(userId),
      removeFromList: (userId) =>
        setBlocks((prev) => prev.filter((item) => item.id !== userId)),
      syncAction: 'unblock',
      successMessage: `已解除对 ${targetUser.nickname} 的拉黑`,
      fallbackErrorMessage: '解除拉黑失败',
    });

  const handleUnmute = (targetUser: MutedUserItem) =>
    handleRemoveSafetyUser({
      targetUser,
      removeRequest: (userId) => unmuteUser(userId),
      removeFromList: (userId) =>
        setMutes((prev) => prev.filter((item) => item.id !== userId)),
      syncAction: 'unmute',
      successMessage: `已取消屏蔽 ${targetUser.nickname}`,
      fallbackErrorMessage: '取消屏蔽失败',
    });

  const handleStartEditMutedWord = (rule: MutedWordItem) => {
    setEditingRuleId(rule.id);
    setWordInput(formatMutedWordDisplayTerm(rule));
    setWordTarget(rule.target);
    setWordActorScope(rule.actorScope);
    setWordAction(rule.action ?? 'hide');
    const backfilledContexts = getRuleContexts(rule);
    setWordContexts(
      backfilledContexts.length > 0
        ? backfilledContexts
        : DEFAULT_FORM_CONTEXTS,
    );
    setWordWholeWord(Boolean(rule.wholeWord));
    setWordWholeWordTouched(true);
    setWordDurationHours(inferDurationHours(rule.expiresAt));
    setWordFormError(null);
    setError(null);
    if (typeof window !== 'undefined') {
      window.requestAnimationFrame(() => {
        wordInputRef.current?.focus();
      });
    }
  };

  const handleAddMutedWord = async (e: React.FormEvent) => {
    e.preventDefault();
    if (wordSubmitting) return;
    setWordFormError(null);
    setError(null);

    const validationError = validateMutedWordSubmission({
      mutedWords,
      editingRule,
      conflictingRule,
      normalizedWord: normalizedWordInput,
      wordContexts,
      maxMutedWords,
      loadFailed: listStates.words.error !== null,
    });
    if (validationError) {
      setWordFormError(validationError);
      return;
    }

    setWordSubmitting(true);
    try {
      const muteNotifications = wordContexts.includes('notifications');
      const payload = {
        keyword: wordInput,
        target: wordTarget,
        actorScope: wordActorScope,
        action: wordAction,
        contexts: wordContexts,
        muteNotifications,
        wholeWord: wordTarget === 'tag' ? false : wordWholeWord,
        durationHours: wordDurationHours,
      };
      const res = editingRule
        ? await updateMutedWord(editingRule.id, payload)
        : await createMutedWord(payload);

      setMutedWords((prev) => [
        res.rule,
        ...prev.filter(
          (item) =>
            item.id !== editingRule?.id &&
            item.id !== res.rule.id &&
            item.keyword !== res.rule.keyword,
        ),
      ]);
      resetWordForm();
      emitSafetySync({
        userId: '',
        action: res.updated ? 'muted_word_update' : 'muted_word_add',
        ruleId: res.rule.id,
        keyword: res.rule.keyword,
        muteNotifications: res.rule.muteNotifications,
        expiresAt: res.rule.expiresAt,
      });
      const displayTerm = formatMutedWordDisplayTerm(res.rule);
      onChanged?.(
        res.updated
          ? `已更新屏蔽词「${displayTerm}」`
          : `已添加屏蔽词「${displayTerm}」`,
      );
    } catch (err) {
      setWordFormError(
        err instanceof ApiError
          ? err.message
          : editingRule
            ? '更新屏蔽词失败，请稍后重试'
            : '添加屏蔽词失败，请稍后重试',
      );
    } finally {
      setWordSubmitting(false);
    }
  };

  const handleDeleteMutedWord = async (
    rule: MutedWordItem,
  ): Promise<boolean> => {
    if (busyId) return false;
    setBusyId(rule.id);
    setError(null);
    setWordFormError(null);
    setConfirmError(null);
    try {
      await deleteMutedWord(rule.id);
      setMutedWords((prev) => prev.filter((item) => item.id !== rule.id));
      if (editingRuleId === rule.id) {
        resetWordForm();
      }
      emitSafetySync({
        userId: '',
        action: 'muted_word_delete',
        ruleId: rule.id,
        keyword: rule.keyword,
        muteNotifications: rule.muteNotifications,
        expiresAt: rule.expiresAt,
      });
      const displayTerm = formatMutedWordDisplayTerm(rule);
      onChanged?.(`已删除屏蔽词「${displayTerm}」`);
      return true;
    } catch (err) {
      setConfirmError(err instanceof ApiError ? err.message : '删除屏蔽词失败');
      return false;
    } finally {
      setBusyId(null);
    }
  };

  const handleRequestRemoval = (removal: PendingSafetyRemoval) => {
    setConfirmError(null);
    setPendingRemoval(removal);
  };

  const handleConfirmRemoval = async () => {
    if (!pendingRemoval || confirmLoading) return;
    setConfirmLoading(true);
    setConfirmError(null);
    try {
      let ok = false;
      if (pendingRemoval.type === 'unblock') {
        ok = await handleUnblock(pendingRemoval.user);
      } else if (pendingRemoval.type === 'unmute') {
        ok = await handleUnmute(pendingRemoval.user);
      } else {
        ok = await handleDeleteMutedWord(pendingRemoval.rule);
      }
      if (ok) {
        setPendingRemoval(null);
        setConfirmError(null);
      }
    } finally {
      setConfirmLoading(false);
    }
  };

  const handleUnmuteThread = async (thread: MutedThreadItem) => {
    if (busyId) return;
    setBusyId(thread.rootPostId);
    setError(null);
    try {
      const res = await unmuteThread(thread.rootPostId);
      setMutedThreads((prev) =>
        prev.filter((item) => item.rootPostId !== thread.rootPostId),
      );
      setMutedThreadsTotal((prev) => Math.max(0, prev - 1));
      emitSafetySync({
        userId: '',
        action: 'thread_unmute',
        rootPostId: res.rootPostId,
        postId: thread.rootPostId,
        unreadCount: res.unreadCount,
        unreadByType: res.unreadByType,
      });
      onChanged?.('已取消静音该对话通知');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '取消静音失败');
    } finally {
      setBusyId(null);
    }
  };

  const handleLoadMoreMutedThreads = async () => {
    if (loadingMoreThreads || !mutedThreadsHasMore) return;
    setLoadingMoreThreads(true);
    setError(null);
    try {
      const res = await listMutedThreads({
        limit: 20,
        offset: mutedThreads.length,
      });
      setMutedThreads((prev) => {
        const seen = new Set(prev.map((item) => item.rootPostId));
        const next = res.threads.filter((item) => !seen.has(item.rootPostId));
        return [...prev, ...next];
      });
      setMutedThreadsTotal(res.total);
      setMutedThreadsHasMore(res.hasMore);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : '加载更多已静音对话失败',
      );
    } finally {
      setLoadingMoreThreads(false);
    }
  };

  const handleUnhidePost = async (item: HiddenPostItem) => {
    if (busyId) return;
    setBusyId(item.postId);
    setError(null);
    try {
      await unhidePost(item.postId);
      setHiddenPosts((prev) =>
        prev.filter((entry) => entry.postId !== item.postId),
      );
      setHiddenPostsTotal((prev) => Math.max(0, prev - 1));
      emitSafetySync({
        userId: '',
        action: 'post_unhide',
        postId: item.postId,
      });
      onChanged?.('已恢复显示该动态');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '恢复显示失败');
    } finally {
      setBusyId(null);
    }
  };

  const handleLoadMoreHiddenPosts = async () => {
    if (loadingMoreHiddenPosts || !hiddenPostsHasMore) return;
    setLoadingMoreHiddenPosts(true);
    setError(null);
    try {
      const res = await listHiddenPosts({
        limit: 20,
        offset: hiddenPosts.length,
      });
      setHiddenPosts((prev) => {
        const seen = new Set(prev.map((entry) => entry.postId));
        const next = res.posts.filter((entry) => !seen.has(entry.postId));
        return [...prev, ...next];
      });
      setHiddenPostsTotal(res.total);
      setHiddenPostsHasMore(res.hasMore);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : '加载更多已隐藏动态失败',
      );
    } finally {
      setLoadingMoreHiddenPosts(false);
    }
  };

  const handleExportActiveTabCsv = async () => {
    if (
      exportingCsv ||
      tab === 'threads' ||
      tab === 'hidden_posts' ||
      tab === 'privacy' ||
      tab === 'moderation_lists' ||
      tab === 'reports'
    )
      return;
    const categoryMap: Record<
      'blocks' | 'mutes' | 'words',
      { category: ExportCsvCategory; label: string }
    > = {
      blocks: { category: 'blocks', label: '拉黑名单' },
      mutes: { category: 'mutes', label: '屏蔽名单' },
      words: { category: 'muted_words', label: '屏蔽词规则' },
    };
    const { category, label } = categoryMap[tab];
    setExportingCsv(true);
    setError(null);
    try {
      const result = await downloadCategoryCsv(category);
      const countMsg =
        result.recordCount > 0
          ? `（共 ${result.recordCount} 条）`
          : '（已导出表头）';
      onChanged?.(`已导出「${label}」CSV${countMsg}`);
    } catch (err) {
      if (err instanceof ExportRateLimitError) {
        const waitText = err.retryAfterSeconds
          ? `，请 ${formatExportCooldown(err.retryAfterSeconds)} 后再试`
          : '';
        setError(`${err.message}${waitText}`);
      } else {
        setError(
          err instanceof ApiError ? err.message : `导出「${label}」CSV 失败`,
        );
      }
    } finally {
      setExportingCsv(false);
    }
  };

  const activeLazyListLoading = isLazySafetyListTab(tab)
    ? listStates[tab].loading
    : false;

  return (
    <div className="space-y-4">
      {tab !== 'threads' &&
        tab !== 'hidden_posts' &&
        tab !== 'privacy' &&
        tab !== 'moderation_lists' &&
        tab !== 'reports' && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line-subtle bg-surface-subtle px-3 py-2">
            <span className="text-[11px] text-ink-secondary">
              支持 UTF-8 CSV 批量导入与导出，方便备份或跨账号迁移
            </span>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                data-testid="safety-import-csv-btn"
                disabled={exportingCsv || activeLazyListLoading}
                onClick={() => {
                  const categoryMap: Record<
                    'blocks' | 'mutes' | 'words',
                    { category: ExportCsvCategory; title: string }
                  > = {
                    blocks: { category: 'blocks', title: '拉黑名单' },
                    mutes: { category: 'mutes', title: '屏蔽名单' },
                    words: { category: 'muted_words', title: '屏蔽词规则' },
                  };
                  setImportTarget(categoryMap[tab]);
                }}
                className="h-7 px-2.5 text-xs"
              >
                <Upload className="h-3 w-3" />
                导入当前 CSV
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                data-testid="safety-export-csv-btn"
                disabled={exportingCsv || activeLazyListLoading}
                onClick={() => void handleExportActiveTabCsv()}
                className="h-7 px-2.5 text-xs"
              >
                {exportingCsv ? (
                  <>
                    <Loader2 className="h-3 w-3 animate-spin" />
                    导出中
                  </>
                ) : (
                  <>
                    <Download className="h-3 w-3" />
                    导出当前 CSV
                  </>
                )}
              </Button>
              {onOpenDataExport && (
                <button
                  type="button"
                  data-testid="safety-open-export-center-btn"
                  onClick={() => {
                    onRequestClose?.();
                    onOpenDataExport();
                  }}
                  className="text-xs font-semibold text-accent-text transition hover:underline"
                >
                  导出中心
                </button>
              )}
            </div>
          </div>
        )}

      <Tabs.Root
        value={tab}
        onValueChange={(v) => handleSelectTab(v as SafetyListsTab)}
        className="space-y-3"
      >
        <div className="space-y-1.5">
          <div
            role="tablist"
            aria-label="安全中心功能分组"
            data-testid="safety-group-nav"
            className={cn(
              'grid gap-1 rounded-xl border border-line-subtle bg-surface-subtle p-1',
              visibleGroups.length === 3 ? 'grid-cols-3' : 'grid-cols-2',
            )}
          >
            {visibleGroups.map((group) => {
              const isGroupActive = activeGroup === group.id;
              return (
                <button
                  key={group.id}
                  type="button"
                  role="tab"
                  aria-selected={isGroupActive}
                  data-testid={group.testId}
                  onClick={() => handleSelectGroup(group.id)}
                  className={cn(
                    'inline-flex h-9 items-center justify-center gap-1 whitespace-nowrap rounded-lg px-2 text-xs font-semibold transition',
                    isGroupActive
                      ? 'bg-surface text-ink-primary shadow-sm'
                      : 'text-ink-secondary hover:text-ink-primary',
                  )}
                >
                  {group.id === 'account_privacy' && (
                    <Lock className="h-3.5 w-3.5 shrink-0" />
                  )}
                  {group.id === 'filtering' && (
                    <Shield className="h-3.5 w-3.5 shrink-0" />
                  )}
                  {group.id === 'governance' && (
                    <Flag className="h-3.5 w-3.5 shrink-0" />
                  )}
                  <span>{group.label}</span>
                  {group.id === 'account_privacy' &&
                    followRequestsTotal > 0 && (
                      <span className="inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-accent px-1 text-[10px] font-bold text-accent-foreground">
                        {followRequestsTotal > 99 ? '99+' : followRequestsTotal}
                      </span>
                    )}
                </button>
              );
            })}
          </div>

          <Tabs.List
            data-testid="safety-subtabs-list"
            className={cn(
              'rounded-xl border border-line-subtle bg-surface-subtle p-1',
              activeGroup === 'governance'
                ? 'grid grid-cols-2 gap-1'
                : 'flex flex-nowrap items-center gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden',
            )}
          >
            {activeGroup === 'account_privacy' && user && (
              <Tabs.Trigger
                value="privacy"
                data-testid="safety-tab-privacy"
                className={SAFETY_TAB_TRIGGER_BASE_CLASS}
              >
                <Lock className="h-3.5 w-3.5 shrink-0" />
                <span>私密与审批</span>
                {followRequestsTotal > 0 && (
                  <span className="inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-accent px-1 text-[10px] font-bold text-accent-foreground">
                    {followRequestsTotal > 99 ? '99+' : followRequestsTotal}
                  </span>
                )}
              </Tabs.Trigger>
            )}
            {activeGroup === 'filtering' && (
              <>
                <Tabs.Trigger
                  value="blocks"
                  data-testid="safety-tab-blocks"
                  className={SAFETY_TAB_TRIGGER_BASE_CLASS}
                >
                  <Ban className="h-3.5 w-3.5 shrink-0" />
                  拉黑{listStates.blocks.loaded ? ` (${blocks.length})` : ''}
                </Tabs.Trigger>
                <Tabs.Trigger
                  value="mutes"
                  data-testid="safety-tab-mutes"
                  className={SAFETY_TAB_TRIGGER_BASE_CLASS}
                >
                  <VolumeX className="h-3.5 w-3.5 shrink-0" />
                  屏蔽名单{listStates.mutes.loaded ? ` (${mutes.length})` : ''}
                </Tabs.Trigger>
                <Tabs.Trigger
                  value="words"
                  data-testid="safety-tab-words"
                  className={SAFETY_TAB_TRIGGER_BASE_CLASS}
                >
                  <Hash className="h-3.5 w-3.5 shrink-0" />
                  屏蔽词
                  {listStates.words.loaded ? ` (${mutedWords.length})` : ''}
                </Tabs.Trigger>
                <Tabs.Trigger
                  value="threads"
                  data-testid="safety-tab-threads"
                  className={SAFETY_TAB_TRIGGER_BASE_CLASS}
                >
                  <BellOff className="h-3.5 w-3.5 shrink-0" />
                  已静音对话
                  {listStates.threads.loaded ? ` (${mutedThreadsTotal})` : ''}
                </Tabs.Trigger>
                <Tabs.Trigger
                  value="hidden_posts"
                  data-testid="safety-tab-hidden-posts"
                  className={SAFETY_TAB_TRIGGER_BASE_CLASS}
                >
                  <EyeOff className="h-3.5 w-3.5 shrink-0" />
                  已隐藏动态
                  {listStates.hidden_posts.loaded
                    ? ` (${hiddenPostsTotal})`
                    : ''}
                </Tabs.Trigger>
              </>
            )}
            {activeGroup === 'governance' && (
              <>
                <Tabs.Trigger
                  value="moderation_lists"
                  data-testid="safety-tab-moderation-lists"
                  className={SAFETY_TAB_TRIGGER_BASE_CLASS}
                >
                  <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
                  治理名单
                  {moderationListsCount !== null
                    ? ` (${moderationListsCount})`
                    : ''}
                </Tabs.Trigger>
                <Tabs.Trigger
                  value="reports"
                  data-testid="safety-tab-reports"
                  className={SAFETY_TAB_TRIGGER_BASE_CLASS}
                >
                  <Flag className="h-3.5 w-3.5 shrink-0" />
                  举报记录
                  {reportsCount !== null ? ` (${reportsCount})` : ''}
                </Tabs.Trigger>
              </>
            )}
          </Tabs.List>
        </div>

        {error && (
          <Banner
            variant="danger"
            data-testid="safety-lists-error-banner"
            onDismiss={() => setError(null)}
          >
            {error}
          </Banner>
        )}

        <Tabs.Content value="blocks">
          {listStates.blocks.loading ? (
            <div className="flex items-center justify-center py-10">
              <Loader2 className="h-5 w-5 animate-spin text-accent" />
            </div>
          ) : listStates.blocks.error ? (
            <SafetyListErrorState
              tabName="blocks"
              message={listStates.blocks.error}
              retrying={listStates.blocks.loading}
              onRetry={() => void loadSingleList('blocks')}
            />
          ) : (
            <SafetyUserListSection
              users={blocks}
              emptyMessage="当前没有拉黑任何用户"
              actionLabel="解除拉黑"
              busyId={busyId}
              renderSubtitle={(u) =>
                `拉黑于 ${formatRelativeTime(u.blockedAt)}`
              }
              onSelectUser={(userId) => {
                onRequestClose?.();
                onOpenUser?.(userId);
              }}
              onAction={(u) =>
                handleRequestRemoval({ type: 'unblock', user: u })
              }
            />
          )}
        </Tabs.Content>

        <Tabs.Content value="mutes">
          {listStates.mutes.loading ? (
            <div className="flex items-center justify-center py-10">
              <Loader2 className="h-5 w-5 animate-spin text-accent" />
            </div>
          ) : listStates.mutes.error ? (
            <SafetyListErrorState
              tabName="mutes"
              message={listStates.mutes.error}
              retrying={listStates.mutes.loading}
              onRetry={() => void loadSingleList('mutes')}
            />
          ) : (
            <SafetyUserListSection
              users={mutes}
              emptyMessage="当前没有屏蔽任何用户"
              actionLabel="解除屏蔽"
              busyId={busyId}
              renderSubtitle={(u) => (
                <>
                  {u.muteNotifications ? '已静音通知' : '保留通知'}
                  {u.expiresAt
                    ? ` · 到期 ${new Date(u.expiresAt).toLocaleDateString('zh-CN')}`
                    : ' · 永久'}
                </>
              )}
              onSelectUser={(userId) => {
                onRequestClose?.();
                onOpenUser?.(userId);
              }}
              onAction={(u) =>
                handleRequestRemoval({ type: 'unmute', user: u })
              }
            />
          )}
        </Tabs.Content>

        <Tabs.Content value="words" className="space-y-3">
          {listStates.words.loading ? (
            <div className="flex items-center justify-center py-10">
              <Loader2 className="h-5 w-5 animate-spin text-accent" />
            </div>
          ) : listStates.words.error ? (
            <SafetyListErrorState
              tabName="words"
              message={listStates.words.error}
              retrying={listStates.words.loading}
              onRetry={() => void loadSingleList('words')}
            />
          ) : (
            <>
              <form
                onSubmit={handleAddMutedWord}
                data-testid="muted-word-form"
                className="space-y-2.5 rounded-xl border border-line-subtle bg-surface-subtle p-3"
              >
                <div className="flex gap-2">
                  <input
                    ref={wordInputRef}
                    type="text"
                    value={wordInput}
                    onChange={(e) => {
                      const nextValue = e.target.value;
                      setWordInput(nextValue);
                      if (!editingRuleId && !wordWholeWordTouched) {
                        setWordWholeWord(
                          getDefaultMutedWordWholeWord(nextValue),
                        );
                      }
                      if (wordFormError) setWordFormError(null);
                    }}
                    placeholder="输入关键词或 #话题（如：剧透、#热搜）"
                    data-testid="muted-word-input"
                    aria-label="屏蔽词或话题"
                    className="h-8 min-w-0 flex-1 rounded-lg border border-line-strong bg-surface px-2.5 text-xs text-ink-primary placeholder:text-ink-muted focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
                  />
                  <Button
                    type="submit"
                    size="sm"
                    disabled={wordSubmitting}
                    data-testid="muted-word-submit-btn"
                    className="h-8 shrink-0 gap-1 px-3 text-xs"
                  >
                    {wordSubmitting ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : isUpdatingExistingWord ? (
                      <Check className="h-3.5 w-3.5" />
                    ) : (
                      <Plus className="h-3.5 w-3.5" />
                    )}
                    {isUpdatingExistingWord ? '更新规则' : '添加'}
                  </Button>
                  {editingRuleId && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={wordSubmitting}
                      onClick={resetWordForm}
                      data-testid="muted-word-cancel-edit-btn"
                      className="h-8 shrink-0 gap-1 px-2.5 text-xs"
                    >
                      <X className="h-3.5 w-3.5" />
                      取消
                    </Button>
                  )}
                </div>

                {(editingRule || matchedExistingRule) && (
                  <div
                    role="status"
                    data-testid="muted-word-overwrite-hint"
                    className="rounded-lg border border-warning-border bg-warning-bg px-2.5 py-1.5 text-[11px] text-warning-fg"
                  >
                    {editingRule
                      ? conflictingRule
                        ? `已存在相同关键词的屏蔽词「${formatMutedWordDisplayTerm(conflictingRule)}」，请更换关键词或先删除原有规则。`
                        : `正在编辑规则「${formatMutedWordDisplayTerm(editingRule)}」，提交后将更新当前配置。`
                      : matchedExistingRule
                        ? `已存在屏蔽词「${formatMutedWordDisplayTerm(matchedExistingRule)}」，提交将覆盖更新原有规则配置。`
                        : null}
                  </div>
                )}

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
                  <select
                    value={wordAction}
                    onChange={(e) =>
                      setWordAction(e.target.value as MutedWordAction)
                    }
                    data-testid="muted-word-action-select"
                    aria-label="处理方式"
                    className="h-8 w-full rounded-lg border border-line-strong bg-surface px-2 text-xs text-ink-primary focus:border-accent focus:outline-none"
                  >
                    <option value="hide">彻底隐藏</option>
                    <option value="warn">折叠并提示</option>
                  </select>

                  <select
                    value={wordTarget}
                    onChange={(e) =>
                      setWordTarget(e.target.value as MutedWordTarget)
                    }
                    data-testid="muted-word-target-select"
                    aria-label="匹配目标"
                    className="h-8 w-full rounded-lg border border-line-strong bg-surface px-2 text-xs text-ink-primary focus:border-accent focus:outline-none"
                  >
                    <option value="both">正文与话题</option>
                    <option value="content">仅正文</option>
                    <option value="tag">仅话题标签</option>
                  </select>

                  <select
                    value={wordActorScope}
                    onChange={(e) =>
                      setWordActorScope(e.target.value as MutedWordActorScope)
                    }
                    data-testid="muted-word-scope-select"
                    aria-label="用户范围"
                    className="h-8 w-full rounded-lg border border-line-strong bg-surface px-2 text-xs text-ink-primary focus:border-accent focus:outline-none"
                  >
                    <option value="all">全部用户</option>
                    <option value="exclude_following">排除已关注用户</option>
                  </select>

                  <select
                    value={
                      wordDurationHours === null
                        ? 'permanent'
                        : String(wordDurationHours)
                    }
                    onChange={(e) =>
                      setWordDurationHours(
                        e.target.value === 'permanent'
                          ? null
                          : Number(e.target.value),
                      )
                    }
                    data-testid="muted-word-duration-select"
                    aria-label="有效期"
                    className="h-8 w-full rounded-lg border border-line-strong bg-surface px-2 text-xs text-ink-primary focus:border-accent focus:outline-none"
                  >
                    {MUTE_DURATION_OPTIONS.map((opt) => (
                      <option
                        key={opt.hours ?? 'permanent'}
                        value={
                          opt.hours === null ? 'permanent' : String(opt.hours)
                        }
                      >
                        {opt.shortLabel}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5 pt-0.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-medium text-ink-secondary">
                      生效场景
                    </span>
                    <span className="text-[11px] text-ink-muted">
                      已生效 {mutedWords.length} / {maxMutedWords}
                    </span>
                  </div>
                  <div
                    data-testid="muted-word-contexts-group"
                    className="flex flex-wrap items-center gap-x-3.5 gap-y-1.5"
                  >
                    {CONTEXT_OPTIONS.map((opt) => (
                      <label
                        key={opt.value}
                        className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-ink-secondary"
                      >
                        <input
                          type="checkbox"
                          checked={wordContexts.includes(opt.value)}
                          onChange={(e) =>
                            handleToggleWordContext(opt.value, e.target.checked)
                          }
                          data-testid={opt.testId}
                          className="h-3.5 w-3.5 rounded border-line-strong accent-accent"
                        />
                        {opt.label}
                      </label>
                    ))}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                  <label
                    className={cn(
                      'inline-flex items-center gap-1.5 text-xs',
                      wordTarget === 'tag'
                        ? 'cursor-not-allowed text-ink-muted'
                        : 'cursor-pointer text-ink-secondary',
                    )}
                  >
                    <input
                      type="checkbox"
                      checked={wordTarget === 'tag' ? false : wordWholeWord}
                      disabled={wordTarget === 'tag'}
                      onChange={(e) => {
                        setWordWholeWord(e.target.checked);
                        setWordWholeWordTouched(true);
                      }}
                      data-testid="muted-word-whole-word-checkbox"
                      className="h-3.5 w-3.5 rounded border-line-strong accent-accent disabled:cursor-not-allowed disabled:opacity-50"
                    />
                    仅匹配完整单词
                  </label>
                  <span
                    data-testid="muted-word-whole-word-hint"
                    className="text-[11px] text-ink-muted"
                  >
                    {getMutedWordWholeWordHint(wordInput, wordTarget)}
                  </span>
                </div>

                {wordFormError && (
                  <Banner
                    variant="danger"
                    role="alert"
                    data-testid="muted-word-form-error"
                  >
                    {wordFormError}
                  </Banner>
                )}
              </form>

              <div>
                {mutedWords.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-line-strong py-8 text-center text-xs text-ink-muted">
                    当前没有设置屏蔽词或话题规则
                  </p>
                ) : (
                  <ul className="space-y-2" data-testid="muted-words-list">
                    {mutedWords.map((rule) => (
                      <li
                        key={rule.id}
                        data-testid="muted-word-item"
                        className={cn(
                          'flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 transition-colors',
                          editingRuleId === rule.id
                            ? 'border-accent bg-accent-soft/40'
                            : 'border-line-subtle bg-surface-subtle',
                        )}
                      >
                        <div className="min-w-0 flex-1 space-y-1">
                          <p className="truncate text-xs font-bold text-ink-primary">
                            {rule.target === 'tag'
                              ? `#${rule.keyword}`
                              : rule.keyword}
                          </p>
                          <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-ink-muted">
                            <span
                              data-testid="muted-word-action-badge"
                              className={cn(
                                'rounded-md px-1.5 py-0.5 font-medium',
                                rule.action === 'warn'
                                  ? 'bg-warning-bg text-warning-fg'
                                  : 'bg-surface text-ink-secondary',
                              )}
                            >
                              {ACTION_LABELS[rule.action ?? 'hide']}
                            </span>
                            <span className="rounded-md bg-surface px-1.5 py-0.5 text-ink-secondary">
                              {TARGET_LABELS[rule.target]}
                            </span>
                            {rule.wholeWord && rule.target !== 'tag' && (
                              <span
                                data-testid="muted-word-whole-word-badge"
                                className="rounded-md bg-surface px-1.5 py-0.5 text-ink-secondary"
                              >
                                整词匹配
                              </span>
                            )}
                            <span className="rounded-md bg-surface px-1.5 py-0.5 text-ink-secondary">
                              {ACTOR_SCOPE_LABELS[rule.actorScope]}
                            </span>
                            {formatRuleFeedContextsSummary(rule) && (
                              <span
                                data-testid="muted-word-contexts-badge"
                                className="rounded-md bg-surface px-1.5 py-0.5 text-ink-secondary"
                              >
                                {formatRuleFeedContextsSummary(rule)}
                              </span>
                            )}
                            {rule.muteNotifications && (
                              <span className="rounded-md bg-warning-bg px-1.5 py-0.5 text-warning-fg">
                                静音通知
                              </span>
                            )}
                            <span>
                              · {formatRemainingExpiry(rule.expiresAt)}
                            </span>
                          </div>
                        </div>
                        <div className="flex shrink-0 items-center gap-1.5">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={busyId === rule.id || wordSubmitting}
                            onClick={() => handleStartEditMutedWord(rule)}
                            data-testid="muted-word-edit-btn"
                            className="h-7 shrink-0 gap-1 px-2.5 text-xs"
                          >
                            <Pencil className="h-3 w-3" />
                            编辑
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={busyId === rule.id}
                            onClick={() =>
                              handleRequestRemoval({
                                type: 'delete_muted_word',
                                rule,
                              })
                            }
                            data-testid="muted-word-delete-btn"
                            className="h-7 shrink-0 gap-1 px-2.5 text-xs"
                          >
                            {busyId === rule.id ? (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            ) : (
                              <>
                                <Trash2 className="h-3 w-3" />
                                删除
                              </>
                            )}
                          </Button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </>
          )}
        </Tabs.Content>

        <Tabs.Content value="threads" className="space-y-2">
          {listStates.threads.loading ? (
            <div className="flex items-center justify-center py-10">
              <Loader2 className="h-5 w-5 animate-spin text-accent" />
            </div>
          ) : listStates.threads.error ? (
            <SafetyListErrorState
              tabName="threads"
              message={listStates.threads.error}
              retrying={listStates.threads.loading}
              onRetry={() => void loadSingleList('threads')}
            />
          ) : mutedThreads.length === 0 ? (
            <p className="rounded-xl border border-dashed border-line-strong py-10 text-center text-xs text-ink-muted">
              当前没有静音任何对话
            </p>
          ) : (
            <>
              <ul className="space-y-2.5" data-testid="muted-threads-list">
                {mutedThreads.map((thread) => (
                  <li
                    key={thread.rootPostId}
                    data-testid="muted-thread-item"
                    className="space-y-2.5 rounded-xl border border-line-subtle bg-surface-subtle p-3.5"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <button
                        type="button"
                        data-testid="muted-thread-open-post-btn"
                        onClick={() => {
                          onRequestClose?.();
                          onOpenPost?.(thread.rootPostId);
                        }}
                        className="min-w-0 flex-1 text-left transition hover:text-accent-text"
                      >
                        <p className="line-clamp-2 text-xs font-medium leading-relaxed text-ink-primary">
                          {thread.contentWarning?.trim()
                            ? `内容提示：${thread.contentWarning.trim()}`
                            : thread.contentPreview || '（无正文内容）'}
                        </p>
                      </button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        data-testid="unmute-thread-btn"
                        disabled={busyId === thread.rootPostId}
                        onClick={() => void handleUnmuteThread(thread)}
                        className="h-7 shrink-0 px-2.5 text-xs"
                      >
                        {busyId === thread.rootPostId ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          '取消静音'
                        )}
                      </Button>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-ink-muted">
                      <div className="flex items-center gap-1.5">
                        <span>作者：{thread.author.nickname}</span>
                        {thread.author.isOfficial && (
                          <OfficialBadge label={thread.author.officialBadge} />
                        )}
                        <span>·</span>
                        <span>静音于 {formatRelativeTime(thread.mutedAt)}</span>
                      </div>
                      {thread.threadCount > 1 && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-line-subtle bg-surface px-2 py-0.5 text-[10px] font-medium text-ink-secondary">
                          <Layers className="h-2.5 w-2.5" />
                          串联 · 共 {thread.threadCount} 条
                        </span>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
              {mutedThreadsHasMore && (
                <div className="flex justify-center pt-1">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={loadingMoreThreads}
                    onClick={() => void handleLoadMoreMutedThreads()}
                    className="h-7 px-3 text-xs"
                  >
                    {loadingMoreThreads ? (
                      <>
                        <Loader2 className="h-3 w-3 animate-spin" />
                        加载中
                      </>
                    ) : (
                      '加载更多'
                    )}
                  </Button>
                </div>
              )}
            </>
          )}
        </Tabs.Content>

        <Tabs.Content value="hidden_posts" className="space-y-2">
          {listStates.hidden_posts.loading ? (
            <div className="flex items-center justify-center py-10">
              <Loader2 className="h-5 w-5 animate-spin text-accent" />
            </div>
          ) : listStates.hidden_posts.error ? (
            <SafetyListErrorState
              tabName="hidden_posts"
              message={listStates.hidden_posts.error}
              retrying={listStates.hidden_posts.loading}
              onRetry={() => void loadSingleList('hidden_posts')}
            />
          ) : hiddenPosts.length === 0 ? (
            <p
              data-testid="hidden-posts-empty"
              className="rounded-xl border border-dashed border-line-strong py-10 text-center text-xs text-ink-muted"
            >
              当前没有已隐藏的动态
            </p>
          ) : (
            <>
              <ul className="space-y-2.5" data-testid="hidden-posts-list">
                {hiddenPosts.map((item) => (
                  <li
                    key={item.postId}
                    data-testid="hidden-post-item"
                    className="space-y-2.5 rounded-xl border border-line-subtle bg-surface-subtle p-3.5"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <button
                        type="button"
                        data-testid="hidden-post-open-btn"
                        onClick={() => {
                          onRequestClose?.();
                          onOpenPost?.(item.postId);
                        }}
                        className="min-w-0 flex-1 text-left transition hover:text-accent-text"
                      >
                        <p className="line-clamp-2 text-xs font-medium leading-relaxed text-ink-primary">
                          {item.contentWarning?.trim()
                            ? `内容提示：${item.contentWarning.trim()}`
                            : item.contentPreview || '（无正文内容）'}
                        </p>
                      </button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        data-testid="unhide-post-btn"
                        disabled={busyId === item.postId}
                        onClick={() => void handleUnhidePost(item)}
                        className="h-7 shrink-0 px-2.5 text-xs"
                      >
                        {busyId === item.postId ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          '恢复显示'
                        )}
                      </Button>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-ink-muted">
                      <div className="flex items-center gap-1.5">
                        <span>作者：{item.author.nickname}</span>
                        {item.author.isOfficial && (
                          <OfficialBadge label={item.author.officialBadge} />
                        )}
                        <span>·</span>
                        <span>隐藏于 {formatRelativeTime(item.hiddenAt)}</span>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
              {hiddenPostsHasMore && (
                <div className="flex justify-center pt-1">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    data-testid="hidden-posts-load-more-btn"
                    disabled={loadingMoreHiddenPosts}
                    onClick={() => void handleLoadMoreHiddenPosts()}
                    className="h-7 px-3 text-xs"
                  >
                    {loadingMoreHiddenPosts ? (
                      <>
                        <Loader2 className="h-3 w-3 animate-spin" />
                        加载中
                      </>
                    ) : (
                      '加载更多'
                    )}
                  </Button>
                </div>
              )}
            </>
          )}
        </Tabs.Content>

        {user && (
          <Tabs.Content value="privacy" className="space-y-4">
            {active && tab === 'privacy' && (
              <LazySectionBoundary
                resetKeys={[active, tab, user.id]}
                title="隐私设置加载失败"
                fallback={
                  <div className="flex items-center justify-center py-10">
                    <Loader2 className="h-5 w-5 animate-spin text-accent" />
                  </div>
                }
              >
                <LazyPrivacyAccountSection
                  active={active}
                  user={user}
                  onPrivacyUpdated={onPrivacyUpdated}
                  onHideCollectionsUpdated={onHideCollectionsUpdated}
                  onNoindexUpdated={onNoindexUpdated}
                  onHideFromLoggedOutUpdated={onHideFromLoggedOutUpdated}
                  onPostSubscriptionPolicyUpdated={
                    onPostSubscriptionPolicyUpdated
                  }
                  onFollowRequestsCountChange={setFollowRequestsTotal}
                  onOpenUserProfile={(targetUserId) => {
                    onRequestClose?.();
                    onOpenUser?.(targetUserId);
                  }}
                  onNotify={(msg, tone) => onChanged?.(msg, tone)}
                />
              </LazySectionBoundary>
            )}
          </Tabs.Content>
        )}

        <Tabs.Content value="moderation_lists" className="space-y-4">
          {active && tab === 'moderation_lists' && (
            <LazySectionBoundary
              resetKeys={[active, tab]}
              title="治理名单加载失败"
              fallback={
                <div className="flex items-center justify-center py-10">
                  <Loader2 className="h-5 w-5 animate-spin text-accent" />
                </div>
              }
            >
              <ModerationListsTabPanel
                active={active && tab === 'moderation_lists'}
                onOpenUser={onOpenUser}
                onOpenModerationList={onOpenModerationList}
                onRequestClose={onRequestClose}
                onChanged={onChanged}
                onCountsUpdated={setModerationListsCount}
              />
            </LazySectionBoundary>
          )}
        </Tabs.Content>

        <Tabs.Content value="reports" className="space-y-4">
          <MyReportsTabSection
            active={active && tab === 'reports'}
            onTotalUpdated={setReportsCount}
          />
        </Tabs.Content>
      </Tabs.Root>

      {pendingRemoval !== null && (
        <ConfirmDialog
          open
          onOpenChange={(nextOpen) => {
            if (!nextOpen && !confirmLoading) {
              setPendingRemoval(null);
              setConfirmError(null);
            }
          }}
          {...getSafetyRemovalConfirmCopy(pendingRemoval)}
          variant="destructive"
          loading={confirmLoading}
          error={confirmError}
          onConfirm={handleConfirmRemoval}
          testId="safety-confirm-dialog"
        />
      )}

      {importTarget !== null && (
        <LazyDialogBoundary
          resetKeys={[importTarget.category]}
          onClose={() => setImportTarget(null)}
        >
          <LazyCsvImportDialog
            open
            category={importTarget.category}
            title={importTarget.title}
            onOpenChange={(nextOpen) => {
              if (!nextOpen) {
                setImportTarget(null);
              }
            }}
            onImported={(res) => {
              if (getEffectiveImportChanges(res.summary) > 0) {
                const refreshTarget = getCsvImportRefreshTarget(
                  res.category,
                  tab,
                  listStatesRef.current,
                );
                if (refreshTarget) {
                  void loadSingleList(refreshTarget);
                }
                emitSafetySyncForCsvImport(res, user?.id ?? '');
              }
            }}
            onToast={(msg, variant = 'success') => onChanged?.(msg, variant)}
          />
        </LazyDialogBoundary>
      )}
    </div>
  );
}

export function SafetyListsDialog({
  open,
  onOpenChange,
  ...panelProps
}: SafetyListsDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <SettingsDialogContent
        data-testid="safety-lists-dialog"
        className="sm:max-w-lg"
      >
        <div className="flex shrink-0 items-start gap-3 pr-8">
          <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-accent-soft text-accent-text">
            <Shield className="h-5 w-5" />
          </div>
          <DialogHeader className="min-w-0 flex-1 space-y-1">
            <DialogTitle>隐私与屏蔽</DialogTitle>
            <DialogDescription>
              管理私密账号与关注审批、私信隐私，以及已拉黑用户、已屏蔽用户、屏蔽词规则、静音对话、已隐藏动态、治理名单与举报记录。
            </DialogDescription>
          </DialogHeader>
        </div>

        <SettingsDialogBody className="mt-4">
          <SafetyListsPanel
            active={open}
            onRequestClose={() => onOpenChange(false)}
            {...panelProps}
          />
        </SettingsDialogBody>
      </SettingsDialogContent>
    </Dialog>
  );
}
