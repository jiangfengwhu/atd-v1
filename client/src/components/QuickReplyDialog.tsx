import { AlertTriangle, ExternalLink, MessageCircle } from 'lucide-react';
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

  React.useEffect(() => {
    void post?.id;
    setDiscardConfirmOpen(false);
    setPendingCloseAction(null);
    setDirtyState(INITIAL_COMMENT_COMPOSER_DIRTY_STATE);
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

  const trimmedContentWarning = (post?.contentWarning ?? '').trim();
  const thumbnailUrl = post?.images?.[0]?.url || post?.imageUrl || null;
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

                  {trimmedContentWarning && (
                    <div
                      data-testid="quick-reply-cw-summary"
                      className="mt-1 inline-flex max-w-full items-center gap-1 rounded-md border border-warning-border/60 bg-warning-bg px-2 py-0.5 text-[11px] font-medium text-warning-fg"
                    >
                      <AlertTriangle
                        className="h-3 w-3 shrink-0"
                        aria-hidden="true"
                      />
                      <span className="truncate">
                        内容警告：{trimmedContentWarning}
                      </span>
                    </div>
                  )}

                  {post.content.trim().length > 0 && (
                    <p className="mt-1 line-clamp-3 whitespace-pre-wrap break-words text-xs leading-relaxed text-ink-secondary">
                      {post.content}
                    </p>
                  )}
                </div>

                {thumbnailUrl && (
                  <img
                    src={thumbnailUrl}
                    alt="动态缩略图"
                    className={cn(
                      'h-12 w-12 shrink-0 rounded-lg border border-line-subtle object-cover',
                      post.isSensitive && 'blur-sm',
                    )}
                  />
                )}
              </div>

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
