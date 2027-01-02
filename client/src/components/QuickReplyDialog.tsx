import {
  formatPostSelfLabelsText,
  getPostSelfLabelDefinition,
  type LabelPreferenceAction,
  type MediaDisplayMode,
  type PostSelfLabel,
  resolvePostLabelDisplay,
  shouldBlurMediaWithSelfLabels,
} from '@shared/display-preferences';
import {
  AlertTriangle,
  ExternalLink,
  Eye,
  EyeOff,
  MessageCircle,
} from 'lucide-react';
import * as React from 'react';
import { AvatarBadge } from '@/components/AvatarBadge';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { CommentComposer } from '@/components/post-detail/CommentComposer';
import { UserIdentityBadges } from '@/components/UserIdentityBadges';
import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import type { PostImageItem, PostItem } from '@/lib/api';
import { ApiError } from '@/lib/apiClient';
import { useDisplayPreferences } from '@/lib/displayPreferences';
import { addComment } from '@/lib/feedApi';
import {
  buildAddCommentOptions,
  buildQuickReplyDiscardCopy,
  type CommentComposerDirtyState,
  INITIAL_COMMENT_COMPOSER_DIRTY_STATE,
  type QuickReplyCloseAction,
  resolveQuickReplyCloseDecision,
} from '@/lib/quickReplyGuard';
import { cn } from '@/lib/utils';

export interface QuickReplyPostPreviewProps {
  post: PostItem;
  expanded: boolean;
  onToggleExpanded: () => void;
  labelPreferences?: Partial<
    Record<PostSelfLabel, LabelPreferenceAction>
  > | null;
  mediaDisplayMode?: MediaDisplayMode;
  alwaysExpandCw?: boolean;
}

