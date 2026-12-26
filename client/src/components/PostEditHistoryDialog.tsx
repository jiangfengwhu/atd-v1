import {
  Clock,
  FileDiff,
  FileText,
  Hash,
  History,
  Loader2,
  RefreshCw,
} from 'lucide-react';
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
import { computeTagDiff, computeTextDiff } from '@/lib/textDiff';
import { cn, formatRelativeTime } from '@/lib/utils';

export interface PostEditHistoryDialogProps {
  open: boolean;
  postId: string | null;
  onOpenChange: (open: boolean) => void;
}

type HistoryViewMode = 'diff' | 'plain';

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
  const [currentContent, setCurrentContent] = React.useState<string | null>(
    null,
  );
  const [currentTags, setCurrentTags] = React.useState<string[]>([]);
  const [contentWarning, setContentWarning] = React.useState('');
  const [isSensitive, setIsSensitive] = React.useState(false);
  const [viewMode, setViewMode] = React.useState<HistoryViewMode>('diff');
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
          setCurrentContent(
            typeof res.currentContent === 'string' ? res.currentContent : null,
          );
          setCurrentTags(Array.isArray(res.currentTags) ? res.currentTags : []);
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
        className="max-w-xl p-6 max-h-dvh-85"
      >
        <div className="space-y-4">
          <DialogHeader className="space-y-2 pr-10">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <DialogTitle className="flex items-center gap-2">
                <History className="h-4 w-4 text-accent-text" />
                编辑历史
              </DialogTitle>
              {history.length > 0 && (
                <fieldset
                  aria-label="历史展示模式"
                  className="inline-flex items-center rounded-xl border border-line-subtle bg-surface-subtle p-0.5 text-xs"
                >
                  <button
                    type="button"
                    data-testid="post-edit-history-mode-diff"
                    aria-pressed={viewMode === 'diff'}
                    onClick={() => setViewMode('diff')}
                    className={cn(
                      'inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-medium transition-colors',
                      viewMode === 'diff'
                        ? 'bg-surface text-ink-primary shadow-sm'
                        : 'text-ink-muted hover:text-ink-primary',
                    )}
                  >
                    <FileDiff className="h-3.5 w-3.5" />
                    差异对比
                  </button>
                  <button
                    type="button"
                    data-testid="post-edit-history-mode-plain"
                    aria-pressed={viewMode === 'plain'}
                    onClick={() => setViewMode('plain')}
                    className={cn(
                      'inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-medium transition-colors',
                      viewMode === 'plain'
                        ? 'bg-surface text-ink-primary shadow-sm'
                        : 'text-ink-muted hover:text-ink-primary',
                    )}
                  >
                    <FileText className="h-3.5 w-3.5" />
                    纯文本快照
                  </button>
                </fieldset>
              )}
            </div>
            <DialogDescription>
              {viewMode === 'diff'
                ? '按时间倒序对比相邻版本与当前版本的文字增删和话题标签变化。'
                : '按时间倒序展示历次修订前的正文、配图与话题标签快照。'}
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
                const versionNumber = history.length - idx;
                const nextContent =
                  idx === 0 ? currentContent : history[idx - 1].previousContent;
                const nextTags =
                  idx === 0 ? currentTags : history[idx - 1].previousTags;
                const canCompare = viewMode === 'diff' && nextContent !== null;
                const textDiff = canCompare
                  ? computeTextDiff(item.previousContent, nextContent)
                  : null;
                const tagDiff = canCompare
                  ? computeTagDiff(item.previousTags, nextTags)
                  : null;
                const compareTargetLabel =
                  idx === 0 ? '对比当前版本' : `对比版本 #${versionNumber + 1}`;

                return (
                  <li
                    key={item.id}
                    data-testid="post-edit-history-item"
                    className="rounded-2xl border border-line-subtle bg-surface-subtle p-4 space-y-2.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex flex-wrap items-center gap-2 min-w-0">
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
                          修订前版本 #{versionNumber}
                        </span>
                        {canCompare && (
                          <span className="rounded-full bg-accent-soft px-2 py-0.5 text-[11px] font-medium text-accent-text">
                            {compareTargetLabel}
                          </span>
                        )}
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
                        {canCompare && textDiff ? (
                          <div className="space-y-1.5">
                            {textDiff.mode === 'line' && (
                              <p className="text-[11px] text-ink-muted">
                                长文已自动切换为按行差异对比
                              </p>
                            )}
                            {textDiff.mode === 'plain' && (
                              <p className="text-[11px] text-ink-muted">
                                文本过长，已自动降级为纯文本快照展示
                              </p>
                            )}
                            <p
                              data-testid="post-edit-history-diff"
                              className="whitespace-pre-wrap text-sm leading-relaxed text-ink-primary break-words"
                            >
                              {textDiff.mode === 'plain'
                                ? item.previousContent
                                : textDiff.segments.map((seg, segIdx) => {
                                    const segKey = `${item.id}-${segIdx}-${seg.kind}`;
                                    if (seg.kind === 'delete') {
                                      return (
                                        <del
                                          key={segKey}
                                          className="rounded bg-danger-bg px-0.5 text-danger-fg line-through decoration-danger-fg/70"
                                        >
                                          {seg.text}
                                        </del>
                                      );
                                    }
                                    if (seg.kind === 'insert') {
                                      return (
                                        <ins
                                          key={segKey}
                                          className="rounded bg-success-bg px-0.5 text-success-fg no-underline"
                                        >
                                          {seg.text}
                                        </ins>
                                      );
                                    }
                                    return <span key={segKey}>{seg.text}</span>;
                                  })}
                            </p>
                            {!textDiff.hasChanges && (
                              <p className="text-[11px] text-ink-muted">
                                本次修订正文内容无变化
                              </p>
                            )}
                          </div>
                        ) : (
                          <p
                            data-testid="post-edit-history-plain"
                            className="whitespace-pre-wrap text-sm leading-relaxed text-ink-primary break-words"
                          >
                            {item.previousContent}
                          </p>
                        )}

                        {previousImages.length > 0 && (
                          <PostImagesGrid
                            images={previousImages}
                            fallbackAlt="历史版本配图"
                            variant="card"
                            isSensitive={isSensitive}
                          />
                        )}

                        {canCompare && tagDiff
                          ? (tagDiff.unchanged.length > 0 ||
                              tagDiff.removed.length > 0 ||
                              tagDiff.added.length > 0) && (
                              <div
                                data-testid="post-edit-history-tag-diff"
                                className="flex flex-wrap gap-1.5 pt-0.5"
                              >
                                {tagDiff.unchanged.map((tag) => (
                                  <span
                                    key={`same-${tag}`}
                                    className="inline-flex items-center gap-0.5 rounded-full border border-line-subtle bg-surface px-2 py-0.5 text-[11px] font-medium text-accent-text"
                                  >
                                    <Hash className="h-2.5 w-2.5" />
                                    {tag}
                                  </span>
                                ))}
                                {tagDiff.removed.map((tag) => (
                                  <span
                                    key={`del-${tag}`}
                                    data-testid="post-edit-history-tag-removed"
                                    className="inline-flex items-center gap-0.5 rounded-full border border-danger-border bg-danger-bg px-2 py-0.5 text-[11px] font-medium text-danger-fg line-through"
                                  >
                                    <span>-</span>
                                    <Hash className="h-2.5 w-2.5" />
                                    {tag}
                                  </span>
                                ))}
                                {tagDiff.added.map((tag) => (
                                  <span
                                    key={`add-${tag}`}
                                    data-testid="post-edit-history-tag-added"
                                    className="inline-flex items-center gap-0.5 rounded-full border border-success-border bg-success-bg px-2 py-0.5 text-[11px] font-medium text-success-fg"
                                  >
                                    <span>+</span>
                                    <Hash className="h-2.5 w-2.5" />
                                    {tag}
                                  </span>
                                ))}
                              </div>
                            )
                          : item.previousTags.length > 0 && (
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
