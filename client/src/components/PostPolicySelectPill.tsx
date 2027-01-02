import {
  AtSign,
  Globe,
  ListFilter,
  Loader2,
  Lock,
  Quote,
  SlidersHorizontal,
  UserCheck,
  Users,
} from 'lucide-react';
import * as React from 'react';
import type { QuotePolicy, ReplyPolicy, ReplyRule } from '@/lib/api';
import { QUOTE_POLICY_OPTIONS } from '@/lib/quotePolicy';
import {
  deriveReplyPolicyFromRules,
  getReplyPolicySelectValue,
  getReplyRulesSummary,
  legacyPolicyToReplyRules,
  MAX_REPLY_LIST_RULES,
  REPLY_POLICY_OPTIONS,
} from '@/lib/replyPolicy';
import { cn } from '@/lib/utils';

type PostPolicySelectVariant = 'pill' | 'field';

export interface ReplyRuleUserListOption {
  id: string;
  name: string;
  visibility?: string;
  membersCount?: number;
}

interface PostPolicySelectBaseProps {
  disabled?: boolean;
  testId: string;
  ariaLabel?: string;
  variant?: PostPolicySelectVariant;
  className?: string;
}

export type PostPolicySelectPillProps =
  | (PostPolicySelectBaseProps & {
      kind: 'reply';
      value: ReplyPolicy;
      onChange: (next: ReplyPolicy) => void;
      replyRules?: ReplyRule[] | null;
      onReplyRulesChange?: (
        nextRules: ReplyRule[] | null,
        derivedPolicy: ReplyPolicy,
      ) => void;
      userLists?: readonly ReplyRuleUserListOption[];
      userListsLoading?: boolean;
      userListsError?: string | null;
      onLoadUserLists?: () => void;
      onRetryUserLists?: () => void;
    })
  | (PostPolicySelectBaseProps & {
      kind: 'quote';
      value: QuotePolicy;
      onChange: (next: QuotePolicy) => void;
    });

function getLabelToneClassName(
  props: PostPolicySelectPillProps,
  variant: PostPolicySelectVariant,
  selectValue: string,
): string {
  if (props.kind === 'reply') {
    if (variant === 'pill') {
      return 'border-line-subtle';
    }
    if (selectValue === 'none') {
      return 'border-warning-border bg-warning-bg/50 text-warning-fg';
    }
    if (selectValue !== 'everyone') {
      return 'border-accent/40 bg-accent-soft/40 text-accent-text';
    }
    return 'border-line-subtle hover:bg-surface-subtle/60';
  }

  if (variant === 'pill') {
    if (props.value === 'followers') {
      return 'border-accent/40 bg-accent-soft/50 text-accent-text';
    }
    if (props.value === 'nobody') {
      return 'border-warning-border bg-warning-bg/60 text-warning-fg';
    }
    return 'border-line-subtle';
  }

  if (props.value === 'followers') {
    return 'border-accent/40 bg-accent-soft/40 text-accent-text';
  }
  if (props.value === 'nobody') {
    return 'border-warning-border bg-warning-bg/50 text-warning-fg';
  }
  return 'border-line-subtle hover:bg-surface-subtle/60';
}

function renderPolicyIcon(
  props: PostPolicySelectPillProps,
  selectValue: string,
) {
  if (props.kind === 'reply') {
    if (selectValue === 'everyone') {
      return (
        <Globe className="mr-1.5 h-3.5 w-3.5 shrink-0 text-ink-secondary" />
      );
    }
    if (selectValue === 'following') {
      return <UserCheck className="mr-1.5 h-3.5 w-3.5 shrink-0 text-accent" />;
    }
    if (selectValue === 'mentioned') {
      return <AtSign className="mr-1.5 h-3.5 w-3.5 shrink-0 text-accent" />;
    }
    if (selectValue === 'custom') {
      return (
        <SlidersHorizontal className="mr-1.5 h-3.5 w-3.5 shrink-0 text-accent" />
      );
    }
    return <Lock className="mr-1.5 h-3.5 w-3.5 shrink-0 text-warning-fg" />;
  }

  if (props.value === 'everyone') {
    return <Quote className="mr-1.5 h-3.5 w-3.5 shrink-0 text-ink-secondary" />;
  }
  if (props.value === 'followers') {
    return <Users className="mr-1.5 h-3.5 w-3.5 shrink-0 text-accent" />;
  }
  return <Lock className="mr-1.5 h-3.5 w-3.5 shrink-0 text-warning-fg" />;
}

