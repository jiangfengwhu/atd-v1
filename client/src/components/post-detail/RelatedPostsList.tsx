import { Sparkles } from 'lucide-react';
import * as React from 'react';
import { ProtectedSummaryText } from '@/components/ContentProtectionPrimitives';
import type { PostItem } from '@/lib/api';
import { getPerfHook } from '@/lib/perfHook';
import { buildPostHref } from '@/lib/routes';
import { formatRelativeTime } from '@/lib/utils';

export function getPostSummaryTitle(post: PostItem): string {
  const warning = (post.contentWarning ?? '').trim();
  if (warning) {
    return `内容警告：${warning}`;
  }

  const firstNonEmptyLine = post.content
    .split(/\r?\n/)
    .map((line) => line.trim())
    .find((line) => line.length > 0);

  if (!firstNonEmptyLine) {
    return `${post.author.nickname} 的动态`;
  }

  const normalized = firstNonEmptyLine.replace(/\s+/g, ' ').trim();
  if (!normalized) {
    return `${post.author.nickname} 的动态`;
  }

  const maxLength = 42;
  return normalized.length > maxLength
    ? `${normalized.slice(0, maxLength)}…`
    : normalized;
}

export interface RelatedPostsListProps {
  label: string;
  posts: PostItem[];
  onSelectPost: (postId: string, e: React.MouseEvent) => void;
}

export const RelatedPostsList = React.memo(function RelatedPostsList({
  label,
  posts,
  onSelectPost,
}: RelatedPostsListProps) {
  getPerfHook()?.onRelatedPostsListRender?.();

  const preparedItems = React.useMemo(
    () =>
      posts.map((item) => ({
        item,
        summaryTitle: getPostSummaryTitle(item),
        relativeTime: formatRelativeTime(item.createdAt),
      })),
    [posts],
  );

  if (preparedItems.length === 0) {
    return null;
  }

  return (
    <div className="space-y-2.5">
      <div className="flex items-center gap-1.5 text-xs font-bold text-ink-primary">
        <Sparkles className="h-3.5 w-3.5 text-warning" />
        <h2>{label}</h2>
      </div>
      <ul className="divide-y divide-line-subtle">
        {preparedItems.map(({ item, summaryTitle, relativeTime }) => (
          <li key={item.id} className="py-2.5 first:pt-0 last:pb-0">
            <a
              href={buildPostHref(item.id)}
              onClick={(e) => onSelectPost(item.id, e)}
              className="group block rounded-xl px-2 py-1.5 -mx-2 transition-colors hover:bg-surface-subtle"
            >
              <ProtectedSummaryText
                text={summaryTitle}
                contentWarning={item.contentWarning}
                selfLabels={item.selfLabels}
                className="line-clamp-2 text-sm font-semibold text-ink-primary transition-colors group-hover:text-accent-text"
              />
              <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-ink-muted">
                <span>{item.author.nickname}</span>
                <span>·</span>
                <time dateTime={item.createdAt}>{relativeTime}</time>
                <span>·</span>
                <span>{item.likesCount} 赞</span>
                <span>·</span>
                <span>{item.commentsCount} 评论</span>
              </div>
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
});
