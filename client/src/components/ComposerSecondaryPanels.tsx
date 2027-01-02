import {
  hasMediaSensitiveSelfLabel,
  POST_SELF_LABEL_DEFINITIONS,
  type PostSelfLabel,
} from '@shared/display-preferences';
import {
  AlertTriangle,
  AtSign,
  CalendarClock,
  Check,
  EyeOff,
  Hash,
  Layers,
  Lock,
  Quote,
  Tag,
  Trash2,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import type * as React from 'react';
import { Input } from '@/components/ui/input';
import type {
  PostVisibility,
  QuotePolicy,
  ReplyPolicy,
  ReplyRuleItem,
} from '@/lib/apiTypes';
import { getPostVisibilityOption } from '@/lib/postVisibility';
import { getQuotePolicyOption } from '@/lib/quotePolicy';
import {
  getReplyPolicyOption,
  getReplyPolicySelectValue,
  getReplyRulesSummary,
} from '@/lib/replyPolicy';
import { formatScheduledLocalTime } from '@/lib/scheduledPosts';
import { cn } from '@/lib/utils';

export interface ComposerThreadItemSummary {
  id: string;
  content: string;
  pollEnabled: boolean;
  cwEnabled: boolean;
  contentWarning: string;
  selfLabels?: PostSelfLabel[];
}

export function ComposerCollapsedThreadCard({
  item,
  index,
  totalCount,
  displayNumber,
  displayTotal,
  effectiveLength,
  autoNumberSuffix,
  exceedsLimit = false,
  imageCount,
  hasNext,
  submitting,
  onFocus,
  onRemove,
}: {
  item: ComposerThreadItemSummary;
  index: number;
  totalCount: number;
  displayNumber?: number;
  displayTotal?: number;
  effectiveLength?: number;
  autoNumberSuffix?: string;
  exceedsLimit?: boolean;
  imageCount: number;
  hasNext: boolean;
  submitting: boolean;
  onFocus: (index: number) => void;
  onRemove: (index: number) => void;
}) {
  const shownNumber = displayNumber ?? index + 1;
  const shownTotal = displayTotal ?? totalCount;
  const shownLength = effectiveLength ?? item.content.length;

  return (
    <div data-testid={`composer-thread-item-${index}`} className="flex gap-2.5">
      <div className="flex flex-col items-center pt-1">
        <button
          type="button"
          onClick={() => onFocus(index)}
          aria-label={`切换到第 ${shownNumber} 条串联`}
          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-line-strong bg-surface-subtle text-[11px] font-bold text-ink-secondary transition hover:border-accent hover:text-accent-text"
        >
          {shownNumber}
        </button>
        {hasNext && <div className="mt-1 w-0.5 flex-1 bg-line-strong" />}
      </div>
      <div className="min-w-0 flex-1 pb-2.5">
        <div
          className={cn(
            'group flex items-start justify-between gap-2 rounded-xl border px-3 py-2 text-left transition hover:border-accent/50 hover:bg-surface',
            exceedsLimit
              ? 'border-danger-border bg-danger-bg/40'
              : 'border-line-subtle bg-surface-subtle/70',
          )}
        >
          <button
            type="button"
            onClick={() => onFocus(index)}
            className="min-w-0 flex-1 cursor-pointer space-y-1 text-left focus:outline-none"
          >
            <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-ink-muted">
              <span className="font-semibold text-ink-secondary">
                串联 {shownNumber}/{shownTotal}
              </span>
              {autoNumberSuffix && (
                <span className="rounded-full bg-accent-soft px-1.5 py-0.5 text-[10px] font-medium text-accent-text tabular-nums">
                  +{autoNumberSuffix}
                </span>
              )}
              {imageCount > 0 && (
                <span className="rounded-full bg-surface-muted px-1.5 py-0.5 text-[10px]">
                  {imageCount} 张图
                </span>
              )}
              {item.pollEnabled && (
                <span className="rounded-full bg-accent-soft px-1.5 py-0.5 text-[10px] text-accent-text">
                  含投票
                </span>
              )}
              {item.selfLabels && item.selfLabels.length > 0 && (
                <span className="rounded-full bg-warning-bg px-1.5 py-0.5 text-[10px] text-warning-fg">
                  标签 {item.selfLabels.length}
                </span>
              )}
              {item.cwEnabled && item.contentWarning.trim() && (
                <span className="rounded-full bg-warning-bg px-1.5 py-0.5 text-[10px] text-warning-fg">
                  CW
                </span>
              )}
              <span
                className={cn(
                  'tabular-nums',
                  exceedsLimit && 'font-semibold text-danger-fg',
                )}
              >
                {shownLength}/5000
              </span>
            </div>
            <p
              className={cn(
                'line-clamp-2 whitespace-pre-wrap break-words text-xs leading-relaxed',
                item.content.trim()
                  ? 'text-ink-primary'
                  : 'italic text-ink-muted',
              )}
            >
              {item.content.trim() || '（待填写正文，点击编辑此条串联）'}
            </p>
          </button>
          <button
            type="button"
            data-testid={`composer-remove-thread-post-${index}`}
            aria-label={`删除第 ${shownNumber} 条串联`}
            disabled={submitting}
            onClick={() => onRemove(index)}
            className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-ink-muted transition hover:bg-danger-bg hover:text-danger-fg disabled:pointer-events-none disabled:opacity-50"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}

export function ComposerActiveThreadHeader({
  activeIndex,
  totalCount,
  displayNumber,
  displayTotal,
  canRemove = true,
  isAppendMode = false,
  autoNumberEnabled = false,
  onToggleAutoNumber,
  autoNumberSuffix = '',
  autoNumberSkippedExisting = false,
  submitting,
  onRemove,
}: {
  activeIndex: number;
  totalCount: number;
  displayNumber?: number;
  displayTotal?: number;
  canRemove?: boolean;
  isAppendMode?: boolean;
  autoNumberEnabled?: boolean;
  onToggleAutoNumber?: () => void;
  autoNumberSuffix?: string;
  autoNumberSkippedExisting?: boolean;
  submitting: boolean;
  onRemove: (index: number) => void;
}) {
  const shownNumber = displayNumber ?? activeIndex + 1;
  const shownTotal = displayTotal ?? totalCount;

  return (
    <div
      data-testid={`composer-thread-item-${activeIndex}`}
      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-accent/30 bg-accent-soft/40 px-3 py-1.5 text-xs"
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="flex h-5 w-5 items-center justify-center rounded-full bg-accent text-[11px] font-bold text-accent-foreground">
          {shownNumber}
        </span>
        <span className="font-semibold text-accent-text">
          正在编辑第 {shownNumber} / {shownTotal} 条串联
          {!isAppendMode && activeIndex === 0 ? '（首帖）' : ''}
        </span>
        {autoNumberEnabled && autoNumberSuffix && (
          <span
            data-testid="composer-auto-number-preview"
            className={cn(
              'rounded-full px-2 py-0.5 text-[10px] font-medium tabular-nums',
              autoNumberSkippedExisting
                ? 'bg-surface text-ink-muted'
                : 'bg-accent/15 text-accent-text',
            )}
          >
            {autoNumberSkippedExisting
              ? '已含显式编号，不重复追加'
              : `发布时自动附带 ${autoNumberSuffix}`}
          </span>
        )}
      </div>
      <div className="flex items-center gap-1.5">
        {onToggleAutoNumber && (
          <button
            type="button"
            data-testid="composer-thread-auto-number-toggle"
            aria-pressed={autoNumberEnabled}
            disabled={submitting}
            onClick={onToggleAutoNumber}
            title="开启后将在每条串联正文末尾自动附加「序号/总数」，已有编号时自动跳过"
            className={cn(
              'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium transition disabled:pointer-events-none disabled:opacity-50',
              autoNumberEnabled
                ? 'border-accent bg-accent text-accent-foreground'
                : 'border-line-subtle bg-surface text-ink-secondary hover:border-accent/50 hover:text-accent-text',
            )}
          >
            <Hash className="h-3 w-3" />
            <span>自动编号</span>
          </button>
        )}
        {canRemove && (
          <button
            type="button"
            data-testid={`composer-remove-thread-post-${activeIndex}`}
            aria-label={`删除第 ${shownNumber} 条串联`}
            disabled={submitting}
            onClick={() => onRemove(activeIndex)}
            className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium text-ink-muted transition hover:bg-danger-bg hover:text-danger-fg disabled:pointer-events-none disabled:opacity-50"
          >
            <Trash2 className="h-3 w-3" />
            <span>移除此条</span>
          </button>
        )}
      </div>
    </div>
  );
}

export function ComposerAppendThreadContextCard({
  existingCount,
  appendingCount,
  displayThreadTotal,
  maxTotalThreadPosts,
  tailPostContent,
  visibility,
  replyPolicy,
  quotePolicy,
}: {
  existingCount: number;
  appendingCount: number;
  displayThreadTotal: number;
  maxTotalThreadPosts: number;
  tailPostContent: string;
  visibility: PostVisibility;
  replyPolicy: ReplyPolicy;
  quotePolicy: QuotePolicy;
}) {
  return (
    <div
      data-testid="composer-append-thread-context"
      className="space-y-2 rounded-xl border border-accent/25 bg-accent-soft/35 p-3 text-xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 font-semibold text-accent-text">
          <Layers className="h-3.5 w-3.5 shrink-0" />
          <span>
            续写串联 · 当前已有 {existingCount} 条，本次追加 {appendingCount}{' '}
            条（共 {displayThreadTotal}/{maxTotalThreadPosts} 条）
          </span>
        </div>
      </div>
      <div className="rounded-lg border border-line-subtle/80 bg-surface/80 px-2.5 py-2">
        <div className="mb-0.5 text-[11px] font-medium text-ink-muted">
          接续前序尾帖（第 {existingCount} 条）
        </div>
        <p className="line-clamp-2 whitespace-pre-wrap break-words text-xs leading-relaxed text-ink-secondary">
          {tailPostContent.trim() || '（无正文内容）'}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-ink-muted">
        <span>继承主帖策略：</span>
        <span className="rounded-full border border-line-subtle bg-surface px-2 py-0.5 text-ink-secondary">
          {getPostVisibilityOption(visibility).label}
        </span>
        <span className="rounded-full border border-line-subtle bg-surface px-2 py-0.5 text-ink-secondary">
          评论：{getReplyPolicyOption(replyPolicy).label}
        </span>
        <span className="rounded-full border border-line-subtle bg-surface px-2 py-0.5 text-ink-secondary">
          引用：{getQuotePolicyOption(quotePolicy).label}
        </span>
      </div>
    </div>
  );
}

export function ComposerSuspendedScheduleNotice({
  scheduledAtLocal,
  submitting,
  onRestore,
  onDismiss,
}: {
  scheduledAtLocal: string;
  submitting: boolean;
  onRestore: () => void;
  onDismiss: () => void;
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="composer-thread-schedule-notice"
      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-warning-border bg-warning-bg px-3 py-2 text-xs text-warning-fg"
    >
      <div className="flex min-w-0 items-center gap-1.5">
        <CalendarClock className="h-3.5 w-3.5 shrink-0" />
        <span className="leading-relaxed">
          串联动态暂不支持定时发布，已自动取消定时（原预约：
          {formatScheduledLocalTime(scheduledAtLocal)}）
        </span>
      </div>
      <div className="flex shrink-0 items-center gap-1.5">
        <button
          type="button"
          data-testid="composer-restore-schedule-button"
          disabled={submitting}
          onClick={onRestore}
          className="rounded-full border border-current/30 bg-surface px-2.5 py-0.5 text-[11px] font-semibold text-warning-fg transition hover:bg-warning-bg disabled:opacity-50"
        >
          切回单条并恢复定时
        </button>
        <button
          type="button"
          aria-label="关闭定时取消提示"
          onClick={onDismiss}
          className="inline-flex h-5 w-5 items-center justify-center rounded-full text-warning-fg/80 transition hover:bg-warning-fg/10 hover:text-warning-fg"
        >
          <X className="h-3 w-3" />
        </button>
      </div>
    </div>
  );
}

export function ComposerContentWarningPanel({
  inputId,
  contentWarning,
  selfLabels = [],
  submitting,
  onChange,
  onToggleSelfLabel,
  testIdPrefix = 'composer',
  disabledSelfLabels,
  helperText,
  placeholder = '输入内容警告提示（如：电影剧透、长报错截图等，最多 100 字）...',
  children,
}: {
  inputId: string;
  contentWarning: string;
  selfLabels?: PostSelfLabel[];
  submitting: boolean;
  onChange: (value: string) => void;
  onToggleSelfLabel?: (label: PostSelfLabel) => void;
  testIdPrefix?: string;
  disabledSelfLabels?: ReadonlyArray<PostSelfLabel>;
  helperText?: string;
  placeholder?: string;
  children?: React.ReactNode;
}) {
  const hasMediaSensitive = hasMediaSensitiveSelfLabel(selfLabels);
  const disabledSet = disabledSelfLabels?.length
    ? new Set(disabledSelfLabels)
    : null;
  return (
    <div
      data-testid={`${testIdPrefix}-cw-panel`}
      className="space-y-2 rounded-xl border border-warning-border bg-warning-bg px-3 py-2.5"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-warning-fg">
          <Tag className="h-3.5 w-3.5 shrink-0" />
          <span>内容标签与警告</span>
        </div>
        {selfLabels.length > 0 && (
          <span
            data-testid={`${testIdPrefix}-self-labels-count`}
            className="text-[11px] font-medium text-warning-fg tabular-nums"
          >
            已选 {selfLabels.length} 项
          </span>
        )}
      </div>

      {onToggleSelfLabel && (
        <div className="space-y-1.5">
          <fieldset
            aria-label="预设内容标签"
            data-testid={`${testIdPrefix}-self-labels-group`}
            className="m-0 flex flex-wrap gap-1.5 border-0 p-0"
          >
            {POST_SELF_LABEL_DEFINITIONS.map((def) => {
              const selected = selfLabels.includes(def.key);
              const isLabelDisabled =
                submitting || Boolean(disabledSet?.has(def.key) && !selected);
              return (
                <button
                  key={def.key}
                  type="button"
                  data-testid={`${testIdPrefix}-self-label-${def.key}`}
                  aria-pressed={selected}
                  disabled={isLabelDisabled}
                  title={def.description}
                  onClick={() => onToggleSelfLabel(def.key)}
                  className={cn(
                    'inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium transition disabled:pointer-events-none disabled:opacity-50',
                    selected
                      ? 'border-warning-fg bg-warning-fg text-surface shadow-xs'
                      : 'border-warning-border/80 bg-surface text-ink-primary hover:border-warning-fg/70 hover:bg-surface-subtle',
                  )}
                >
                  {selected && <Check className="h-3 w-3 shrink-0" />}
                  <span>{def.label}</span>
                </button>
              );
            })}
          </fieldset>
          <p className="text-[11px] leading-relaxed text-ink-secondary">
            {helperText ??
              (hasMediaSensitive
                ? '已选媒体敏感标签：将为旧客户端自动标记为敏感媒体，其他用户将按各自的标签偏好（显示/警告/隐藏）展示。'
                : '可多选预设分类标签，读者将按「设置 → 显示偏好」中的分类规则自动显示、折叠警告或隐藏。')}
          </p>
        </div>
      )}

      <div className="space-y-1">
        <div className="flex items-center justify-between gap-2">
          <label
            htmlFor={inputId}
            className="inline-flex items-center gap-1.5 text-[11px] font-medium text-warning-fg"
          >
            <AlertTriangle className="h-3 w-3 shrink-0" />
            <span>自定义警告提示（可选，默认折叠正文）</span>
          </label>
          <span
            data-testid={`${testIdPrefix}-cw-counter`}
            className="text-[11px] text-ink-muted tabular-nums"
          >
            {contentWarning.length}/100
          </span>
        </div>
        <Input
          id={inputId}
          data-testid={`${testIdPrefix}-cw-input`}
          type="text"
          maxLength={100}
          value={contentWarning}
          onChange={(e) => onChange(e.target.value.slice(0, 100))}
          disabled={submitting}
          placeholder={placeholder}
          className="h-8 border-warning-border/70 bg-surface text-xs"
        />
      </div>

      {children}
    </div>
  );
}

export function ComposerActiveSettingsSummary({
  effectiveVisibility,
  isNonDefaultVisibility,
  isQuotingFollowersOnly,
  replyPolicy,
  replyRules,
  isNonDefaultReply,
  quotePolicy,
  isNonDefaultQuote,
  isScheduleActive,
  editingScheduledId,
  scheduledAtLocal,
  onOpenSettings,
  onDisableSchedule,
}: {
  effectiveVisibility: PostVisibility;
  isNonDefaultVisibility: boolean;
  isQuotingFollowersOnly: boolean;
  replyPolicy: ReplyPolicy;
  replyRules?: ReplyRuleItem[] | null;
  isNonDefaultReply: boolean;
  quotePolicy: QuotePolicy;
  isNonDefaultQuote: boolean;
  isScheduleActive: boolean;
  editingScheduledId: string | null;
  scheduledAtLocal: string;
  onOpenSettings: () => void;
  onDisableSchedule: () => void;
}) {
  const replySummary = getReplyRulesSummary({
    replyPolicy,
    replyRules,
    isAuthor: true,
  });
  const replySelectMode = getReplyPolicySelectValue(replyPolicy, replyRules);
  return (
    <div
      data-testid="composer-active-settings-summary"
      className="flex flex-wrap items-center gap-1.5"
    >
      {isNonDefaultVisibility && (
        <button
          type="button"
          data-testid="composer-summary-visibility"
          onClick={onOpenSettings}
          className={cn(
            'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium transition hover:opacity-90',
            effectiveVisibility === 'followers'
              ? 'border-accent/40 bg-accent-soft/60 text-accent-text'
              : 'border-line-strong bg-surface-subtle text-ink-secondary',
          )}
        >
          {effectiveVisibility === 'unlisted' ? (
            <EyeOff className="h-3 w-3 shrink-0" />
          ) : (
            <Users className="h-3 w-3 shrink-0" />
          )}
          <span>{getPostVisibilityOption(effectiveVisibility).badgeLabel}</span>
          {isQuotingFollowersOnly && (
            <Lock className="h-2.5 w-2.5 shrink-0 opacity-80" />
          )}
        </button>
      )}

      {isNonDefaultReply && (
        <button
          type="button"
          data-testid="composer-summary-reply-policy"
          onClick={onOpenSettings}
          className={cn(
            'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium transition hover:opacity-90',
            replySummary.mode === 'none'
              ? 'border-warning-border bg-warning-bg/70 text-warning-fg'
              : 'border-accent/40 bg-accent-soft/60 text-accent-text',
          )}
        >
          {replySelectMode === 'following' ? (
            <UserCheck className="h-3 w-3 shrink-0" />
          ) : replySelectMode === 'mentioned' ? (
            <AtSign className="h-3 w-3 shrink-0" />
          ) : replySelectMode === 'custom' ? (
            <Users className="h-3 w-3 shrink-0" />
          ) : (
            <Lock className="h-3 w-3 shrink-0" />
          )}
          <span>{replySummary.badgeLabel}</span>
        </button>
      )}

      {isNonDefaultQuote && (
        <button
          type="button"
          data-testid="composer-summary-quote-policy"
          onClick={onOpenSettings}
          className={cn(
            'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium transition hover:opacity-90',
            quotePolicy === 'nobody'
              ? 'border-warning-border bg-warning-bg/70 text-warning-fg'
              : 'border-accent/40 bg-accent-soft/60 text-accent-text',
          )}
        >
          {quotePolicy === 'followers' ? (
            <Quote className="h-3 w-3 shrink-0" />
          ) : (
            <Lock className="h-3 w-3 shrink-0" />
          )}
          <span>{getQuotePolicyOption(quotePolicy).badgeLabel}</span>
        </button>
      )}

      {isScheduleActive && (
        <span
          data-testid="composer-summary-schedule"
          className="inline-flex items-center gap-1 rounded-full border border-accent/40 bg-accent-soft/60 pl-2 pr-1 py-0.5 text-[11px] font-medium text-accent-text"
        >
          <button
            type="button"
            onClick={onOpenSettings}
            className="inline-flex items-center gap-1 hover:underline"
          >
            <CalendarClock className="h-3 w-3 shrink-0" />
            <span>
              {editingScheduledId ? '编辑预约：' : '定时：'}
              {formatScheduledLocalTime(scheduledAtLocal)}
            </span>
          </button>
          <button
            type="button"
            aria-label="取消定时发布"
            onClick={onDisableSchedule}
            className="inline-flex h-4 w-4 items-center justify-center rounded-full text-accent-text/80 transition hover:bg-accent/15 hover:text-accent-text"
          >
            <X className="h-2.5 w-2.5" />
          </button>
        </span>
      )}
    </div>
  );
}
