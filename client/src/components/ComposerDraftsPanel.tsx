import {
  AlertTriangle,
  CalendarClock,
  ChevronDown,
  Clock,
  Cloud,
  CloudOff,
  FileText,
  FolderOpen,
  Hash,
  Loader2,
  Plus,
  RefreshCw,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import type {
  DraftCloudSyncStatus,
  DraftConflictInfo,
  DraftSyncError,
} from '@/lib/draftCloudSync';
import { MAX_SAVED_DRAFTS, type SavedPostDraft } from '@/lib/draftStorage';
import { getPostVisibilityOption } from '@/lib/postVisibility';
import { getReplyPolicyOption } from '@/lib/replyPolicy';
import { cn } from '@/lib/utils';

export interface ComposerDraftStatusBarProps {
  editingScheduledId: string | null;
  hasStashedDraftContext: boolean;
  submitting: boolean;
  onDisableSchedule: () => void;
  showStatusBar: boolean;
  restoredDraft: boolean;
  isThreadMode: boolean;
  threadPostCount: number;
  showTopicInsertHint: boolean;
  normalizedInitialTag: string;
  draftSaveFailed: boolean;
  hasDraftChanges: boolean;
  scheduleSuccessNotice: string | null;
  draftActionNotice: string | null;
  isMultiDraftMode: boolean;
  effectiveCloudSyncStatus: DraftCloudSyncStatus;
  cloudSyncError: DraftSyncError | null;
  savedDraftsCount: number;
  backgroundConflictCount: number;
  draftsPanelOpen: boolean;
  userId: string | null;
  scheduledCounts: { pending: number; failed: number };
  scheduledTotalCount: number;
  onRetryLocalSave: () => void;
  onRetryCloudSync: () => void;
  onPrefetchScheduledApi: () => void;
  onOpenScheduledQueue: () => void;
  onInsertInitialTag: () => void;
  onSaveAsNewDraft: () => void;
  onToggleDraftsPanel: () => void;
  onClearDraft: () => void;
}

export function ComposerDraftStatusBar({
  editingScheduledId,
  hasStashedDraftContext,
  submitting,
  onDisableSchedule,
  showStatusBar,
  restoredDraft,
  isThreadMode,
  threadPostCount,
  showTopicInsertHint,
  normalizedInitialTag,
  draftSaveFailed,
  hasDraftChanges,
  scheduleSuccessNotice,
  draftActionNotice,
  isMultiDraftMode,
  effectiveCloudSyncStatus,
  cloudSyncError,
  savedDraftsCount,
  backgroundConflictCount,
  draftsPanelOpen,
  userId,
  scheduledCounts,
  scheduledTotalCount,
  onRetryLocalSave,
  onRetryCloudSync,
  onPrefetchScheduledApi,
  onOpenScheduledQueue,
  onInsertInitialTag,
  onSaveAsNewDraft,
  onToggleDraftsPanel,
  onClearDraft,
}: ComposerDraftStatusBarProps) {
  const showLocalSaveFailed = draftSaveFailed && hasDraftChanges;

  return (
    <>
      {editingScheduledId && (
        <div
          role="status"
          aria-live="polite"
          data-testid="composer-editing-scheduled-banner"
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-accent/40 bg-accent-soft/70 px-3 py-2 text-xs text-accent-text"
        >
          <div className="flex min-w-0 items-center gap-1.5">
            <CalendarClock className="h-3.5 w-3.5 shrink-0" />
            <span className="font-medium leading-relaxed">
              {hasStashedDraftContext
                ? '正在编辑定时动态，原草稿已暂存'
                : '正在编辑定时动态（不影响已保存草稿）'}
            </span>
          </div>
          <button
            type="button"
            data-testid="composer-exit-scheduled-edit-btn"
            disabled={submitting}
            onClick={onDisableSchedule}
            className="inline-flex shrink-0 items-center gap-1 rounded-full border border-accent/35 bg-surface px-2.5 py-0.5 text-[11px] font-semibold text-accent-text transition hover:bg-accent hover:text-accent-foreground disabled:opacity-50"
          >
            <X className="h-3 w-3" />
            <span>退出定时编辑</span>
          </button>
        </div>
      )}

      {showStatusBar && (
        <div
          data-testid={
            restoredDraft
              ? 'composer-draft-banner'
              : showTopicInsertHint
                ? 'composer-topic-hint-banner'
                : 'composer-drafts-bar'
          }
          className={cn(
            'flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-1.5 text-xs',
            showLocalSaveFailed
              ? 'border-warning-border bg-warning-bg/60'
              : 'border-line-subtle bg-surface-subtle/90',
          )}
        >
          <div
            className={cn(
              'flex min-w-0 flex-1 items-center gap-1.5 text-ink-secondary',
              showLocalSaveFailed && 'basis-full',
            )}
          >
            {scheduleSuccessNotice ? (
              <>
                <CalendarClock className="h-3.5 w-3.5 shrink-0 text-accent-text" />
                <span
                  data-testid="composer-schedule-success-notice"
                  className="truncate font-medium text-accent-text"
                >
                  {scheduleSuccessNotice}
                </span>
              </>
            ) : showLocalSaveFailed ? (
              <div
                role="alert"
                data-testid="composer-draft-save-failed-notice"
                className="flex min-w-0 flex-wrap items-center gap-1.5 text-warning-fg"
              >
                <span className="inline-flex min-w-0 items-center gap-1.5 font-medium">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-warning-fg" />
                  <span className="break-words">
                    本地存储受限，草稿未自动保存
                  </span>
                </span>
                <button
                  type="button"
                  data-testid="composer-draft-save-retry-btn"
                  disabled={submitting}
                  onClick={onRetryLocalSave}
                  className="inline-flex shrink-0 items-center gap-1 rounded-full border border-warning-border bg-surface px-2 py-0.5 text-[11px] font-semibold text-warning-fg transition hover:bg-warning-bg/80 disabled:opacity-50"
                >
                  <RefreshCw className="h-2.5 w-2.5" />
                  <span>重试保存</span>
                </button>
                {isMultiDraftMode && savedDraftsCount > 0 && (
                  <button
                    type="button"
                    data-testid="composer-draft-manage-old-btn"
                    disabled={submitting}
                    onClick={onToggleDraftsPanel}
                    className="inline-flex shrink-0 items-center gap-1 rounded-full border border-warning-border bg-surface px-2 py-0.5 text-[11px] font-semibold text-warning-fg transition hover:bg-warning-bg/80 disabled:opacity-50"
                  >
                    <FolderOpen className="h-2.5 w-2.5" />
                    <span>清理旧草稿</span>
                  </button>
                )}
              </div>
            ) : restoredDraft ? (
              <>
                <FileText className="h-3.5 w-3.5 shrink-0 text-accent-text" />
                <span className="truncate font-medium">
                  {isThreadMode
                    ? `已恢复未发布串联草稿（共 ${threadPostCount} 条）`
                    : '已恢复未发布草稿'}
                </span>
              </>
            ) : showTopicInsertHint ? (
              <>
                <Hash className="h-3.5 w-3.5 shrink-0 text-accent-text" />
                <span className="truncate font-medium">
                  当前专题 #{normalizedInitialTag}（已保留原有草稿）
                </span>
              </>
            ) : (
              <>
                <FileText className="h-3.5 w-3.5 shrink-0 text-accent-text" />
                <span className="truncate font-medium">
                  {editingScheduledId
                    ? '定时编辑不覆盖草稿'
                    : draftActionNotice ||
                      (hasDraftChanges ? '草稿已自动保存' : '定时发布队列就绪')}
                </span>
              </>
            )}
          </div>

          <div className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5">
            {isMultiDraftMode &&
              !showLocalSaveFailed &&
              effectiveCloudSyncStatus !== 'idle' &&
              (hasDraftChanges ||
                savedDraftsCount > 0 ||
                effectiveCloudSyncStatus === 'conflict' ||
                Boolean(cloudSyncError)) &&
              (effectiveCloudSyncStatus === 'local_only' ? (
                <div
                  data-testid="composer-draft-sync-status"
                  data-sync-status={effectiveCloudSyncStatus}
                  data-sync-error-code={cloudSyncError?.code ?? ''}
                  className={cn(
                    'inline-flex flex-wrap items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium',
                    cloudSyncError?.code === 'payload_too_large' ||
                      cloudSyncError?.code === 'unauthorized'
                      ? 'border-warning-border bg-warning-bg/80 text-warning-fg'
                      : 'border-line-subtle bg-surface-muted text-ink-secondary',
                  )}
                >
                  {cloudSyncError?.code === 'payload_too_large' ||
                  cloudSyncError?.code === 'unauthorized' ? (
                    <AlertTriangle className="h-3 w-3 shrink-0" />
                  ) : (
                    <CloudOff className="h-3 w-3 shrink-0" />
                  )}
                  <span data-testid="composer-draft-sync-error-reason">
                    {cloudSyncError?.message || '仅本地保存'}
                  </span>
                  {cloudSyncError?.code !== 'unauthorized' && (
                    <button
                      type="button"
                      data-testid="composer-draft-sync-retry-btn"
                      onClick={onRetryCloudSync}
                      className="inline-flex items-center gap-0.5 rounded-full border border-current/25 bg-surface px-1.5 py-0.2 text-[10px] font-semibold text-ink-primary transition hover:bg-surface-subtle"
                    >
                      <RefreshCw className="h-2.5 w-2.5" />
                      <span>重试同步</span>
                    </button>
                  )}
                </div>
              ) : (
                <span
                  data-testid="composer-draft-sync-status"
                  data-sync-status={effectiveCloudSyncStatus}
                  data-sync-error-code=""
                  className={cn(
                    'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium',
                    effectiveCloudSyncStatus === 'synced'
                      ? 'bg-accent-soft/70 text-accent-text'
                      : effectiveCloudSyncStatus === 'syncing'
                        ? 'bg-surface-muted text-ink-secondary'
                        : 'bg-warning-bg text-warning-fg',
                  )}
                >
                  {effectiveCloudSyncStatus === 'syncing' ? (
                    <>
                      <Loader2 className="h-3 w-3 animate-spin" />
                      <span>同步中</span>
                    </>
                  ) : effectiveCloudSyncStatus === 'synced' ? (
                    <>
                      <Cloud className="h-3 w-3" />
                      <span>已同步云端</span>
                    </>
                  ) : (
                    <>
                      <AlertTriangle className="h-3 w-3" />
                      <span>存在云端冲突</span>
                    </>
                  )}
                </span>
              ))}
            {userId && (
              <button
                type="button"
                data-testid="composer-scheduled-queue-button"
                onMouseDown={(e) => e.preventDefault()}
                onPointerEnter={onPrefetchScheduledApi}
                onFocus={onPrefetchScheduledApi}
                onClick={onOpenScheduledQueue}
                className={cn(
                  'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition',
                  scheduledCounts.failed > 0
                    ? 'border-danger-border bg-danger-bg text-danger-fg hover:opacity-90'
                    : scheduledCounts.pending > 0
                      ? 'border-accent/30 bg-accent-soft text-accent-text hover:bg-accent hover:text-accent-foreground'
                      : 'border-line-subtle bg-surface text-ink-secondary hover:bg-surface-muted',
                )}
              >
                <Clock className="h-3 w-3" />
                <span>定时队列</span>
                {scheduledTotalCount > 0 && (
                  <span
                    data-testid="composer-scheduled-queue-badge"
                    className="inline-flex min-w-[16px] items-center justify-center rounded-full bg-surface px-1 text-[10px] font-bold tabular-nums text-ink-primary"
                  >
                    {scheduledTotalCount}
                  </span>
                )}
              </button>
            )}
            {showTopicInsertHint && (
              <button
                type="button"
                data-testid="composer-insert-topic-btn"
                onClick={onInsertInitialTag}
                className="inline-flex items-center gap-0.5 rounded-full border border-accent/30 bg-accent-soft px-2.5 py-0.5 text-[11px] font-semibold text-accent-text transition hover:bg-accent hover:text-accent-foreground"
              >
                <Hash className="h-2.5 w-2.5" />
                <span>插入 {normalizedInitialTag}</span>
              </button>
            )}
            {isMultiDraftMode && hasDraftChanges && !editingScheduledId && (
              <button
                type="button"
                data-testid="composer-save-as-new-draft-btn"
                onClick={onSaveAsNewDraft}
                disabled={submitting}
                className="inline-flex items-center gap-1 rounded-full border border-line-subtle bg-surface px-2.5 py-0.5 text-[11px] font-medium text-ink-secondary transition hover:border-accent/40 hover:text-accent-text disabled:opacity-50"
              >
                <Save className="h-3 w-3" />
                <span>存为新草稿</span>
              </button>
            )}
            {isMultiDraftMode && savedDraftsCount > 0 && (
              <button
                type="button"
                data-testid="composer-drafts-toggle-btn"
                aria-expanded={draftsPanelOpen}
                onClick={onToggleDraftsPanel}
                className={cn(
                  'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition',
                  draftsPanelOpen
                    ? 'border-accent bg-accent-soft text-accent-text'
                    : 'border-line-subtle bg-surface text-ink-primary hover:bg-surface-muted',
                )}
              >
                <FolderOpen className="h-3 w-3" />
                <span>草稿箱 ({savedDraftsCount})</span>
                {backgroundConflictCount > 0 && (
                  <span
                    data-testid="composer-drafts-conflict-count"
                    className="inline-flex items-center gap-0.5 rounded-full bg-warning-bg px-1.5 py-0.2 text-[10px] font-semibold text-warning-fg"
                  >
                    <AlertTriangle className="h-2.5 w-2.5" />
                    <span>冲突 {backgroundConflictCount}</span>
                  </span>
                )}
                <ChevronDown
                  className={cn(
                    'h-3 w-3 transition-transform',
                    draftsPanelOpen && 'rotate-180',
                  )}
                />
              </button>
            )}
            {restoredDraft && !editingScheduledId && (
              <button
                type="button"
                data-testid="composer-clear-draft-btn"
                onClick={onClearDraft}
                className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium text-ink-muted transition hover:bg-surface-muted hover:text-danger-fg"
              >
                <Trash2 className="h-3 w-3" />
                <span>清空草稿</span>
              </button>
            )}
          </div>
        </div>
      )}
    </>
  );
}

function formatDraftTimestamp(ts: number): string {
  const diffMs = Date.now() - ts;
  if (diffMs < 60_000) return '刚刚';
  if (diffMs < 3_600_000) return `${Math.floor(diffMs / 60_000)} 分钟前`;
  if (diffMs < 86_400_000) return `${Math.floor(diffMs / 3_600_000)} 小时前`;
  const d = new Date(ts);
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${mm}-${dd} ${hh}:${min}`;
}

function formatDraftSummary(
  draft:
    | { content?: string; posts?: Array<{ content?: string }> }
    | null
    | undefined,
  maxLength = 48,
): string {
  if (!draft) return '（无正文内容）';
  const raw =
    (draft.content ?? '').trim() ||
    (
      draft.posts?.find((p) => (p.content ?? '').trim().length > 0)?.content ??
      ''
    ).trim();
  if (!raw) return '（无正文内容）';
  const firstLine = raw.split(/\r?\n/, 1)[0]?.trim() || raw;
  if (firstLine.length <= maxLength) return firstLine;
  return `${firstLine.slice(0, maxLength)}…`;
}

export interface ComposerDraftConflictBannerProps {
  conflict: DraftConflictInfo;
  localConflictDraft: SavedPostDraft | null;
  fallbackPosts: Array<{ content: string }>;
  resolvingConflict: boolean;
  onLoadCloud: () => void;
  onSaveAsNew: () => void;
}

export function ComposerDraftConflictBanner({
  conflict,
  localConflictDraft,
  fallbackPosts,
  resolvingConflict,
  onLoadCloud,
  onSaveAsNew,
}: ComposerDraftConflictBannerProps) {
  const localDraftSummary = formatDraftSummary(
    localConflictDraft ?? {
      content: fallbackPosts[0]?.content ?? '',
      posts: fallbackPosts,
    },
    36,
  );
  const cloudUpdatedMs = Date.parse(conflict.serverDraft.updatedAt);
  const cloudUpdatedText = Number.isFinite(cloudUpdatedMs)
    ? formatDraftTimestamp(cloudUpdatedMs)
    : '刚刚';
  const cloudPreview = formatDraftSummary(conflict.serverDraft.payload, 80);

  return (
    <div
      data-testid="composer-draft-conflict-banner"
      data-conflict-draft-id={conflict.draftId}
      className="flex flex-col gap-2 rounded-xl border border-warning-border bg-warning-bg/80 px-3 py-2 text-xs text-warning-fg"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
            <span
              data-testid="composer-draft-conflict-draft-title"
              className="font-semibold"
            >
              草稿「{localDraftSummary}」存在云端冲突
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-[11px] text-warning-fg/90">
            <span data-testid="composer-draft-conflict-device">
              云端设备：
              {conflict.serverDraft.deviceLabel || '其他设备'}
            </span>
            <span data-testid="composer-draft-conflict-updated-at">
              云端更新：{cloudUpdatedText}
            </span>
          </div>
          <div
            data-testid="composer-draft-conflict-cloud-preview"
            className="rounded-lg bg-surface/70 px-2 py-1 text-[11px] text-ink-secondary"
          >
            云端内容预览：{cloudPreview}
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            data-testid="composer-draft-conflict-load-cloud"
            disabled={resolvingConflict}
            onClick={onLoadCloud}
            className="inline-flex items-center gap-1 rounded-full border border-warning-border bg-surface px-2.5 py-0.5 text-[11px] font-semibold text-ink-primary transition hover:bg-surface-muted disabled:opacity-50"
          >
            <span>加载云端版</span>
          </button>
          <button
            type="button"
            data-testid="composer-draft-conflict-save-as-new"
            disabled={resolvingConflict}
            onClick={onSaveAsNew}
            className="inline-flex items-center gap-1 rounded-full bg-accent px-2.5 py-0.5 text-[11px] font-semibold text-accent-foreground transition hover:opacity-90 disabled:opacity-50"
          >
            <span>另存为新草稿</span>
          </button>
        </div>
      </div>
    </div>
  );
}

export interface ComposerDraftsDrawerProps {
  savedDrafts: SavedPostDraft[];
  activeDraftId: string | null;
  conflictsByDraftId: Record<string, DraftConflictInfo>;
  onCreateBlankDraft: () => void;
  onSelectDraft: (draftId: string) => void;
  onDeleteDraft: (draftId: string) => void;
}

export function ComposerDraftsDrawer({
  savedDrafts,
  activeDraftId,
  conflictsByDraftId,
  onCreateBlankDraft,
  onSelectDraft,
  onDeleteDraft,
}: ComposerDraftsDrawerProps) {
  return (
    <div
      data-testid="composer-drafts-panel"
      className="rounded-xl border border-line-subtle bg-surface p-2.5 shadow-sm space-y-2"
    >
      <div className="flex items-center justify-between gap-2 px-1">
        <span className="text-[11px] font-semibold text-ink-muted">
          已保存草稿 ({savedDrafts.length}/{MAX_SAVED_DRAFTS})
        </span>
        <button
          type="button"
          data-testid="composer-new-draft-btn"
          onClick={onCreateBlankDraft}
          className="inline-flex items-center gap-1 rounded-full border border-accent/30 bg-accent-soft px-2.5 py-0.5 text-[11px] font-semibold text-accent-text transition hover:bg-accent hover:text-accent-foreground"
        >
          <Plus className="h-3 w-3" />
          <span>新建空白草稿</span>
        </button>
      </div>

      <div className="max-h-52 space-y-1.5 overflow-y-auto pr-0.5">
        {savedDrafts.map((item) => {
          const isCurrent = item.id === activeDraftId;
          const itemConflict = conflictsByDraftId[item.id] ?? null;
          const preview = item.content.trim();
          const draftPoll = item.poll?.enabled
            ? item.poll
            : item.posts?.find((p) => p.poll?.enabled)?.poll;
          const hasDraftCw =
            Boolean(item.cwEnabled) ||
            Boolean(item.posts?.some((p) => p.cwEnabled));
          const hasDraftSensitive =
            Boolean(item.isSensitive) ||
            Boolean(item.posts?.some((p) => p.isSensitive));
          const visibilityBadge =
            item.visibility && item.visibility !== 'public'
              ? getPostVisibilityOption(item.visibility).badgeLabel
              : null;
          const policyBadge =
            item.replyPolicy && item.replyPolicy !== 'everyone'
              ? getReplyPolicyOption(item.replyPolicy).badgeLabel
              : null;

          return (
            <div
              key={item.id}
              data-testid="composer-draft-item"
              data-draft-id={item.id}
              data-draft-active={isCurrent ? 'true' : 'false'}
              data-draft-conflict={itemConflict ? 'true' : 'false'}
              className={cn(
                'flex items-start justify-between gap-2 rounded-xl border px-2.5 py-2 transition',
                itemConflict
                  ? 'border-warning-border bg-warning-bg/30'
                  : isCurrent
                    ? 'border-accent/50 bg-accent-soft/50'
                    : 'border-line-subtle bg-surface-subtle/50 hover:border-line-strong hover:bg-surface-subtle',
              )}
            >
              <button
                type="button"
                data-testid="composer-draft-select-btn"
                onClick={() => onSelectDraft(item.id)}
                className="min-w-0 flex-1 text-left space-y-1"
              >
                <div className="flex items-center gap-1.5">
                  {isCurrent && (
                    <span className="shrink-0 rounded-full bg-accent px-1.5 py-0.2 text-[10px] font-semibold text-accent-foreground">
                      当前
                    </span>
                  )}
                  {itemConflict && (
                    <span
                      data-testid="composer-draft-item-conflict-badge"
                      className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-warning-bg px-1.5 py-0.2 text-[10px] font-semibold text-warning-fg"
                    >
                      <AlertTriangle className="h-2.5 w-2.5" />
                      <span>云端冲突</span>
                    </span>
                  )}
                  <span className="truncate text-xs font-medium text-ink-primary">
                    {preview || '（无正文内容）'}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-ink-muted">
                  <span>{formatDraftTimestamp(item.updatedAt)}</span>
                  {item.deviceLabel && (
                    <span
                      data-testid="composer-draft-device-label"
                      className="truncate max-w-[140px]"
                    >
                      · {item.deviceLabel}
                    </span>
                  )}
                  {(item.cloudSynced === false ||
                    item.revision === undefined) && (
                    <span className="rounded-full bg-surface-muted px-1.5 py-0.5 font-medium text-ink-muted">
                      仅本地
                    </span>
                  )}
                  {visibilityBadge && (
                    <span className="rounded-full bg-accent-soft px-1.5 py-0.5 font-medium text-accent-text">
                      {visibilityBadge}
                    </span>
                  )}
                  {draftPoll?.enabled && (
                    <span className="rounded-full bg-accent-soft px-1.5 py-0.5 font-medium text-accent-text">
                      投票 · {draftPoll.options.length}项
                    </span>
                  )}
                  {hasDraftCw && (
                    <span className="rounded-full bg-warning-bg px-1.5 py-0.5 font-medium text-warning-fg">
                      内容警告
                    </span>
                  )}
                  {hasDraftSensitive && (
                    <span className="rounded-full bg-danger-bg px-1.5 py-0.5 font-medium text-danger-fg">
                      敏感图
                    </span>
                  )}
                  {policyBadge && (
                    <span className="rounded-full bg-surface-muted px-1.5 py-0.5 font-medium text-ink-secondary">
                      {policyBadge}
                    </span>
                  )}
                </div>
              </button>
              <div className="mt-0.5 flex shrink-0 items-center gap-1">
                {itemConflict && !isCurrent && (
                  <button
                    type="button"
                    data-testid="composer-draft-item-conflict-locate"
                    onClick={() => onSelectDraft(item.id)}
                    className="rounded-full border border-warning-border bg-surface px-2 py-0.5 text-[10px] font-semibold text-warning-fg transition hover:bg-warning-bg"
                  >
                    定位冲突
                  </button>
                )}
                <button
                  type="button"
                  data-testid="composer-draft-delete-btn"
                  aria-label="删除草稿"
                  onClick={() => onDeleteDraft(item.id)}
                  className="rounded-full p-1 text-ink-muted transition hover:bg-danger-bg hover:text-danger-fg"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
