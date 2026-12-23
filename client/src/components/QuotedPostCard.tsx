import { AlertCircle, AlertTriangle } from 'lucide-react';
import * as React from 'react';
import { AvatarBadge } from '@/components/AvatarBadge';
import { OfficialBadge } from '@/components/OfficialBadge';
import type { PostItem, QuotedPostSummary } from '@/lib/api';
import {
  buildPostHref,
  handleClientNavigation,
  isModifiedClick,
} from '@/lib/routes';
import { cn, formatRelativeTime } from '@/lib/utils';

export function toQuotedPostSummary(post: PostItem): QuotedPostSummary {
  return {
    id: post.id,
    unavailable: false,
    content: post.content,
    imageUrl: post.imageUrl,
    tags: post.tags,
    contentWarning: post.contentWarning ?? '',
    isSensitive: Boolean(post.isSensitive),
    author: post.author,
    createdAt: post.createdAt,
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
          {quotedPost.imageUrl && !imgError && (
            <div className="h-14 w-14 shrink-0 overflow-hidden rounded-lg border border-line-subtle bg-surface-muted">
              <img
                src={quotedPost.imageUrl}
                alt={quotedPost.content.slice(0, 30) || '引用配图'}
                loading="lazy"
                onError={() => setImgError(true)}
                className={cn(
                  'h-full w-full object-cover',
                  quotedPost.isSensitive && 'scale-110 blur-md',
                )}
              />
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