export function PostPolicySelectPill(props: PostPolicySelectPillProps) {
  const { disabled = false, testId, variant = 'pill', className } = props;
  const ariaLabel =
    props.ariaLabel ?? (props.kind === 'reply' ? '评论权限' : '引用权限');

  const composableEnabled =
    props.kind === 'reply' && Boolean(props.onReplyRulesChange);

  const effectiveReplyRules: ReplyRule[] | null =
    props.kind === 'reply'
      ? props.replyRules !== undefined
        ? props.replyRules
        : legacyPolicyToReplyRules(props.value)
      : null;

  const selectValue =
    props.kind === 'reply'
      ? composableEnabled
        ? getReplyPolicySelectValue(props.value, effectiveReplyRules)
        : props.value
      : props.value;

  const [customExpanded, setCustomExpanded] = React.useState(
    () => selectValue === 'custom',
  );

  React.useEffect(() => {
    if (selectValue === 'custom') {
      setCustomExpanded(true);
    }
  }, [selectValue]);

  const onLoadUserLists =
    props.kind === 'reply' ? props.onLoadUserLists : undefined;
  const userListsError =
    props.kind === 'reply' ? props.userListsError : undefined;

  React.useEffect(() => {
    if (
      composableEnabled &&
      customExpanded &&
      onLoadUserLists &&
      !userListsError
    ) {
      onLoadUserLists();
    }
  }, [composableEnabled, customExpanded, onLoadUserLists, userListsError]);

  const labelBaseClassName =
    variant === 'field'
      ? 'relative flex w-full items-center rounded-xl border bg-surface px-2.5 py-2 text-xs font-medium text-ink-primary transition focus-within:border-accent focus-within:ring-2 focus-within:ring-accent/20'
      : 'relative inline-flex shrink-0 items-center rounded-full border bg-surface pl-2.5 pr-2 py-1.5 text-xs font-medium text-ink-primary transition hover:bg-surface-subtle focus-within:border-accent focus-within:ring-2 focus-within:ring-accent/20';

  const selectClassName =
    variant === 'field'
      ? 'w-full cursor-pointer bg-transparent text-xs font-medium text-ink-primary focus:outline-none disabled:cursor-not-allowed disabled:opacity-50'
      : 'cursor-pointer bg-transparent pr-1 text-xs font-medium text-ink-primary focus:outline-none disabled:cursor-not-allowed disabled:opacity-50';

  if (props.kind === 'quote' || !composableEnabled) {
    const options =
      props.kind === 'reply' ? REPLY_POLICY_OPTIONS : QUOTE_POLICY_OPTIONS;
    return (
      <label
        className={cn(
          labelBaseClassName,
          getLabelToneClassName(props, variant, selectValue),
          className,
        )}
      >
        {renderPolicyIcon(props, selectValue)}
        <select
          aria-label={ariaLabel}
          data-testid={testId}
          value={props.value}
          onChange={(e) => {
            if (props.kind === 'reply') {
              props.onChange(e.target.value as ReplyPolicy);
            } else {
              props.onChange(e.target.value as QuotePolicy);
            }
          }}
          disabled={disabled}
          className={selectClassName}
        >
          {options.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      </label>
    );
  }

  const activeRules = effectiveReplyRules ?? [];
  const hasFollowers = activeRules.some((r) => r.type === 'followers');
  const hasFollowing = activeRules.some((r) => r.type === 'following');
  const hasMentioned = activeRules.some((r) => r.type === 'mentioned');
  const selectedListIds = activeRules
    .filter((r): r is { type: 'list'; listId: string } => r.type === 'list')
    .map((r) => r.listId);
  const selectedListSet = new Set(selectedListIds);
  const listLimitReached = selectedListIds.length >= MAX_REPLY_LIST_RULES;

  const commitRules = (nextRules: ReplyRule[] | null) => {
    const derived = deriveReplyPolicyFromRules(nextRules);
    props.onReplyRulesChange?.(nextRules, derived);
  };

  const handleSelectChange = (nextVal: string) => {
    if (nextVal === 'everyone') {
      setCustomExpanded(false);
      commitRules(null);
      return;
    }
    if (nextVal === 'none') {
      setCustomExpanded(false);
      commitRules([]);
      return;
    }
    if (nextVal === 'following') {
      setCustomExpanded(false);
      commitRules([{ type: 'following' }]);
      return;
    }
    if (nextVal === 'mentioned') {
      setCustomExpanded(false);
      commitRules([{ type: 'mentioned' }]);
      return;
    }
    if (nextVal === 'custom') {
      setCustomExpanded(true);
      props.onLoadUserLists?.();
      if (effectiveReplyRules === null || effectiveReplyRules.length === 0) {
        commitRules([{ type: 'followers' }]);
      }
    }
  };

  const toggleSimpleRule = (
    ruleType: 'followers' | 'following' | 'mentioned',
  ) => {
    const base = effectiveReplyRules ?? [];
    const exists = base.some((r) => r.type === ruleType);
    const next = exists
      ? base.filter((r) => r.type !== ruleType)
      : [...base, { type: ruleType } as ReplyRule];
    commitRules(next);
  };

  const toggleListRule = (listId: string) => {
    const base = effectiveReplyRules ?? [];
    const exists = base.some((r) => r.type === 'list' && r.listId === listId);
    if (!exists && listLimitReached) {
      return;
    }
    const next = exists
      ? base.filter((r) => !(r.type === 'list' && r.listId === listId))
      : [...base, { type: 'list', listId } as ReplyRule];
    commitRules(next);
  };

  const summary = getReplyRulesSummary({
    replyPolicy: props.value,
    replyRules: effectiveReplyRules,
    isAuthor: true,
  });

  const userLists = props.userLists ?? [];
  const existingListIdSet = new Set(userLists.map((list) => list.id));
  const missingSelectedListIds = selectedListIds.filter(
    (id) => !existingListIdSet.has(id),
  );
  const retryUserLists = props.onRetryUserLists ?? props.onLoadUserLists;

  return (
    <div className={cn('space-y-2', variant === 'field' ? 'w-full' : '')}>
      <div className="flex flex-wrap items-center gap-1.5">
        <label
          className={cn(
            labelBaseClassName,
            variant === 'field' ? 'flex-1 min-w-0' : '',
            getLabelToneClassName(props, variant, selectValue),
            className,
          )}
        >
          {renderPolicyIcon(props, selectValue)}
          <select
            aria-label={ariaLabel}
            data-testid={testId}
            value={selectValue}
            onChange={(e) => handleSelectChange(e.target.value)}
            disabled={disabled}
            className={selectClassName}
          >
            {REPLY_POLICY_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
            <option value="custom">自定义组合</option>
          </select>
        </label>

        <button
          type="button"
          disabled={disabled}
          aria-expanded={customExpanded}
          data-testid={`${testId}-custom-toggle`}
          onClick={() => {
            const nextOpen = !customExpanded;
            setCustomExpanded(nextOpen);
            if (nextOpen) {
              props.onLoadUserLists?.();
            }
          }}
          className={cn(
            'inline-flex shrink-0 items-center gap-1 rounded-xl border px-2.5 py-2 text-[11px] font-medium transition disabled:pointer-events-none disabled:opacity-50',
            customExpanded || selectValue === 'custom'
              ? 'border-accent/40 bg-accent-soft/50 text-accent-text'
              : 'border-line-subtle bg-surface text-ink-secondary hover:bg-surface-subtle hover:text-ink-primary',
          )}
        >
          <ListFilter className="h-3 w-3" />
          <span>{customExpanded ? '收起组合' : '组合规则'}</span>
        </button>
      </div>

      {customExpanded && (
        <fieldset
          data-testid={`${testId}-custom-panel`}
          disabled={disabled}
          className="space-y-2.5 rounded-xl border border-line-subtle bg-surface-subtle/50 p-2.5 text-xs"
        >
          <legend className="sr-only">
            自定义可评论人群（满足任一即可评论）
          </legend>

          {/* Quick mode switcher: 所有人 / 关闭评论 / 自定义组合 */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              data-testid={`${testId}-mode-everyone`}
              aria-pressed={effectiveReplyRules === null}
              onClick={() => {
                setCustomExpanded(false);
                commitRules(null);
              }}
              className={cn(
                'rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition',
                effectiveReplyRules === null
                  ? 'border-accent bg-accent-soft text-accent-text'
                  : 'border-line-subtle bg-surface text-ink-secondary hover:bg-surface-subtle',
              )}
            >
              所有人
            </button>
            <button
              type="button"
              data-testid={`${testId}-mode-none`}
              aria-pressed={
                effectiveReplyRules !== null && effectiveReplyRules.length === 0
              }
              onClick={() => {
                commitRules([]);
              }}
              className={cn(
                'rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition',
                effectiveReplyRules !== null && effectiveReplyRules.length === 0
                  ? 'border-warning-border bg-warning-bg text-warning-fg'
                  : 'border-line-subtle bg-surface text-ink-secondary hover:bg-surface-subtle',
              )}
            >
              关闭评论
            </button>
            <span className="text-[10px] text-ink-muted">
              以下选项可多选，满足任一条件即可评论
            </span>
          </div>

          <div className="space-y-1.5">
            <label className="flex cursor-pointer items-center gap-2 rounded-lg px-1.5 py-1 hover:bg-surface">
              <input
                type="checkbox"
                data-testid={`${testId}-rule-followers`}
                checked={hasFollowers}
                onChange={() => toggleSimpleRule('followers')}
                className="h-3.5 w-3.5 rounded border-line-strong text-accent focus:ring-accent"
              />
              <span className="font-medium text-ink-primary">我的粉丝</span>
              <span className="text-[11px] text-ink-muted">关注你的用户</span>
            </label>

            <label className="flex cursor-pointer items-center gap-2 rounded-lg px-1.5 py-1 hover:bg-surface">
              <input
                type="checkbox"
                data-testid={`${testId}-rule-following`}
                checked={hasFollowing}
                onChange={() => toggleSimpleRule('following')}
                className="h-3.5 w-3.5 rounded border-line-strong text-accent focus:ring-accent"
              />
              <span className="font-medium text-ink-primary">我关注的人</span>
              <span className="text-[11px] text-ink-muted">你已关注的用户</span>
            </label>

            <label className="flex cursor-pointer items-center gap-2 rounded-lg px-1.5 py-1 hover:bg-surface">
              <input
                type="checkbox"
                data-testid={`${testId}-rule-mentioned`}
                checked={hasMentioned}
                onChange={() => toggleSimpleRule('mentioned')}
                className="h-3.5 w-3.5 rounded border-line-strong text-accent focus:ring-accent"
              />
              <span className="font-medium text-ink-primary">被提及的人</span>
              <span className="text-[11px] text-ink-muted">
                正文中 @ 的用户
              </span>
            </label>
          </div>

          <div className="space-y-1.5 border-t border-line-subtle pt-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-ink-secondary">
                指定用户列表
              </span>
              <span className="text-[10px] text-ink-muted">
                已选 {selectedListIds.length}/{MAX_REPLY_LIST_RULES}
              </span>
            </div>

            {props.userListsLoading ? (
              <div className="flex items-center gap-1.5 py-1.5 text-[11px] text-ink-muted">
                <Loader2 className="h-3 w-3 animate-spin" />
                <span>正在加载你的用户列表…</span>
              </div>
            ) : props.userListsError ? (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-danger-border/60 bg-danger-bg/50 px-2 py-1.5 text-[11px] text-danger-fg">
                <span>{props.userListsError}</span>
                {retryUserLists && (
                  <button
                    type="button"
                    data-testid={`${testId}-retry-user-lists`}
                    disabled={disabled}
                    onClick={() => retryUserLists()}
                    className="shrink-0 rounded-md border border-danger-border bg-surface px-2 py-0.5 text-[11px] font-medium text-danger-fg transition hover:bg-surface-subtle disabled:pointer-events-none disabled:opacity-50"
                  >
                    重试
                  </button>
                )}
              </div>
            ) : userLists.length === 0 &&
              missingSelectedListIds.length === 0 ? (
              <p className="text-[11px] text-ink-muted">
                暂无自有用户列表，可在「列表」页面创建后在此勾选。
              </p>
            ) : (
              <div className="max-h-32 space-y-1 overflow-y-auto pr-0.5">
                {missingSelectedListIds.map((listId) => (
                  <label
                    key={`missing-${listId}`}
                    data-testid={`${testId}-missing-list-${listId}`}
                    className="flex cursor-pointer items-center justify-between gap-2 rounded-lg border border-warning-border/70 bg-warning-bg/60 px-1.5 py-1 text-warning-fg transition hover:bg-warning-bg"
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <input
                        type="checkbox"
                        data-testid={`${testId}-rule-list-${listId}`}
                        checked={true}
                        onChange={() => toggleListRule(listId)}
                        className="h-3.5 w-3.5 shrink-0 rounded border-warning-border text-warning-fg focus:ring-warning-border"
                      />
                      <span className="truncate font-medium">
                        已删除列表（已失效，请取消勾选）
                      </span>
                    </span>
                    <span className="shrink-0 text-[10px] font-medium">
                      已失效
                    </span>
                  </label>
                ))}
                {userLists.map((list) => {
                  const checked = selectedListSet.has(list.id);
                  const isPrivate = (list.visibility ?? 'private') !== 'public';
                  const itemDisabled = !checked && listLimitReached;
                  return (
                    <label
                      key={list.id}
                      className={cn(
                        'flex items-center justify-between gap-2 rounded-lg px-1.5 py-1',
                        itemDisabled
                          ? 'cursor-not-allowed opacity-50'
                          : 'cursor-pointer hover:bg-surface',
                      )}
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <input
                          type="checkbox"
                          data-testid={`${testId}-rule-list-${list.id}`}
                          checked={checked}
                          disabled={itemDisabled}
                          onChange={() => toggleListRule(list.id)}
                          className="h-3.5 w-3.5 shrink-0 rounded border-line-strong text-accent focus:ring-accent"
                        />
                        <span className="truncate font-medium text-ink-primary">
                          {list.name}
                        </span>
                      </span>
                      <span className="shrink-0 text-[10px] text-ink-muted">
                        {isPrivate ? '私密' : '公开'}
                        {typeof list.membersCount === 'number'
                          ? ` · ${list.membersCount}人`
                          : ''}
                      </span>
                    </label>
                  );
                })}
              </div>
            )}
            <p className="text-[10px] leading-relaxed text-ink-muted">
              私密列表名称仅作者本人可见，对其他用户仅展示「指定列表成员」。
            </p>
          </div>

          <div
            data-testid={`${testId}-custom-summary`}
            className="rounded-lg bg-surface px-2 py-1 text-[11px] font-medium text-ink-secondary"
          >
            当前规则：{summary.composerLabel}
          </div>
        </fieldset>
      )}
    </div>
  );
}
