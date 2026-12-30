import {
  formatPostSelfLabelsText,
  type PostLabelDisplayResolution,
} from '@shared/display-preferences';
import {
  AtSign,
  EyeOff,
  Languages,
  Loader2,
  Lock,
  UserCheck,
  Users,
} from 'lucide-react';
import * as React from 'react';
import { ContentWarningBanner } from '@/components/ContentWarningBanner';
import { LazySectionBoundary } from '@/components/LazyBoundaries';
import type { ShowToastFn } from '@/components/ui/toast';
import type {
  PollSummary,
  PostVisibility,
  ReplyPolicy,
  ReplyRuleItem,
} from '@/lib/api';
import type { RequireAuthHandler } from '@/lib/authPrompt';
import type { UsePostTranslationResult } from '@/lib/postTranslation';
import { getPostVisibilityOption } from '@/lib/postVisibility';
import { getReplyRulesSummary } from '@/lib/replyPolicy';
import { cn } from '@/lib/utils';

const loadPostPollCard = () => import('@/components/PostPollCard');

export const LazyPostPollCard = React.lazy(() =>
  loadPostPollCard().then((m) => ({ default: m.PostPollCard })),
);

export interface PostTranslateButtonProps {
  translation: Pick<
    UsePostTranslationResult,
    | 'isLoading'
    | 'isShowingTranslation'
    | 'buttonAriaLabel'
    | 'buttonLabel'
    | 'toggleTranslation'
  >;
  testId: string;
  className?: string;
}

export function PostTranslateButton({
  translation,
  testId,
  className,
}: PostTranslateButtonProps) {
  return (
    <button
      type="button"
      data-testid={testId}
      disabled={translation.isLoading}
      aria-pressed={translation.isShowingTranslation}
      aria-busy={translation.isLoading}
      aria-label={translation.buttonAriaLabel}
      onClick={(e) => {
        e.stopPropagation();
        void translation.toggleTranslation(e);
      }}
      className={cn(
        'inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:cursor-not-allowed disabled:opacity-60',
        translation.isShowingTranslation
          ? 'bg-accent-soft text-accent-text hover:bg-accent-soft/80'
          : 'bg-surface-muted text-accent-text hover:bg-accent-soft/70',
        className,
      )}
    >
      {translation.isLoading ? (
        <Loader2 className="h-3 w-3 shrink-0 animate-spin" />
      ) : (
        <Languages className="h-3 w-3 shrink-0" />
      )}
      <span>{translation.buttonLabel}</span>
    </button>
  );
}

export interface PostVisibilityBadgeProps {
  visibility: PostVisibility;
  testId: string;
  className?: string;
}

export function PostVisibilityBadge({
  visibility,
  testId,
  className,
}: PostVisibilityBadgeProps) {
  const option = getPostVisibilityOption(visibility);
  return (
    <span
      data-testid={testId}
      title={option.description}
      className={cn(
        'inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium',
        visibility === 'followers'
          ? 'bg-accent-soft text-accent-text'
          : 'bg-surface-muted text-ink-secondary',
        className,
      )}
    >
      {visibility === 'followers' ? (
        <Users className="h-3 w-3 shrink-0" />
      ) : (
        <EyeOff className="h-3 w-3 shrink-0" />
      )}
      <span>{option.badgeLabel}</span>
    </span>
  );
}

export interface PostReplyPolicyBadgeProps {
  replyPolicy: ReplyPolicy;
  replyRules?: readonly ReplyRuleItem[] | null;
  isAuthor?: boolean;
  testId: string;
  className?: string;
}

export function PostReplyPolicyBadge({
  replyPolicy,
  replyRules,
  isAuthor = false,
  testId,
  className,
}: PostReplyPolicyBadgeProps) {
  const summary = getReplyRulesSummary({
    replyPolicy,
    replyRules,
    isAuthor,
  });
  const isSingleFollowing =
    replyRules !== undefined
      ? Boolean(replyRules?.length === 1 && replyRules[0].type === 'following')
      : replyPolicy === 'following';
  const isSingleMentioned =
    replyRules !== undefined
      ? Boolean(replyRules?.length === 1 && replyRules[0].type === 'mentioned')
      : replyPolicy === 'mentioned';
  const isClosed = summary.mode === 'none';

  return (
    <span
      data-testid={testId}
      title={summary.disabledReason ?? summary.badgeLabel}
      className={cn(
        'inline-flex shrink-0 items-center gap-1 rounded-full bg-surface-muted px-2 py-0.5 text-[11px] font-medium text-ink-secondary',
        className,
      )}
    >
      {isClosed ? (
        <Lock className="h-3 w-3 shrink-0" />
      ) : isSingleFollowing ? (
        <UserCheck className="h-3 w-3 shrink-0" />
      ) : isSingleMentioned ? (
        <AtSign className="h-3 w-3 shrink-0" />
      ) : (
        <Users className="h-3 w-3 shrink-0" />
      )}
      <span>{summary.badgeLabel}</span>
    </span>
  );
}

