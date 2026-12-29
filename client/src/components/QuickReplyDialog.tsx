import { AlertTriangle, ExternalLink, MessageCircle } from 'lucide-react';
import * as React from 'react';
import { AvatarBadge } from '@/components/AvatarBadge';
import { OfficialBadge } from '@/components/OfficialBadge';
import { CommentComposer } from '@/components/post-detail/CommentComposer';
import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import type { PostItem } from '@/lib/api';
import { ApiError } from '@/lib/apiClient';
import { addComment } from '@/lib/feedApi';
import { cn } from '@/lib/utils';

export interface QuickReplyDialogProps {
  post: PostItem | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onOpenPostDetail: (postId: string) => void;
  onOptimisticReplyStart?: (post: PostItem) => number;
  onOptimisticReplyRollback?: (postId: string, previousCount: number) => void;
  onReplySucceeded?: (post: PostItem) => void;
}

export function QuickReplyDialog({
  post,
  open,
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

  React.useEffect(() => {
    void post?.id;
    if (isDialogOpen) {
      setSubmitError(null);
      setFocusRequestId((prev) => prev + 1);
    } else {
      setSubmitError(null);
    }
  }, [isDialogOpen, post?.id]);

  const handleOpenDetail = React.useCallback(() => {
    if (!post || submitting) return;
    const targetId = post.id;
    onOpenChange(false);
    onOpenPostDetail(targetId);
  }, [onOpenChange, onOpenPostDetail, post, submitting]);

  const handleSubmitComment = React.useCallback(
    async (text: string): Promise<boolean> => {
      if (!post || submitting) return false;
      setSubmitting(true);
      setSubmitError(null);

      const previousCount = onOptimisticReplyStart
        ? onOptimisticReplyStart(post)
        : post.commentsCount;

      try {
        await addComment(post.id, text);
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

  return (
    <Dialog open={isDialogOpen} onOpenChange={onOpenChange}>
      <DialogContent
        data-testid="quick-reply-dialog"
        mobileLayout="top"
        className="sm:max-w-lg"
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          commentTextareaRef.current?.focus();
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
                <div className="flex items-center gap-1.5">
                  <span className="truncate text-xs font-bold text-ink-primary">
                    {post.author.nickname}
                  </span>
                  {post.author.isOfficial && (
                    <OfficialBadge label={post.author.officialBadge} />
                  )}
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
              textareaRef={commentTextareaRef}
              focusRequestId={focusRequestId}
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
                onClick={() => onOpenChange(false)}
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
  );
}