export function QuickReplyPostPreview({
  post,
  expanded,
  onToggleExpanded,
  labelPreferences,
  mediaDisplayMode,
  alwaysExpandCw,
}: QuickReplyPostPreviewProps) {
  const displayPrefs = useDisplayPreferences();
  const effectiveLabelPreferences =
    labelPreferences ?? displayPrefs.labelPreferences;
  const effectiveMediaDisplayMode =
    mediaDisplayMode ?? displayPrefs.mediaDisplayMode;
  const effectiveAlwaysExpandCw = alwaysExpandCw ?? displayPrefs.alwaysExpandCw;

  const trimmedContentWarning = (post.contentWarning ?? '').trim();
  const thumbnailUrl = post.images?.[0]?.url || post.imageUrl || null;
  const labelDisplay = resolvePostLabelDisplay(
    post.selfLabels,
    effectiveLabelPreferences,
  );
  const isHiddenByLabel = labelDisplay.action === 'hide';
  const hasSelfLabelWarning = labelDisplay.action === 'warn';
  const hasFreeTextWarning = trimmedContentWarning.length > 0;
  const hasWarningBanner =
    !isHiddenByLabel && (hasFreeTextWarning || hasSelfLabelWarning);
  const warnedLabelsText = hasSelfLabelWarning
    ? labelDisplay.warnedLabels
        .map((label) => getPostSelfLabelDefinition(label).label)
        .join('、')
    : '';
  const hiddenLabelsText = isHiddenByLabel
    ? formatPostSelfLabelsText(labelDisplay.hiddenLabels) || '敏感标签'
    : '';
  const shouldCollapseByWarning =
    hasWarningBanner && (hasSelfLabelWarning || !effectiveAlwaysExpandCw);
  const isPreviewCollapsed = shouldCollapseByWarning && !expanded;
  const blurredByMediaPrefs = shouldBlurMediaWithSelfLabels({
    isSensitive: Boolean(post.isSensitive),
    selfLabels: post.selfLabels,
    mediaDisplayMode: effectiveMediaDisplayMode,
    labelPreferences: effectiveLabelPreferences,
  });
  const shouldBlurThumbnail =
    Boolean(thumbnailUrl) &&
    !isHiddenByLabel &&
    (isPreviewCollapsed ||
      (blurredByMediaPrefs &&
        (!expanded || effectiveMediaDisplayMode === 'hide_all')));
  const warningBannerTitle = hasFreeTextWarning ? '内容警告：' : '内容提示：';
  const warningBannerBody = hasFreeTextWarning
    ? trimmedContentWarning
    : warnedLabelsText;

  return (
    <div
      data-testid="quick-reply-post-preview"
      className="flex items-start gap-3 rounded-2xl border border-line-subtle bg-surface-subtle p-3"
    >
      <AvatarBadge
        nickname={post.author.nickname}
        seed={post.author.avatarSeed}
        avatarUrl={post.author.avatarUrl}
        size="sm"
        className="mt-0.5 shrink-0"
      />
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 items-center gap-1.5">
          <span className="min-w-0 truncate text-xs font-bold text-ink-primary">
            {post.author.nickname}
          </span>
          <UserIdentityBadges
            isOfficial={post.author.isOfficial}
            officialBadge={post.author.officialBadge}
            isBot={post.author.isBot}
            size="sm"
          />
        </div>

        {isHiddenByLabel ? (
          <div
            data-testid="quick-reply-label-hidden"
            data-hidden-labels={labelDisplay.hiddenLabels.join(',')}
            className="mt-1.5 flex items-center gap-1.5 rounded-lg border border-line-subtle bg-surface-muted/70 px-2.5 py-1.5 text-xs text-ink-muted"
          >
            <EyeOff className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="min-w-0 flex-1">
              已按你的标签偏好隐藏原动态预览（{hiddenLabelsText}）
            </span>
          </div>
        ) : (
          <>
            {hasWarningBanner && (
              <div
                data-testid="quick-reply-cw-summary"
                className="mt-1.5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-warning-border/60 bg-warning-bg px-2.5 py-1 text-[11px] font-medium text-warning-fg"
              >
                <span className="inline-flex min-w-0 flex-1 items-center gap-1">
                  <AlertTriangle
                    className="h-3 w-3 shrink-0"
                    aria-hidden="true"
                  />
                  <span className="truncate">
                    <span className="font-semibold">{warningBannerTitle}</span>
                    <span className="text-ink-primary">
                      {warningBannerBody}
                    </span>
                  </span>
                </span>
                {shouldCollapseByWarning && (
                  <button
                    type="button"
                    data-testid="quick-reply-preview-toggle"
                    aria-expanded={!isPreviewCollapsed}
                    onClick={onToggleExpanded}
                    className="inline-flex shrink-0 items-center gap-1 rounded-full border border-warning-border bg-surface px-2 py-0.5 text-[11px] font-semibold text-ink-primary shadow-sm transition-colors hover:bg-surface-muted"
                  >
                    {isPreviewCollapsed ? (
                      <>
                        <Eye
                          className="h-3 w-3 text-warning-fg"
                          aria-hidden="true"
                        />
                        <span>展开查看</span>
                      </>
                    ) : (
                      <>
                        <EyeOff
                          className="h-3 w-3 text-ink-secondary"
                          aria-hidden="true"
                        />
                        <span>收起</span>
                      </>
                    )}
                  </button>
                )}
              </div>
            )}

            {!isPreviewCollapsed && post.content.trim().length > 0 && (
              <p
                data-testid="quick-reply-post-content"
                className="mt-1 line-clamp-3 whitespace-pre-wrap break-words text-xs leading-relaxed text-ink-secondary"
              >
                {post.content}
              </p>
            )}
          </>
        )}
      </div>

      {thumbnailUrl && !isHiddenByLabel && (
        <div
          data-testid="quick-reply-post-thumbnail"
          data-sensitive-blurred={shouldBlurThumbnail ? 'true' : 'false'}
          className="relative h-12 w-12 shrink-0 overflow-hidden rounded-lg border border-line-subtle bg-surface-muted"
        >
          <img
            src={thumbnailUrl}
            alt={shouldBlurThumbnail ? '已模糊的动态缩略图' : '动态缩略图'}
            className={cn(
              'h-full w-full object-cover',
              shouldBlurThumbnail && 'scale-110 blur-md',
            )}
          />
          {shouldBlurThumbnail && (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/35 text-white"
            >
              <EyeOff className="h-3.5 w-3.5" />
            </span>
          )}
        </div>
      )}
    </div>
  );
}

