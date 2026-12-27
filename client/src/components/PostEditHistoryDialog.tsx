import {
  imageFocusToObjectPosition,
  imageFocusToPercent,
  type PostImageFocus,
} from '@shared/image-focus';
import {
  Clock,
  Eye,
  EyeOff,
  FileDiff,
  FileText,
  Hash,
  History,
  Image as ImageIcon,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import * as React from 'react';
import { AvatarBadge } from '@/components/AvatarBadge';
import { ContentWarningBanner } from '@/components/ContentWarningBanner';
import { LazyDialogBoundary } from '@/components/LazyBoundaries';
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
import type { PostEditHistoryItem, PostImageItem } from '@/lib/api';
import { ApiError } from '@/lib/apiClient';
import { getPostHistory } from '@/lib/feedApi';
import {
  computeImageDiff,
  computeTagDiff,
  computeTextDiff,
  type ImageDiffEntry,
  type ImageDiffResult,
} from '@/lib/textDiff';
import { cn, formatRelativeTime } from '@/lib/utils';

const ImageLightboxDialog = React.lazy(() =>
  import('@/components/ImageLightboxDialog').then((m) => ({
    default: m.ImageLightboxDialog,
  })),
);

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

function formatFocusPercent(focus?: PostImageFocus | null): string {
  const { xPercent, yPercent } = imageFocusToPercent(focus);
  return `${Math.round(xPercent)}%, ${Math.round(yPercent)}%`;
}

export function formatImageDiffSummary(imageDiff: ImageDiffResult): string {
  if (!imageDiff.hasChanges) {
    return `配图无变化（共 ${imageDiff.entries.length} 张）`;
  }
  const parts: string[] = [];
  if (imageDiff.added.length > 0) {
    parts.push(`新增 ${imageDiff.added.length} 张`);
  }
  if (imageDiff.removed.length > 0) {
    parts.push(`移除 ${imageDiff.removed.length} 张`);
  }
  if (imageDiff.metadataChanged.length > 0) {
    const anyAlt = imageDiff.metadataChanged.some((item) => item.altChanged);
    const anyFocus = imageDiff.metadataChanged.some(
      (item) => item.focusChanged,
    );
    if (anyAlt && anyFocus) {
      parts.push(`更新 ${imageDiff.metadataChanged.length} 张图片说明/焦点`);
    } else if (anyAlt) {
      parts.push(`更新 ${imageDiff.metadataChanged.length} 张图片说明`);
    } else {
      parts.push(`调整 ${imageDiff.metadataChanged.length} 张裁剪焦点`);
    }
  }
  if (imageDiff.reordered.length > 0) {
    parts.push('调整配图顺序');
  }
  return `配图变更：${parts.join('、')}`;
}

export function getNoTextChangeNotice(options: {
  hasImageChanges: boolean;
  hasTagChanges: boolean;
}): string {
  if (options.hasImageChanges && options.hasTagChanges) {
    return '本次修订正文内容无变化，已修改配图和话题标签';
  }
  if (options.hasImageChanges) {
    return '本次修订正文内容无变化，已修改配图';
  }
  if (options.hasTagChanges) {
    return '本次修订正文内容无变化，已修改话题标签';
  }
  return '本次修订正文内容无变化';
}

function getImageDiffBadgeMeta(entry: ImageDiffEntry): {
  label: string;
  badgeClass: string;
  cardClass: string;
} {
  switch (entry.status) {
    case 'added':
      return {
        label: '新增',
        badgeClass: 'border-success-border bg-success-bg text-success-fg',
        cardClass: 'border-success-border bg-success-bg/20',
      };
    case 'removed':
      return {
        label: '移除',
        badgeClass: 'border-danger-border bg-danger-bg text-danger-fg',
        cardClass: 'border-danger-border bg-danger-bg/20',
      };
    case 'metadataChanged': {
      const label =
        entry.altChanged && entry.focusChanged
          ? '说明与焦点已改'
          : entry.altChanged
            ? '说明已改'
            : '焦点已改';
      return {
        label,
        badgeClass: 'border-accent/40 bg-accent-soft text-accent-text',
        cardClass: 'border-accent/40 bg-accent-soft/20',
      };
    }
    case 'reordered':
      return {
        label: '顺位调整',
        badgeClass: 'border-accent/35 bg-accent-soft/70 text-accent-text',
        cardClass: 'border-accent/35 bg-surface',
      };
    default:
      return {
        label: '未变',
        badgeClass: 'border-line-subtle bg-surface-subtle text-ink-muted',
        cardClass: 'border-line-subtle bg-surface',
      };
  }
}

export interface PostEditHistoryImageDiffProps {
  imageDiff: ImageDiffResult;
  isSensitive?: boolean;
  sensitiveRevealed?: boolean;
  onRevealSensitive?: () => void;
  onHideSensitive?: () => void;
  onOpenLightbox?: (
    images: PostImageItem[],
    index: number,
    triggerEl: HTMLElement | null,
  ) => void;
}

export function PostEditHistoryImageDiff({
  imageDiff,
  isSensitive = false,
  sensitiveRevealed = false,
  onRevealSensitive,
  onHideSensitive,
  onOpenLightbox,
}: PostEditHistoryImageDiffProps) {
  if (imageDiff.entries.length === 0) {
    return null;
  }

  const isBlurred = Boolean(isSensitive) && !sensitiveRevealed;
  const lightboxImages: PostImageItem[] = imageDiff.entries.map((entry) => {
    const img = entry.next ?? entry.previous;
    return {
      url: entry.url,
      alt: img?.alt ?? '',
      ...(img?.focus ? { focus: img.focus } : {}),
    };
  });

  return (
    <div
      data-testid="post-edit-history-image-diff"
      className="space-y-2 rounded-xl border border-line-subtle bg-surface p-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <span
          data-testid="post-edit-history-image-diff-summary"
          className={cn(
            'inline-flex items-center gap-1.5 font-medium',
            imageDiff.hasChanges ? 'text-ink-primary' : 'text-ink-muted',
          )}
        >
          <ImageIcon className="h-3.5 w-3.5 text-accent-text" />
          <span>{formatImageDiffSummary(imageDiff)}</span>
        </span>
        {isSensitive && sensitiveRevealed && onHideSensitive && (
          <button
            type="button"
            data-testid="sensitive-media-hide-btn"
            onClick={onHideSensitive}
            className="inline-flex items-center gap-1 rounded-full border border-line-subtle bg-surface-subtle px-2 py-0.5 text-[11px] font-medium text-ink-secondary transition hover:bg-surface-muted hover:text-ink-primary"
          >
            <Eye className="h-3 w-3" />
            <span>重新隐藏</span>
          </button>
        )}
      </div>

      <div className="relative">
        <div
          className={cn(
            'grid gap-2',
            imageDiff.entries.length === 1
              ? 'grid-cols-1'
              : 'grid-cols-1 sm:grid-cols-2',
          )}
        >
          {imageDiff.entries.map((entry, entryIdx) => {
            const displayImage = entry.next ?? entry.previous;
            if (!displayImage) return null;
            const meta = getImageDiffBadgeMeta(entry);
            const altAttr = displayImage.alt || '历史配图差异';
            const isRemoved = entry.status === 'removed';

            return (
              <div
                key={`${entry.url}-${entry.status}-${entry.next?.index ?? 'none'}-${entry.previous?.index ?? 'none'}`}
                data-testid="post-edit-history-image-diff-item"
                data-diff-status={entry.status}
                className={cn(
                  'overflow-hidden rounded-xl border transition-colors',
                  meta.cardClass,
                )}
              >
                <div className="relative aspect-[16/10] w-full overflow-hidden bg-surface-muted">
                  <button
                    type="button"
                    tabIndex={isBlurred ? -1 : undefined}
                    aria-hidden={isBlurred || undefined}
                    aria-label={`放大查看第 ${entryIdx + 1} 张配图（${meta.label}）`}
                    onClick={(e) => {
                      if (isBlurred) return;
                      onOpenLightbox?.(
                        lightboxImages,
                        entryIdx,
                        e.currentTarget,
                      );
                    }}
                    className={cn(
                      'block h-full w-full text-left focus:outline-none focus:ring-2 focus:ring-inset focus:ring-accent',
                      isBlurred ? 'pointer-events-none' : 'cursor-zoom-in',
                    )}
                  >
                    <img
                      src={entry.url}
                      alt={altAttr}
                      loading="lazy"
                      decoding="async"
                      referrerPolicy="no-referrer"
                      style={{
                        objectPosition: imageFocusToObjectPosition(
                          displayImage.focus,
                        ),
                      }}
                      className={cn(
                        'h-full w-full object-cover transition-all duration-200',
                        isBlurred
                          ? 'scale-105 blur-2xl'
                          : isRemoved
                            ? 'opacity-65 grayscale-[40%]'
                            : 'hover:scale-[1.01]',
                      )}
                    />
                  </button>

                  {!isBlurred && (
                    <div className="pointer-events-none absolute left-2 top-2 flex flex-wrap items-center gap-1">
                      <span
                        data-testid="post-edit-history-image-diff-badge"
                        className={cn(
                          'inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold shadow-sm backdrop-blur-sm',
                          meta.badgeClass,
                          isRemoved && 'line-through',
                        )}
                      >
                        {meta.label}
                      </span>
                      {entry.status === 'metadataChanged' &&
                        entry.reordered && (
                          <span className="inline-flex items-center rounded-full border border-accent/35 bg-surface/90 px-2 py-0.5 text-[11px] font-medium text-accent-text shadow-sm backdrop-blur-sm">
                            顺位调整
                          </span>
                        )}
                    </div>
                  )}
                </div>

                {!isBlurred &&
                  (entry.altChanged ||
                    entry.focusChanged ||
                    entry.reordered ||
                    ((entry.status === 'added' || entry.status === 'removed') &&
                      Boolean(displayImage.alt))) && (
                    <div className="space-y-1 border-t border-line-subtle/70 px-2.5 py-2 text-[11px] leading-snug">
                      {entry.altChanged && (
                        <div
                          data-testid="post-edit-history-image-alt-diff"
                          className="space-y-0.5"
                        >
                          <p className="text-danger-fg break-words">
                            <span className="font-medium">原说明：</span>
                            <span
                              className={cn(
                                entry.previous?.alt ? 'line-through' : '',
                              )}
                            >
                              {entry.previous?.alt || '（无）'}
                            </span>
                          </p>
                          <p className="text-success-fg break-words">
                            <span className="font-medium">新说明：</span>
                            <span>{entry.next?.alt || '（已清空）'}</span>
                          </p>
                        </div>
                      )}
                      {entry.focusChanged && (
                        <p
                          data-testid="post-edit-history-image-focus-diff"
                          className="text-ink-secondary"
                        >
                          <span className="font-medium text-ink-primary">
                            裁剪焦点：
                          </span>
                          <span>
                            {formatFocusPercent(entry.previous?.focus)} →{' '}
                            {formatFocusPercent(entry.next?.focus)}
                          </span>
                        </p>
                      )}
                      {entry.reordered &&
                        entry.previous !== undefined &&
                        entry.next !== undefined && (
                          <p
                            data-testid="post-edit-history-image-order-diff"
                            className="text-ink-secondary"
                          >
                            <span className="font-medium text-ink-primary">
                              顺位：
                            </span>
                            <span>
                              第 {entry.previous.index + 1} 张 → 第{' '}
                              {entry.next.index + 1} 张
                            </span>
                          </p>
                        )}
                      {!entry.altChanged &&
                        (entry.status === 'added' ||
                          entry.status === 'removed') &&
                        displayImage.alt && (
                          <p className="truncate text-ink-muted">
                            说明：{displayImage.alt}
                          </p>
                        )}
                    </div>
                  )}
              </div>
            );
          })}
        </div>

        {isBlurred && (
          <div
            data-testid="sensitive-media-overlay"
            className="absolute inset-0 z-20 flex items-center justify-center rounded-xl bg-black/55 backdrop-blur-xl"
          >
            <button
              type="button"
              data-testid="sensitive-media-reveal-btn"
              aria-expanded={false}
              aria-label="敏感内容，点击查看图片差异"
              onClick={onRevealSensitive}
              className="flex h-full w-full items-center justify-center p-4 text-center focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white/80"
            >
              <span className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-black/75 px-4 py-2 text-xs font-semibold text-white shadow-lg backdrop-blur-md transition hover:bg-black/90">
                <EyeOff className="h-4 w-4 shrink-0" />
                <span>敏感内容，点击查看</span>
              </span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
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
  const [currentImages, setCurrentImages] = React.useState<
    PostImageItem[] | null
  >(null);
  const [contentWarning, setContentWarning] = React.useState('');
  const [isSensitive, setIsSensitive] = React.useState(false);
  const [viewMode, setViewMode] = React.useState<HistoryViewMode>('diff');
  const [expandedHistoryIds, setExpandedHistoryIds] = React.useState<
    Set<string>
  >(() => new Set());
  const [revealedSensitiveHistoryIds, setRevealedSensitiveHistoryIds] =
    React.useState<Set<string>>(() => new Set());
  const [lightboxState, setLightboxState] = React.useState<{
    images: PostImageItem[];
    index: number;
  } | null>(null);
  const lightboxTriggerRef = React.useRef<HTMLElement | null>(null);
  const [retryCount, setRetryCount] = React.useState(0);

  React.useEffect(() => {
    void retryCount;
    if (!open || !postId) {
      setExpandedHistoryIds(new Set());
      setRevealedSensitiveHistoryIds(new Set());
      setLightboxState(null);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);
    setExpandedHistoryIds(new Set());
    setRevealedSensitiveHistoryIds(new Set());
    setLightboxState(null);

    getPostHistory(postId)
      .then((res) => {
        if (!cancelled) {
          setHistory(res.history);
          setCurrentContent(
            typeof res.currentContent === 'string' ? res.currentContent : null,
          );
          setCurrentTags(Array.isArray(res.currentTags) ? res.currentTags : []);
          setCurrentImages(
            Array.isArray(res.currentImages)
              ? normalizePostImages({ images: res.currentImages })
              : null,
          );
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
                ? '按时间倒序对比相邻版本与当前版本的文字增删、配图变更和话题标签变化。'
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
                const nextImages =
                  idx === 0
                    ? currentImages
                    : normalizePostImages({
                        images: history[idx - 1].previousImages,
                        imageUrl: history[idx - 1].previousImageUrl,
                      });
                const canCompare = viewMode === 'diff' && nextContent !== null;
                const textDiff = canCompare
                  ? computeTextDiff(item.previousContent, nextContent)
                  : null;
                const tagDiff = canCompare
                  ? computeTagDiff(item.previousTags, nextTags)
                  : null;
                const imageDiff =
                  canCompare && nextImages !== null
                    ? computeImageDiff(previousImages, nextImages)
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
                              <p
                                data-testid="post-edit-history-no-text-change"
                                className="text-[11px] text-ink-muted"
                              >
                                {getNoTextChangeNotice({
                                  hasImageChanges: Boolean(
                                    imageDiff?.hasChanges,
                                  ),
                                  hasTagChanges: Boolean(tagDiff?.hasChanges),
                                })}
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

                        {canCompare && imageDiff
                          ? imageDiff.entries.length > 0 && (
                              <PostEditHistoryImageDiff
                                imageDiff={imageDiff}
                                isSensitive={isSensitive}
                                sensitiveRevealed={revealedSensitiveHistoryIds.has(
                                  item.id,
                                )}
                                onRevealSensitive={() =>
                                  setRevealedSensitiveHistoryIds((prev) => {
                                    const next = new Set(prev);
                                    next.add(item.id);
                                    return next;
                                  })
                                }
                                onHideSensitive={() =>
                                  setRevealedSensitiveHistoryIds((prev) => {
                                    const next = new Set(prev);
                                    next.delete(item.id);
                                    return next;
                                  })
                                }
                                onOpenLightbox={(images, index, triggerEl) => {
                                  lightboxTriggerRef.current = triggerEl;
                                  setLightboxState({ images, index });
                                }}
                              />
                            )
                          : previousImages.length > 0 && (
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

      {lightboxState && (
        <LazyDialogBoundary
          resetKeys={[lightboxState.index, lightboxState.images.length]}
          onClose={() => setLightboxState(null)}
          title="历史配图预览加载失败"
          description="图片灯箱暂时无法加载，编辑历史记录仍可正常浏览。"
        >
          <ImageLightboxDialog
            open={true}
            onOpenChange={(nextOpen) => {
              if (!nextOpen) {
                setLightboxState(null);
              }
            }}
            images={lightboxState.images}
            initialIndex={lightboxState.index}
            fallbackAlt="历史配图预览"
            returnFocusRef={lightboxTriggerRef}
          />
        </LazyDialogBoundary>
      )}
    </Dialog>
  );
}
