import { Clock, Hash, History, Loader2, RefreshCw } from 'lucide-react';
import * as React from 'react';
import { AvatarBadge } from '@/components/AvatarBadge';
import { ContentWarningBanner } from '@/components/ContentWarningBanner';
import {
  normalizePostImages,
  PostImagesGrid,
} from '@/components/PostImagesGrid';
import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { ApiError, api, type PostEditHistoryItem } from '@/lib/api';
import { formatRelativeTime } from '@/lib/utils';

export interface PostEditHistoryDialogProps {
  open: boolean;
  postId: string | null;
  onOpenChange: (open: boolean) => void;
}

function formatFullTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function PostEditHistoryDialog({
  open,
  postId,
  onOpenChange,
}: PostEditHistoryDialogProps) {
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [history, setHistory] = React.useState<PostEditHistoryItem[]>([]);
  const [contentWarning, setContentWarning] = React.useState('');
  const [isSensitive, setIsSensitive] = React.useState(false);
  const [expandedHistoryIds, setExpandedHistoryIds] = React.useState<
    Set<string>
  >(() => new Set());
  const [retryCount, setRetryCount] = React.useState(0);

  React.useEffect(() => {
    void retryCount;
    if (!open || !postId) {
      setExpandedHistoryIds(new Set());
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);
    setExpandedHistoryIds(new Set());

    api
      .getPostHistory(postId)
      .then((res) => {
        if (!cancelled) {
          setHistory(res.history);
          setContentWarning((res.contentWarning ?? '').trim());
          setIsSensitive(Boolean(res.isSensitive));
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(
            err instanceof ApiError ? err.message : '加载编辑历史失败，请重试',
          );
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [open, postId, retryCount]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        data-testid="post-edit-history-dialog"
        className="max-w-xl p-6 max-h-[85vh] overflow-y-auto"
      >
        <div className="space-y-4">
          <DialogHeader className="space-y-1 pr-6">
            <DialogTitle className="flex items-center gap-2">
              <History className="h-4 w-4 text-accent-text" />
              编辑历史
            </DialogTitle>
            <DialogDescription>
              按时间倒序展示历次修订前的正文、配图与话题标签快照。
            </DialogDescription>
          </DialogHeader>

          {loading ? (
            <div className="flex flex-col items-center justify-center gap-2 py-12 text-xs text-ink-muted">
              <Loader2 className="h-5 w-5 animate-spin text-accent" />
              <span>正在加载编辑历史...</span>
            </div>
          ) : error ? (
            <Banner
              variant="danger"
              role="alert"
              className="flex items-center justify-between gap-3"
            >
              <span>{error}</span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                data-testid="post-edit-history-retry"
                onClick={() => setRetryCount((c) => c + 1)}
                className="h-7 shrink-0 gap-1 border-danger-border bg-surface px-2.5 text-xs text-danger-fg hover:bg-danger-bg"
              >
                <RefreshCw className="h-3 w-3" />
                重试
              </Button>
            </Banner>
          ) : history.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-line-strong bg-surface-subtle py-10 text-center text-xs text-ink-muted">
              暂无历史修订记录
            </div>
          ) : (
            <ol className="space-y-3">
              {history.map((item, idx) => {
                const previousImages = normalizePostImages({
                  images: item.previousImages,
                  imageUrl: item.previousImageUrl,
                });
                const hasContentWarning = contentWarning.length > 0;
                const isExpanded = expandedHistoryIds.has(item.id);
                return (
                  <li
                    key={item.id}
                    data-testid="post-edit-history-item"
                    className="rounded-2xl border border-line-subtle bg-surface-subtle p-4 space-y-2.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2 min-w-0">
                        <AvatarBadge
                          nickname={item.editor.nickname}
                          seed={item.editor.avatarSeed}
                          avatarUrl={item.editor.avatarUrl}
                          size="sm"
                        />
                        <span className="truncate font-semibold text-ink-primary">
                          {item.editor.nickname}
                        </span>
                        <span className="rounded-full bg-surface px-2 py-0.5 text-[11px] font-medium text-ink-muted border border-line-subtle">
                          修订前版本 #{history.length - idx}
                        </span>
                      </div>
                      <time
                        dateTime={item.editedAt}
                        title={formatFullTimestamp(item.editedAt)}
                        className="inline-flex items-center gap-1 text-[11px] text-ink-muted shrink-0"
                      >
                        <Clock className="h-3 w-3" />
                        <span>{formatRelativeTime(item.editedAt)}</span>
                        <span className="hidden sm:inline">
                          ({formatFullTimestamp(item.editedAt)})
                        </span>
                      </time>
                    </div>

                    {hasContentWarning && (
                      <ContentWarningBanner
                        warning={contentWarning}
                        expanded={isExpanded}
                        onToggle={() =>
                          setExpandedHistoryIds((prev) => {
                            const next = new Set(prev);
                            if (next.has(item.id)) {
                              next.delete(item.id);
                            } else {
                              next.add(item.id);
                            }
                            return next;
                          })
                        }
                      />
                    )}

                    {(!hasContentWarning || isExpanded) && (
                      <>
                        <p className="whitespace-pre-wrap text-sm leading-relaxed text-ink-primary break-words">
                          {item.previousContent}
                        </p>

                        {previousImages.length > 0 && (
                          <PostImagesGrid
                            images={previousImages}
                            fallbackAlt="历史版本配图"
                            variant="card"
                            isSensitive={isSensitive}
                          />
                        )}

                        {item.previousTags.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 pt-0.5">
                            {item.previousTags.map((tag) => (
                              <span
                                key={tag}
                                className="inline-flex items-center gap-0.5 rounded-full border border-line-subtle bg-surface px-2 py-0.5 text-[11px] font-medium text-accent-text"
                              >
                                <Hash className="h-2.5 w-2.5" />
                                {tag}
                              </span>
                            ))}
                          </div>
                        )}
                      </>
                    )}
                  </li>
                );
              })}
            </ol>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