export interface PostContentWarningGateProps {
  hasMutedWordWarning: boolean;
  mutedWordWarningText: string;
  mutedWordExpanded: boolean;
  onToggleMutedWord: () => void;
  hasContentWarning: boolean;
  contentWarning: string;
  contentWarningExpanded: boolean;
  onToggleContentWarning: () => void;
  labelDisplay?: PostLabelDisplayResolution;
  children?: React.ReactNode;
}

export function PostContentWarningGate({
  hasMutedWordWarning,
  mutedWordWarningText,
  mutedWordExpanded,
  onToggleMutedWord,
  hasContentWarning,
  contentWarning,
  contentWarningExpanded,
  onToggleContentWarning,
  labelDisplay,
  children,
}: PostContentWarningGateProps) {
  const showAfterMutedWord = !hasMutedWordWarning || mutedWordExpanded;
  const isHiddenByLabel = labelDisplay?.action === 'hide';
  const hasSelfLabelWarning = labelDisplay?.action === 'warn';
  const warnedLabelsText = hasSelfLabelWarning
    ? formatPostSelfLabelsText(labelDisplay.warnedLabels)
    : '';
  const hiddenLabelsText = isHiddenByLabel
    ? formatPostSelfLabelsText(labelDisplay.hiddenLabels)
    : '';
  const shouldShowWarningBanner =
    !isHiddenByLabel && (hasContentWarning || hasSelfLabelWarning);
  const bannerLabel =
    hasSelfLabelWarning && hasContentWarning
      ? '内容标签与警告：'
      : hasSelfLabelWarning
        ? '内容标签警告：'
        : '内容警告：';
  const bannerWarning =
    hasSelfLabelWarning && hasContentWarning
      ? `${warnedLabelsText} · ${contentWarning}`
      : hasSelfLabelWarning
        ? `含「${warnedLabelsText}」内容`
        : contentWarning;
  const showContent =
    showAfterMutedWord &&
    !isHiddenByLabel &&
    (!shouldShowWarningBanner || contentWarningExpanded);

  return (
    <>
      {hasMutedWordWarning && (
        <ContentWarningBanner
          label="屏蔽词折叠："
          warning={mutedWordWarningText}
          expanded={mutedWordExpanded}
          onToggle={onToggleMutedWord}
          bannerTestId="muted-word-warning-banner"
          textTestId="muted-word-warning-text"
          toggleTestId="muted-word-warning-toggle"
        />
      )}

      {showAfterMutedWord && isHiddenByLabel && (
        <div
          data-testid="post-label-hidden-card"
          data-hidden-labels={labelDisplay.hiddenLabels.join(',')}
          className="flex items-center gap-2 rounded-xl border border-line-subtle bg-surface-subtle/80 px-3 py-2.5 text-xs text-ink-muted"
        >
          <EyeOff aria-hidden="true" className="h-4 w-4 shrink-0" />
          <span className="min-w-0 flex-1 leading-relaxed">
            已按你的标签偏好隐藏（{hiddenLabelsText || '敏感标签'}），可在「设置
            → 显示偏好」中调整。
          </span>
        </div>
      )}

      {showAfterMutedWord && shouldShowWarningBanner && (
        <ContentWarningBanner
          label={bannerLabel}
          warning={bannerWarning}
          expanded={contentWarningExpanded}
          onToggle={onToggleContentWarning}
        />
      )}

      {showContent && children}
    </>
  );
}

export interface PostPollSectionProps {
  postId: string;
  poll: PollSummary;
  isAuthenticated: boolean;
  description: string;
  onRequireAuth?: RequireAuthHandler;
  onPollUpdated?: (postId: string, poll: PollSummary) => void;
  onToast?: ShowToastFn;
}

export function PostPollSection({
  postId,
  poll,
  isAuthenticated,
  description,
  onRequireAuth,
  onPollUpdated,
  onToast,
}: PostPollSectionProps) {
  return (
    <LazySectionBoundary
      resetKeys={[postId, poll.id]}
      title="投票卡片加载失败"
      description={description}
      fallback={
        <div
          aria-hidden="true"
          className="h-32 animate-pulse rounded-2xl border border-line-subtle bg-surface-subtle"
        />
      }
    >
      <LazyPostPollCard
        postId={postId}
        poll={poll}
        isAuthenticated={isAuthenticated}
        onRequireAuth={onRequireAuth}
        onPollUpdated={onPollUpdated}
        onToast={onToast}
      />
    </LazySectionBoundary>
  );
}
