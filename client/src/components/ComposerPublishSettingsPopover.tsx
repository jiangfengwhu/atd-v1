import {
  CalendarClock,
  Check,
  Clock,
  EyeOff,
  Globe,
  Loader2,
  Lock,
  Users,
  X,
} from 'lucide-react';
import * as React from 'react';
import {
  PostPolicySelectPill,
  type ReplyRuleUserListOption,
} from '@/components/PostPolicySelectPill';
import type {
  PostVisibility,
  QuotePolicy,
  ReplyPolicy,
  ReplyRule,
} from '@/lib/api';
import { ApiError } from '@/lib/apiClient';
import { listUserLists } from '@/lib/feedApi';
import { broadcastPostingDefaultsUpdated } from '@/lib/postingDefaults';
import {
  getPostVisibilityOption,
  POST_VISIBILITY_OPTIONS,
} from '@/lib/postVisibility';
import { areReplyRulesEqual } from '@/lib/replyPolicy';
import { getSchedulePresets, toDateTimeLocalValue } from '@/lib/scheduledPosts';
import { updatePostingDefaults } from '@/lib/userApi';
import { cn } from '@/lib/utils';

export interface ComposerPublishSettingsPopoverProps {
  open: boolean;
  onClose: () => void;
  triggerRef: React.RefObject<HTMLButtonElement | null>;
  compact: boolean;
  submitting: boolean;
  userId?: string | null;
  visibility: PostVisibility;
  onVisibilityChange: (next: PostVisibility) => void;
  isQuotingFollowersOnly: boolean;
  replyPolicy: ReplyPolicy;
  onReplyPolicyChange: (next: ReplyPolicy) => void;
  replyRules?: ReplyRule[] | null;
  onReplyRulesChange?: (
    nextRules: ReplyRule[] | null,
    derivedPolicy: ReplyPolicy,
  ) => void;
  quotePolicy: QuotePolicy;
  onQuotePolicyChange: (next: QuotePolicy) => void;
  defaultVisibility?: PostVisibility;
  defaultReplyPolicy?: ReplyPolicy;
  defaultReplyRules?: ReplyRule[] | null;
  defaultQuotePolicy?: QuotePolicy;
  isThreadMode: boolean;
  scheduleEnabled: boolean;
  editingScheduledId: string | null;
  scheduledAtLocal: string;
  onScheduledAtLocalChange: (next: string) => void;
  localTimeZoneLabel: string;
  scheduledTotalCount: number;
  onToggleSchedule: () => void;
  onDisableSchedule: () => void;
  onOpenScheduledQueue: () => void;
  onClearError: () => void;
}

