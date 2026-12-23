import { AlertCircle, AlertTriangle, ImageOff } from 'lucide-react';
import * as React from 'react';
import { AvatarBadge } from '@/components/AvatarBadge';
import { OfficialBadge } from '@/components/OfficialBadge';
import { normalizePostImages } from '@/components/PostImagesGrid';
import type { PostItem, QuotedPostSummary } from '@/lib/api';
import {
  buildPostHref,
  handleClientNavigation,
  isModifiedClick,
} from '@/lib/routes';
import { cn, formatRelativeTime } from '@/lib/utils';

export function toQuotedPostSummary(post: PostItem): QuotedPostSummary {
  const images = normalizePostImages(post);
  return {
    id: post.id,
    unavailable: false,
    content: post.content,
    imageUrl: post.imageUrl || images[0]?.url || '',
    images,
    tags: post.tags,
    contentWarning: post.contentWarning ?? '',
    isSensitive: Boolean(post.isSensitive),
    author: post.author,
    createdAt: post.createdAt,
    editedAt: post.editedAt ?? null,
  };
}

interface QuotedPostCardProps {
  quotedPost: QuotedPostSummary;
  interactive?: boolean;
  onOpenPost?: (postId: string) => void;
  className?: string;
}

export const QuotedPostCard = React.memo(function QuotedPostCard({
  quotedPost,
  interactive = true,
  onOpenPost,
  className,
}: QuotedPostCardProps) {
  const [imgError, setImgError] = React.useState(false);

  const mediaImages = React.useMemo(
    () => normalizePostImages(quotedPost),
    [quotedPost],
  );
  const firstImage = mediaImages[0];
  const firstImageUrl = firstImage?.url ?? '';
  const extraImagesCount = Math.max(0, mediaImages.length - 1);

  React.useEffect(() => {
    void quotedPost.id;
    void firstImageUrl;
    setImgError(false);
  }, [quotedPost.id, firstImageUrl]);

  if (quotedPost.unavailable || !quotedPost.author) {
    return (
      <div
        data-testid="quoted-post-unavailable"
        className={cn(
          'flex items-center gap-2 rounded-xl border border-line-subtle bg-surface-muted/70 px-3.5 py-3 text-xs text-ink-muted',
          className,
        )}
      >
        <AlertCircle className="h-4 w-4 shrink-0 text-ink-muted" />
        <span>原动态已删除或不可见</span>
      </div>
    );
  }

  const href = buildPostHref(quotedPost.id);
  const author = quotedPost.author;
  const quotedWarning = (quotedPost.contentWarning ?? '').trim();
  const thumbnailAlt =
    firstImage?.alt.trim() || quotedPost.content.slice(0, 30) || '引用配图';

  const content = (
    <div className="space-y-1.5">
      <div className="flex items-center gap-1.5 min-w-0">
        <AvatarBadge
          nickname={author.nickname}
          seed={author.avatarSeed}
          avatarUrl={author.avatarUrl}
          size="sm"
        />
        <span className="truncate text-xs font-bold text-ink-primary">
          {author.nickname}
        </span>
        {author.isOfficial && <OfficialBadge label={author.officialBadge} />}
        {quotedPost.createdAt && (
          <span className="shrink-0 text-[11px] text-ink-muted">
            ·{' '}
            <time dateTime={quotedPost.createdAt}>
              {formatRelativeTime(quotedPost.createdAt)}
            </time>
          </span>
        )}
      </div>

      {quotedWarning ? (
        <div
          data-testid="quoted-post-cw"
          className="flex items-start gap-1.5 rounded-lg border border-warning-border bg-warning-bg px-2.5 py-1.5 text-xs"
        >
          <AlertTriangle
            aria-hidden="true"
            className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warning-fg"
          />
          <p className="min-w-0 flex-1 line-clamp-2 text-ink-primary">
            <span className="font-semibold text-warning-fg">内容警告：</span>
            {quotedWarning}
          </p>
        </div>
      ) : (
        <div className="flex items-start gap-2.5">
          <p className="min-w-0 flex-1 line-clamp-3 whitespace-pre-wrap text-xs leading-relaxed text-ink-secondary">
            {quotedPost.content}
          </p>
          {firstImageUrl && (
            <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-lg border border-line-subtle bg-surface-muted">
              {!imgError ? (
                <img
                  src={firstImageUrl}
                  alt={thumbnailAlt}
                  loading="lazy"
                  onError={() => setImgError(true)}
                  className={cn(
                    'h-full w-full object-cover',
                    quotedPost.isSensitive && 'scale-110 blur-md',
                  )}
                />
              ) : (
                <div
                  data-testid="quoted-post-image-fallback"
                  role="img"
                  aria-label={
                    mediaImages.length > 1
                      ? `图片加载失败（共 ${mediaImages.length} 张图片）`
                      : '图片加载失败'
                  }
                  className={cn(
                    'flex h-full w-full flex-col items-center justify-center gap-0.5 bg-surface-muted px-1 text-ink-muted',
                    extraImagesCount > 0 && 'pb-3',
                  )}
                >
                  <ImageOff className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="text-[10px] leading-none">图片失效</span>
                </div>
              )}
              {extraImagesCount > 0 && (
                <span
                  data-testid="quoted-post-image-count"
                  title={`共 ${mediaImages.length} 张图片`}
                  className="pointer-events-none absolute bottom-0.5 right-0.5 rounded bg-black/75 px-1 py-0.5 text-[10px] font-semibold leading-none text-white"
                >
                  <span aria-hidden="true">+{extraImagesCount}</span>
                  <span className="sr-only">
                    共 {mediaImages.length} 张图片
                  </span>
                </span>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );

  if (!interactive) {
    return (
      <div
        data-testid="quoted-post-preview"
        className={cn(
          'rounded-xl border border-line-subtle bg-surface-subtle/80 p-3',
          className,
        )}
      >
        {content}
      </div>
    );
  }

  return (
    <a
      href={href}
      data-testid="quoted-post-card"
      aria-label={`查看引用的 ${author.nickname} 的原动态`}
      onClick={(e) => {
        e.stopPropagation();
        if (isModifiedClick(e)) return;
        if (onOpenPost) {
          handleClientNavigation(e, () => onOpenPost(quotedPost.id));
        }
      }}
      className={cn(
        'relative z-[1] block rounded-xl border border-line-subtle bg-surface-subtle/60 p-3 text-left transition-colors hover:border-line-strong hover:bg-surface-muted/60',
        className,
      )}
    >
      {content}
    </a>
  );
});
