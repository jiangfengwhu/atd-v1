import {
  Bookmark,
  Eye,
  Hash,
  Heart,
  MessageCircle,
  Pencil,
} from 'lucide-react';
import * as React from 'react';
import { AvatarBadge } from '@/components/AvatarBadge';
import { HashtagText } from '@/components/HashtagText';
import { LinkPreview } from '@/components/LinkPreview';
import { OfficialBadge } from '@/components/OfficialBadge';
import { SharePostMenu } from '@/components/SharePostMenu';
import { TicketStatusBadge } from '@/components/TicketStatusBadge';
import type { PostItem, PostMentionItem, ShareChannel } from '@/lib/api';
import { extractHashtagsFromContent } from '@/lib/hashtags';
import { getPerfHook } from '@/lib/perfHook';
import {
  buildPostHref,
  buildTopicHref,
  buildUserHref,
  handleClientNavigation,
  isModifiedClick,
} from '@/lib/routes';
import { getPrimaryPreviewUrl } from '@/lib/urlParser';
import { cn, formatRelativeTime, isPostEdited } from '@/lib/utils';

interface PostCardProps {
  post: PostItem;
  currentUserId?: string | null;
  onOpen: (postId: string) => void;
  onEdit?: (postId: string) => void;
  onToggleLike: (postId: string, e: React.MouseEvent) => void;
  onToggleBookmark?: (postId: string, e: React.MouseEvent) => void;
  onShareViaDm?: (post: PostItem) => void;
  onPostShared?: (
    postId: string,
    sharesCount: number,
    channel: ShareChannel,
  ) => void;
  onToast?: (message: string) => void;
  onOpenAuthor?: (userId: string) => void;
  onSelectTag?: (tag: string, e: React.MouseEvent) => void;
}