export interface QuickReplyDialogProps {
  post: PostItem | null;
  open: boolean;
  requireAltText?: boolean;
  onOpenChange: (open: boolean) => void;
  onOpenPostDetail: (postId: string) => void;
  onOptimisticReplyStart?: (post: PostItem) => number;
  onOptimisticReplyRollback?: (postId: string, previousCount: number) => void;
  onReplySucceeded?: (post: PostItem) => void;
}

export function QuickReplyDialog({
  post,
  open,
  requireAltText = false,
  onOpenChange,
  onOpenPostDetail,
  onOptimisticReplyStart,
  onOptimisticReplyRollback,
  onReplySucceeded,
}: QuickReplyDialogProps) {
  const isDialogOpen = open && Boolean(post);
  const commentTextareaRef = React.useRef<HTMLTextAreaElement | null>(null);
  const [focusRequestId, setFocusRequestId] = React.useState(0);
  const [submitting, setSubmitting] = React.useState(false);
  const [submitError, setSubmitError] = React.useState<string | null>(null);
  const [dirtyState, setDirtyState] = React.useState<CommentComposerDirtyState>(
    INITIAL_COMMENT_COMPOSER_DIRTY_STATE,
  );
  const [discardConfirmOpen, setDiscardConfirmOpen] = React.useState(false);
  const [pendingCloseAction, setPendingCloseAction] =
    React.useState<QuickReplyCloseAction | null>(null);
  const [previewExpanded, setPreviewExpanded] = React.useState(false);

  React.useEffect(() => {
    void post?.id;
    setDiscardConfirmOpen(false);
    setPendingCloseAction(null);
    setDirtyState(INITIAL_COMMENT_COMPOSER_DIRTY_STATE);
    setPreviewExpanded(false);
    if (isDialogOpen) {
      setSubmitError(null);
      setFocusRequestId((prev) => prev + 1);
    } else {
      setSubmitError(null);
    }
  }, [isDialogOpen, post?.id]);

  const requestClose = React.useCallback(
    (action: QuickReplyCloseAction) => {
      const decision = resolveQuickReplyCloseDecision({
        submitting,
        discardConfirmOpen,
        isDirty: dirtyState.isDirty,
      });
      if (decision === 'block') return;
      if (decision === 'confirm') {
        setPendingCloseAction(action);
        setDiscardConfirmOpen(true);
        return;
      }
      if (action === 'open-detail') {
        if (!post) return;
        const targetId = post.id;
        onOpenChange(false);
        onOpenPostDetail(targetId);
        return;
      }
      onOpenChange(false);
    },
    [
      dirtyState.isDirty,
      discardConfirmOpen,
      onOpenChange,
      onOpenPostDetail,
      post,
      submitting,
    ],
  );

  const handleDialogOpenChange = React.useCallback(
    (nextOpen: boolean) => {
      if (!nextOpen) {
        requestClose('close');
        return;
      }
      onOpenChange(true);
    },
    [onOpenChange, requestClose],
  );

  const handleOpenDetail = React.useCallback(() => {
    if (!post) return;
    requestClose('open-detail');
  }, [post, requestClose]);

  const handleConfirmDiscard = React.useCallback(() => {
    const action = pendingCloseAction ?? 'close';
    const targetId = post?.id ?? null;
    setDiscardConfirmOpen(false);
    setPendingCloseAction(null);
    setDirtyState(INITIAL_COMMENT_COMPOSER_DIRTY_STATE);
    onOpenChange(false);
    if (action === 'open-detail' && targetId) {
      onOpenPostDetail(targetId);
    }
  }, [onOpenChange, onOpenPostDetail, pendingCloseAction, post?.id]);

  const handleSubmitComment = React.useCallback(
    async (text: string, images?: PostImageItem[]): Promise<boolean> => {
      if (!post || submitting) return false;
      const addCommentOptions = buildAddCommentOptions(images);
      if (!text.trim() && !addCommentOptions) return false;

      setSubmitting(true);
      setSubmitError(null);

      const previousCount = onOptimisticReplyStart
        ? onOptimisticReplyStart(post)
        : post.commentsCount;

      try {
        await addComment(post.id, text, addCommentOptions);
        setDiscardConfirmOpen(false);
        setPendingCloseAction(null);
        setDirtyState(INITIAL_COMMENT_COMPOSER_DIRTY_STATE);
        onReplySucceeded?.(post);
        onOpenChange(false);
        return true;
      } catch (err) {
        onOptimisticReplyRollback?.(post.id, previousCount);
        setSubmitError(
          err instanceof ApiError ? err.message : '发表评论失败，请稍后重试',
        );
        return false;
      } finally {
        setSubmitting(false);
      }
    },
    [
      onOpenChange,
      onOptimisticReplyRollback,
      onOptimisticReplyStart,
      onReplySucceeded,
      post,
      submitting,
    ],
  );

  const discardCopy = buildQuickReplyDiscardCopy(
    dirtyState,
    pendingCloseAction ?? 'close',
  );

  return (
    <>
      <Dialog open={isDialogOpen} onOpenChange={handleDialogOpenChange}>
        <DialogContent
          data-testid="quick-reply-dialog"
          hideClose={submitting}
          mobileLayout="top"
          className="sm:max-w-lg"
          onOpenAutoFocus={(e) => {
            e.preventDefault();
            commentTextareaRef.current?.focus();
          }}
          onPointerDownOutside={(event) => {
            const decision = resolveQuickReplyCloseDecision({
              submitting,
              discardConfirmOpen,
              isDirty: dirtyState.isDirty,
            });
            if (decision === 'block') {
              event.preventDefault();
              return;
            }
            if (decision === 'confirm') {
              event.preventDefault();
              setPendingCloseAction('close');
              setDiscardConfirmOpen(true);
            }
          }}
          onEscapeKeyDown={(event) => {
            const decision = resolveQuickReplyCloseDecision({
              submitting,
              discardConfirmOpen,
              isDirty: dirtyState.isDirty,
            });
            if (decision === 'block') {
              event.preventDefault();
              return;
            }
            if (decision === 'confirm') {
              event.preventDefault();
              setPendingCloseAction('close');
              setDiscardConfirmOpen(true);
            }
          }}
        >
          <DialogHeader className="pr-8">
            <DialogTitle className="flex items-center gap-2">
              <MessageCircle
                className="h-5 w-5 text-accent-text"
                aria-hidden="true"
              />
              <span>快速回复</span>
            </DialogTitle>
            <DialogDescription>
              {post
                ? `回复 @${post.author.nickname} 的动态，发送后将停留在当前时间线位置`
                : '在当前时间线原地发表评论'}
            </DialogDescription>
          </DialogHeader>

          {post && (
            <div className="mt-4 space-y-4">
              {/* Target Post Preview Card */}
              <QuickReplyPostPreview
                post={post}
                expanded={previewExpanded}
                onToggleExpanded={() => setPreviewExpanded((prev) => !prev)}
              />

              {submitError && (
                <Banner variant="danger" data-testid="quick-reply-error">
                  {submitError}
                </Banner>
              )}

              <CommentComposer
                submitting={submitting}
                placeholder={`回复 ${post.author.nickname}...`}
                requireAltText={requireAltText}
                textareaRef={commentTextareaRef}
                focusRequestId={focusRequestId}
                onDirtyStateChange={setDirtyState}
                onSubmitComment={handleSubmitComment}
              />

              <div className="flex items-center justify-between gap-2 pt-0.5">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  data-testid="quick-reply-open-detail"
                  onClick={handleOpenDetail}
                  disabled={submitting}
                  className="h-8 gap-1.5 px-2.5 text-xs text-ink-secondary hover:text-accent-text"
                >
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>查看完整详情</span>
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => requestClose('close')}
                  disabled={submitting}
                  className="h-8 rounded-full px-3.5 text-xs"
                >
                  取消
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={discardConfirmOpen}
        onOpenChange={(nextOpen) => {
          setDiscardConfirmOpen(nextOpen);
          if (!nextOpen) {
            setPendingCloseAction(null);
          }
        }}
        testId="quick-reply-discard-dialog"
        title={discardCopy.title}
        description={discardCopy.description}
        cancelLabel="继续编辑"
        confirmLabel={discardCopy.confirmLabel}
        variant="destructive"
        onConfirm={handleConfirmDiscard}
      />
    </>
  );
}