export function ComposerPublishSettingsPopover({
  open,
  onClose,
  triggerRef,
  compact,
  submitting,
  userId,
  visibility,
  onVisibilityChange,
  isQuotingFollowersOnly,
  replyPolicy,
  onReplyPolicyChange,
  replyRules,
  onReplyRulesChange,
  quotePolicy,
  onQuotePolicyChange,
  defaultVisibility = 'public',
  defaultReplyPolicy = 'everyone',
  defaultReplyRules,
  defaultQuotePolicy = 'everyone',
  isThreadMode,
  scheduleEnabled,
  editingScheduledId,
  scheduledAtLocal,
  onScheduledAtLocalChange,
  localTimeZoneLabel,
  scheduledTotalCount,
  onToggleSchedule,
  onDisableSchedule,
  onOpenScheduledQueue,
  onClearError,
}: ComposerPublishSettingsPopoverProps) {
  const panelRef = React.useRef<HTMLDivElement | null>(null);
  const visibilitySelectRef = React.useRef<HTMLSelectElement | null>(null);
  const closeButtonRef = React.useRef<HTMLButtonElement | null>(null);
  const [savingDefaults, setSavingDefaults] = React.useState(false);
  const [saveDefaultsNotice, setSaveDefaultsNotice] = React.useState<{
    tone: 'success' | 'error';
    text: string;
  } | null>(null);
  const [userLists, setUserLists] = React.useState<ReplyRuleUserListOption[]>(
    [],
  );
  const [userListsLoaded, setUserListsLoaded] = React.useState(false);
  const [userListsLoading, setUserListsLoading] = React.useState(false);
  const [userListsError, setUserListsError] = React.useState<string | null>(
    null,
  );

  const handleLoadUserLists = React.useCallback(() => {
    if (!userId || userListsLoaded || userListsLoading) return;
    setUserListsLoading(true);
    setUserListsError(null);
    void listUserLists()
      .then((res) => {
        setUserLists(
          (res.lists ?? []).map((item) => ({
            id: item.id,
            name: item.name,
            visibility: item.visibility,
            membersCount: item.membersCount,
          })),
        );
        setUserListsLoaded(true);
      })
      .catch((err) => {
        setUserListsError(
          err instanceof ApiError ? err.message : '加载用户列表失败',
        );
      })
      .finally(() => {
        setUserListsLoading(false);
      });
  }, [userId, userListsLoaded, userListsLoading]);

  React.useEffect(() => {
    if (!userId) {
      setUserLists([]);
      setUserListsLoaded(false);
    }
  }, [userId]);

  React.useEffect(() => {
    if (!open) {
      setSaveDefaultsNotice(null);
    }
  }, [open]);

  const closeAndRestoreFocus = React.useCallback(() => {
    onClose();
    window.requestAnimationFrame(() => {
      triggerRef.current?.focus();
    });
  }, [onClose, triggerRef]);

  React.useEffect(() => {
    if (!open) return;

    const focusTarget =
      !isQuotingFollowersOnly && !submitting
        ? visibilitySelectRef.current
        : closeButtonRef.current;
    focusTarget?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        closeAndRestoreFocus();
      }
    };

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (!target) return;
      if (panelRef.current?.contains(target)) return;
      if (triggerRef.current?.contains(target)) return;
      onClose();
    };

    window.addEventListener('keydown', handleKeyDown, true);
    document.addEventListener('pointerdown', handlePointerDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown, true);
      document.removeEventListener('pointerdown', handlePointerDown);
    };
  }, [
    open,
    onClose,
    closeAndRestoreFocus,
    triggerRef,
    isQuotingFollowersOnly,
    submitting,
  ]);

  if (!open) {
    return null;
  }

  const effectiveVisibility: PostVisibility = isQuotingFollowersOnly
    ? 'followers'
    : visibility;
  const visibilityOption = getPostVisibilityOption(effectiveVisibility);
  const differsFromAccountDefaults =
    Boolean(userId) &&
    ((!isQuotingFollowersOnly && visibility !== defaultVisibility) ||
      replyPolicy !== defaultReplyPolicy ||
      (replyRules !== undefined &&
        !areReplyRulesEqual(replyRules, defaultReplyRules)) ||
      quotePolicy !== defaultQuotePolicy);

  const handleSaveAsDefaults = async () => {
    if (!userId || savingDefaults) return;
    setSavingDefaults(true);
    setSaveDefaultsNotice(null);
    try {
      const payload: {
        defaultPostVisibility?: PostVisibility;
        defaultReplyPolicy: ReplyPolicy;
        defaultReplyRules?: ReplyRule[] | null;
        defaultQuotePolicy: QuotePolicy;
      } = {
        defaultReplyPolicy: replyPolicy,
        ...(replyRules !== undefined ? { defaultReplyRules: replyRules } : {}),
        defaultQuotePolicy: quotePolicy,
      };
      if (!isQuotingFollowersOnly) {
        payload.defaultPostVisibility = visibility;
      }
      const res = await updatePostingDefaults(payload);
      broadcastPostingDefaultsUpdated({
        userId,
        defaultPostVisibility: res.defaultPostVisibility,
        defaultReplyPolicy: res.defaultReplyPolicy,
        defaultReplyRules: res.defaultReplyRules,
        defaultQuotePolicy: res.defaultQuotePolicy,
        defaultSensitiveMedia: res.defaultSensitiveMedia,
      });
      setSaveDefaultsNotice({
        tone: 'success',
        text: '已保存为账号默认发帖策略',
      });
    } catch (err) {
      setSaveDefaultsNotice({
        tone: 'error',
        text:
          err instanceof ApiError
            ? err.message
            : '保存默认发帖策略失败，请稍后重试',
      });
    } finally {
      setSavingDefaults(false);
    }
  };

  return (
    <>
      {compact && (
        <div
          aria-hidden="true"
          onClick={onClose}
          className="fixed inset-0 z-40 bg-black/25 backdrop-blur-[1px] sm:hidden"
        />
      )}

      <div
        ref={panelRef}
        role="dialog"
        aria-modal="false"
        aria-label="发布设置"
        data-testid="composer-publish-settings-popover"
        className={cn(
          'rounded-2xl border border-line-subtle bg-surface p-3.5 text-ink-primary shadow-xl space-y-3.5',
          compact
            ? 'fixed inset-x-3 bottom-3 z-50 max-h-[78vh] overflow-y-auto sm:absolute sm:inset-auto sm:right-0 sm:top-full sm:z-30 sm:mt-2 sm:w-[360px] sm:max-w-[calc(100vw-2rem)] sm:max-h-[min(72vh,520px)]'
            : 'relative mt-2 w-full',
        )}
      >
        <div className="flex items-center justify-between gap-2 border-b border-line-subtle pb-2">
          <span className="text-xs font-semibold text-ink-primary">
            发布设置
          </span>
          <button
            ref={closeButtonRef}
            type="button"
            onClick={closeAndRestoreFocus}
            aria-label="关闭发布设置"
            data-testid="composer-publish-settings-close"
            className="inline-flex h-6 w-6 items-center justify-center rounded-full text-ink-muted transition hover:bg-surface-subtle hover:text-ink-primary focus:outline-none focus:ring-2 focus:ring-accent"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* 可见范围 */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-ink-secondary">
              可见范围
            </span>
            {isQuotingFollowersOnly && (
              <span className="inline-flex items-center gap-1 text-[10px] font-medium text-accent-text">
                <Lock className="h-2.5 w-2.5" />
                已锁定
              </span>
            )}
          </div>
          <label
            title={
              isQuotingFollowersOnly
                ? '引用仅关注者动态时，可见范围自动锁定为“仅关注者”'
                : visibilityOption.description
            }
            className={cn(
              'relative flex w-full items-center rounded-xl border bg-surface px-2.5 py-2 text-xs font-medium text-ink-primary transition focus-within:border-accent focus-within:ring-2 focus-within:ring-accent/20',
              effectiveVisibility === 'followers'
                ? 'border-accent/40 bg-accent-soft/40 text-accent-text'
                : effectiveVisibility === 'unlisted'
                  ? 'border-line-strong bg-surface-subtle text-ink-primary'
                  : 'border-line-subtle hover:bg-surface-subtle/60',
            )}
          >
            {effectiveVisibility === 'public' ? (
              <Globe className="mr-2 h-3.5 w-3.5 shrink-0 text-ink-secondary" />
            ) : effectiveVisibility === 'unlisted' ? (
              <EyeOff className="mr-2 h-3.5 w-3.5 shrink-0 text-ink-secondary" />
            ) : (
              <Users className="mr-2 h-3.5 w-3.5 shrink-0 text-accent" />
            )}
            <select
              ref={visibilitySelectRef}
              aria-label="可见范围"
              data-testid="composer-visibility-select"
              value={effectiveVisibility}
              onChange={(e) =>
                onVisibilityChange(e.target.value as PostVisibility)
              }
              disabled={submitting || isQuotingFollowersOnly}
              className="w-full cursor-pointer bg-transparent text-xs font-medium text-ink-primary focus:outline-none disabled:cursor-not-allowed disabled:opacity-70"
            >
              {POST_VISIBILITY_OPTIONS.map((opt) => (
                <option
                  key={opt.value}
                  value={opt.value}
                  disabled={isQuotingFollowersOnly && opt.value !== 'followers'}
                >
                  {opt.label}
                </option>
              ))}
            </select>
          </label>
          <p className="text-[11px] leading-relaxed text-ink-muted">
            {isQuotingFollowersOnly
              ? '引用仅关注者动态时，可见范围自动锁定为「仅关注者」'
              : visibilityOption.description}
          </p>
        </div>

        {/* 互动权限：评论 + 引用 */}
        <div className="space-y-2.5">
          <div className="space-y-1">
            <span className="block text-[11px] font-semibold text-ink-secondary">
              评论权限
            </span>
            <PostPolicySelectPill
              kind="reply"
              variant="field"
              value={replyPolicy}
              onChange={onReplyPolicyChange}
              replyRules={replyRules}
              onReplyRulesChange={onReplyRulesChange}
              userLists={userLists}
              userListsLoading={userListsLoading}
              userListsError={userListsError}
              onLoadUserLists={userId ? handleLoadUserLists : undefined}
              onRetryUserLists={userId ? handleLoadUserLists : undefined}
              disabled={submitting}
              testId="composer-reply-policy-select"
            />
          </div>

          <div className="space-y-1">
            <span className="block text-[11px] font-semibold text-ink-secondary">
              引用权限
            </span>
            <PostPolicySelectPill
              kind="quote"
              variant="field"
              value={quotePolicy}
              onChange={onQuotePolicyChange}
              disabled={submitting}
              testId="composer-quote-policy-select"
            />
          </div>
        </div>

        {/* 保存为账号默认发帖策略 */}
        {userId && (differsFromAccountDefaults || saveDefaultsNotice) && (
          <div className="space-y-1.5 border-t border-line-subtle pt-2.5">
            {differsFromAccountDefaults && (
              <button
                type="button"
                disabled={submitting || savingDefaults}
                data-testid="composer-save-posting-defaults-btn"
                onClick={() => void handleSaveAsDefaults()}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-info-border bg-accent-soft/60 px-3 py-1.5 text-[11px] font-semibold text-accent-text transition hover:bg-accent-soft disabled:pointer-events-none disabled:opacity-50"
              >
                {savingDefaults ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  <Check className="h-3 w-3" />
                )}
                <span>保存为默认发帖策略</span>
              </button>
            )}
            {saveDefaultsNotice && (
              <p
                role="status"
                data-testid="composer-save-posting-defaults-notice"
                className={cn(
                  'text-[11px]',
                  saveDefaultsNotice.tone === 'error'
                    ? 'text-danger-fg'
                    : 'text-accent-text',
                )}
              >
                {saveDefaultsNotice.text}
              </p>
            )}
          </div>
        )}

        {/* 定时发布 */}
        {userId && (
          <div className="space-y-2 border-t border-line-subtle pt-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-ink-secondary">
                定时发布
              </span>
              <button
                type="button"
                onClick={onToggleSchedule}
                disabled={submitting}
                title={
                  isThreadMode
                    ? '串联动态暂不支持定时发布'
                    : '预约在未来时间自动发布'
                }
                data-testid="composer-schedule-toggle-button"
                aria-pressed={scheduleEnabled}
                className={cn(
                  'inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50',
                  isThreadMode
                    ? 'border-line-subtle bg-surface-subtle text-ink-muted'
                    : scheduleEnabled
                      ? 'border-accent bg-accent-soft text-accent-text'
                      : 'border-line-subtle bg-surface text-ink-primary hover:bg-surface-subtle',
                )}
              >
                <Clock className="h-3 w-3" />
                <span>
                  {scheduleEnabled
                    ? editingScheduledId
                      ? '编辑预约中'
                      : '已开启定时'
                    : '开启定时发布'}
                </span>
              </button>
            </div>

            {isThreadMode && (
              <p className="text-[11px] text-ink-muted">
                串联动态暂不支持定时发布，如需预约请先切回单条动态。
              </p>
            )}

            {scheduleEnabled && !isThreadMode && (
              <div
                data-testid="composer-schedule-panel"
                className="space-y-2.5 rounded-xl border border-accent/30 bg-accent-soft/30 p-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-accent-text">
                    <CalendarClock className="h-3.5 w-3.5 shrink-0" />
                    <span>
                      {editingScheduledId ? '重新编辑定时动态' : '定时发布时间'}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenScheduledQueue();
                      }}
                      className="text-[11px] font-medium text-accent-text hover:underline"
                    >
                      管理定时队列
                      {scheduledTotalCount > 0
                        ? ` (${scheduledTotalCount})`
                        : ''}
                    </button>
                    <button
                      type="button"
                      data-testid="composer-schedule-disable-button"
                      onClick={onDisableSchedule}
                      className="text-[11px] font-medium text-ink-muted hover:text-ink-primary"
                    >
                      {editingScheduledId ? '退出定时编辑' : '改为立即发布'}
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {getSchedulePresets().map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      data-testid={`composer-schedule-preset-${preset.id}`}
                      onClick={() => {
                        onScheduledAtLocalChange(
                          toDateTimeLocalValue(preset.getDate()),
                        );
                        onClearError();
                      }}
                      className="rounded-full border border-line-subtle bg-surface px-2.5 py-1 text-[11px] font-medium text-ink-secondary transition hover:border-accent/50 hover:text-accent-text"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>

                <div className="space-y-1.5">
                  <input
                    type="datetime-local"
                    aria-label="选择定时发布日期和时间"
                    data-testid="composer-schedule-datetime-input"
                    value={scheduledAtLocal}
                    onChange={(e) => {
                      onScheduledAtLocalChange(e.target.value);
                      onClearError();
                    }}
                    className="w-full rounded-lg border border-line-subtle bg-surface px-2.5 py-1.5 text-xs text-ink-primary focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
                  />
                  <p className="text-[11px] text-ink-muted">
                    本地时区：{localTimeZoneLabel} · 需晚于当前时间至少 5
                    分钟，不超过未来 1 年
                  </p>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </>
  );
}