export const PostCard = React.memo(function PostCard({
  post,
  currentUserId,
  onOpen,
  onEdit,
  onToggleLike,
  onToggleBookmark,
  onShareViaDm,
  onPostShared,
  onToast,
  onOpenAuthor,
  onSelectTag,
}: PostCardProps) {
  getPerfHook()?.onPostCardRender?.(post.id);
  const [imgError, setImgError] = React.useState(false);

  const handleSelectMention = React.useCallback(
    (mention: PostMentionItem) => {
      onOpenAuthor?.(mention.userId);
    },
    [onOpenAuthor],
  );

  const fallbackTags = React.useMemo(() => {
    if (!post.tags || post.tags.length === 0) return [];
    const inlineSet = new Set(extractHashtagsFromContent(post.content));
    return post.tags.filter((t) => !inlineSet.has(t));
  }, [post.content, post.tags]);

  const primaryPreviewUrl = React.useMemo(() => {
    if (post.imageUrl && !imgError) return null;
    return getPrimaryPreviewUrl(post.content);
  }, [post.content, post.imageUrl, imgError]);

  const postHref = buildPostHref(post.id);
  const authorHref = buildUserHref(post.author.id);
  const edited = isPostEdited(post);
  const canEdit = Boolean(
    currentUserId && currentUserId === post.author.id && onEdit,
  );

  return (
    <article
      onClick={(e) => {
        if (
          e.target instanceof Element &&
          e.target.closest('a, button, [role="button"], [role="menu"]')
        ) {
          return;
        }
        if (window.getSelection()?.toString()) {
          return;
        }
        if (isModifiedClick(e)) {
          window.open(postHref, '_blank', 'noopener,noreferrer');
          return;
        }
        onOpen(post.id);
      }}
      onKeyDown={(e) => {
        if (
          e.target === e.currentTarget &&
          (e.key === 'Enter' || e.key === ' ')
        ) {
          e.preventDefault();
          onOpen(post.id);
        }
      }}
      className="relative group cursor-pointer rounded-2xl border border-line-subtle bg-surface px-4 py-3.5 shadow-card transition-[border-color,box-shadow] duration-150 hover:border-line-strong hover:shadow-soft"
    >
      <div className="flex gap-3">
        {/* Left Avatar Gutter (X.com timeline style) */}
        <a
          href={authorHref}
          onClick={(e) => {
            if (!onOpenAuthor) return;
            e.stopPropagation();
            handleClientNavigation(e, () => onOpenAuthor(post.author.id));
          }}
          className="shrink-0 self-start transition-opacity hover:opacity-80"
          aria-label={`查看 ${post.author.nickname} 的主页`}
        >
          <AvatarBadge
            nickname={post.author.nickname}
            seed={post.author.avatarSeed}
            avatarUrl={post.author.avatarUrl}
            size="md"
          />
        </a>

        {/* Right Timeline Content Column */}
        <div className="min-w-0 flex-1 space-y-2">
          {/* Author + Timestamp (dedicated semantic anchor links, zero nested <a>) */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-1.5">
              <a
                href={authorHref}
                onClick={(e) => {
                  if (!onOpenAuthor) return;
                  e.stopPropagation();
                  handleClientNavigation(e, () => onOpenAuthor(post.author.id));
                }}
                className="flex min-w-0 items-center gap-1.5 text-left transition-opacity hover:opacity-80"
              >
                <span className="truncate text-sm font-bold text-ink-primary">
                  {post.author.nickname}
                </span>
                {post.author.isOfficial && (
                  <OfficialBadge label={post.author.officialBadge} />
                )}
              </a>
              <a
                href={postHref}
                onClick={(e) => {
                  e.stopPropagation();
                  handleClientNavigation(e, () => onOpen(post.id));
                }}
                aria-label={`查看 ${post.author.nickname} 的动态详情`}
                className="shrink-0 text-xs text-ink-muted transition-colors hover:text-accent-text hover:underline"
              >
                ·{' '}
                <time dateTime={post.createdAt}>
                  {formatRelativeTime(post.createdAt)}
                </time>
              </a>
              {edited && (
                <span
                  data-testid="post-edited-badge"
                  title={
                    post.updatedAt
                      ? `最后编辑于 ${formatRelativeTime(post.updatedAt)}`
                      : '已编辑'
                  }
                  className="shrink-0 inline-flex items-center rounded-full bg-surface-muted px-2 py-0.5 text-[11px] font-medium text-ink-secondary"
                >
                  已编辑
                </span>
              )}
            </div>
            {(post.feedbackTicket || canEdit) && (
              <div className="flex shrink-0 items-center gap-1.5">
                {post.feedbackTicket && (
                  <TicketStatusBadge status={post.feedbackTicket.status} />
                )}
                {canEdit && onEdit && (
                  <button
                    type="button"
                    data-testid="post-card-edit-btn"
                    onClick={(e) => {
                      e.stopPropagation();
                      onEdit(post.id);
                    }}
                    aria-label="编辑动态"
                    className="relative z-[1] inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-ink-secondary transition-colors hover:bg-accent-soft hover:text-accent-text"
                  >
                    <Pencil className="h-3 w-3" />
                    <span>编辑</span>
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Post Body with inline clickable #hashtags and @mentions */}
          <p className="line-clamp-5 whitespace-pre-wrap text-[14px] leading-relaxed text-ink-primary">
            <HashtagText
              content={post.content}
              mentions={post.mentions}
              onSelectTag={onSelectTag}
              onSelectMention={onOpenAuthor ? handleSelectMention : undefined}
            />
          </p>

          {/* Fallback Tags (for legacy posts whose tags weren't written inline) */}
          {fallbackTags.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {fallbackTags.slice(0, 4).map((tag) => (
                <a
                  key={tag}
                  href={buildTopicHref(tag)}
                  onClick={(e) => {
                    if (!onSelectTag) return;
                    e.stopPropagation();
                    handleClientNavigation(e, () => onSelectTag(tag, e));
                  }}
                  className="relative z-[1] inline-flex items-center gap-0.5 rounded-full bg-surface-muted px-2.5 py-0.5 text-[11px] font-medium text-accent-text transition hover:bg-accent-soft"
                >
                  <Hash className="h-2.5 w-2.5" />
                  {tag}
                </a>
              ))}
            </div>
          )}

          {/* Media Image */}
          {post.imageUrl && !imgError ? (
            <div className="overflow-hidden rounded-xl border border-line-subtle bg-surface-muted">
              <img
                src={post.imageUrl}
                alt={post.content.slice(0, 40) || '动态配图'}
                loading="lazy"
                onError={() => setImgError(true)}
                className="w-full max-h-[400px] object-cover transition-transform duration-300 group-hover:scale-[1.01]"
              />
            </div>
          ) : primaryPreviewUrl ? (
            <LinkPreview
              url={primaryPreviewUrl}
              compact
              className="relative z-[1]"
            />
          ) : null}

          {/* X.com Style Bottom Action Bar */}
          <div className="flex items-center justify-between pt-0.5 text-xs text-ink-muted">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onOpen(post.id);
              }}
              aria-label="评论"
              className="relative z-[1] inline-flex items-center gap-1.5 rounded-full px-2 py-1 transition-colors hover:bg-info-bg hover:text-info-fg"
            >
              <MessageCircle className="h-4 w-4" />
              <span className="tabular-nums">{post.commentsCount}</span>
            </button>

            <button
              type="button"
              onClick={(e) => onToggleLike(post.id, e)}
              aria-label="点赞"
              className={cn(
                'relative z-[1] inline-flex items-center gap-1.5 rounded-full px-2 py-1 transition-colors',
                post.likedByMe
                  ? 'bg-danger-bg font-semibold text-danger-fg'
                  : 'hover:bg-danger-bg hover:text-danger-fg',
              )}
            >
              <Heart
                className={cn('h-4 w-4', post.likedByMe && 'fill-current')}
              />
              <span className="tabular-nums">{post.likesCount}</span>
            </button>

            <button
              type="button"
              onClick={(e) => {
                if (onToggleBookmark) {
                  onToggleBookmark(post.id, e);
                }
              }}
              aria-label={post.bookmarkedByMe ? '取消收藏' : '收藏'}
              className={cn(
                'relative z-[1] inline-flex items-center gap-1.5 rounded-full px-2 py-1 transition-colors',
                post.bookmarkedByMe
                  ? 'bg-warning-bg font-semibold text-warning-fg'
                  : 'hover:bg-warning-bg hover:text-warning-fg',
              )}
            >
              <Bookmark
                className={cn('h-4 w-4', post.bookmarkedByMe && 'fill-current')}
              />
              <span className="tabular-nums">{post.bookmarksCount ?? 0}</span>
            </button>

            <span
              role="status"
              title="浏览数"
              aria-label={`浏览 ${post.viewsCount ?? 0}`}
              className="relative z-[1] inline-flex items-center gap-1.5 px-2 py-1 text-ink-muted"
            >
              <Eye className="h-4 w-4" />
              <span className="tabular-nums">{post.viewsCount ?? 0}</span>
            </span>

            <div className="relative">
              <SharePostMenu
                post={post}
                placement="down"
                align="right"
                triggerVariant="card"
                onShareViaDm={(targetPost) => onShareViaDm?.(targetPost)}
                onShareSuccess={(postId, sharesCount, channel) =>
                  onPostShared?.(postId, sharesCount, channel)
                }
                onToast={onToast}
              />
            </div>
          </div>
        </div>
      </div>
    </article>
  );
});
