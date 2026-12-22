import { Bookmark, Eye, Hash, Heart, MessageCircle } from 'lucide-react';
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
import { cn, formatRelativeTime } from '@/lib/utils';

interface PostCardProps {
  post: PostItem;
  onOpen: (postId: string) => void;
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
  onOpen,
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
      className="relative group cursor-pointer rounded-2xl border border-slate-200/80 bg-white px-4 py-3.5 shadow-card transition-[border-color,box-shadow] duration-150 hover:border-slate-300/90 hover:shadow-soft dark:border-slate-800 dark:bg-slate-900/90 dark:hover:border-slate-700"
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
                <span className="truncate text-sm font-bold text-slate-900 dark:text-slate-100">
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
                className="shrink-0 text-xs text-slate-400 transition-colors hover:text-blue-600 hover:underline dark:text-slate-500 dark:hover:text-blue-400"
              >
                ·{' '}
                <time dateTime={post.createdAt}>
                  {formatRelativeTime(post.createdAt)}
                </time>
              </a>
            </div>
            {post.feedbackTicket && (
              <div className="shrink-0">
                <TicketStatusBadge status={post.feedbackTicket.status} />
              </div>
            )}
          </div>

          {/* Post Body with inline clickable #hashtags and @mentions */}
          <p className="line-clamp-5 whitespace-pre-wrap text-[14px] leading-relaxed text-slate-800 dark:text-slate-200">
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
                  className="relative z-[1] inline-flex items-center gap-0.5 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-blue-600 transition hover:bg-blue-50 dark:bg-slate-800 dark:text-blue-400 dark:hover:bg-slate-700"
                >
                  <Hash className="h-2.5 w-2.5" />
                  {tag}
                </a>
              ))}
            </div>
          )}

          {/* Media Image */}
          {post.imageUrl && !imgError ? (
            <div className="overflow-hidden rounded-xl border border-slate-100 bg-slate-100 dark:border-slate-800 dark:bg-slate-800">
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
          <div className="flex items-center justify-between pt-0.5 text-xs text-slate-400 dark:text-slate-500">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onOpen(post.id);
              }}
              aria-label="评论"
              className="relative z-[1] inline-flex items-center gap-1.5 rounded-full px-2 py-1 transition-colors hover:bg-blue-50 hover:text-blue-600 dark:hover:bg-blue-950/60 dark:hover:text-blue-400"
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
                  ? 'bg-rose-50 text-rose-500 font-semibold dark:bg-rose-950/60 dark:text-rose-400'
                  : 'hover:bg-rose-50 hover:text-rose-500 dark:hover:bg-rose-950/60 dark:hover:text-rose-400',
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
                  ? 'bg-amber-50 text-amber-600 font-semibold dark:bg-amber-950/60 dark:text-amber-400'
                  : 'hover:bg-amber-50 hover:text-amber-600 dark:hover:bg-amber-950/60 dark:hover:text-amber-400',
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
              className="relative z-[1] inline-flex items-center gap-1.5 px-2 py-1 text-slate-400 dark:text-slate-500"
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
