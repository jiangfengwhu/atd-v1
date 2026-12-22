import { Flame, Hash } from 'lucide-react';
import * as React from 'react';
import type { TrendingTopicItem } from '@/lib/api';
import {
  buildFeedHref,
  buildTopicHref,
  type FeedSort,
  handleClientNavigation,
} from '@/lib/routes';
import { cn } from '@/lib/utils';

interface MobileTopicsBarProps {
  topics: TrendingTopicItem[];
  loading: boolean;
  activeTag: string;
  sort: FeedSort;
  onSelectTag: (tag: string) => void;
}

export function MobileTopicsBar({
  topics,
  loading,
  activeTag,
  sort,
  onSelectTag,
}: MobileTopicsBarProps) {
  const displayTopics = React.useMemo(() => {
    if (!activeTag) return topics;
    if (topics.some((t) => t.tag === activeTag)) return topics;
    return [{ tag: activeTag, postsCount: 0, heatScore: 0 }, ...topics];
  }, [topics, activeTag]);

  const effectiveSort: FeedSort = sort === 'hot' ? 'hot' : 'latest';

  if (loading && displayTopics.length === 0) {
    return (
      <div
        data-testid="mobile-topics-bar"
        className="mb-3 flex items-center gap-2 overflow-x-auto pb-1 lg:hidden [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {[1, 2, 3, 4, 5].map((i) => (
          <div
            key={i}
            className="h-7 w-20 shrink-0 animate-pulse rounded-full bg-surface-muted"
          />
        ))}
      </div>
    );
  }

  if (displayTopics.length === 0) return null;

  return (
    <nav
      aria-label="移动端热门话题"
      data-testid="mobile-topics-bar"
      className="mb-3 lg:hidden"
    >
      <div className="flex items-center gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-info-bg px-2.5 py-1 text-[11px] font-bold text-info-fg">
          <Flame className="h-3 w-3" />
          <span>热门</span>
        </span>
        {displayTopics.map((topic) => {
          const isSelected = activeTag === topic.tag;
          const href = isSelected
            ? buildFeedHref({ sort: effectiveSort })
            : buildTopicHref(topic.tag, { sort: effectiveSort });
          return (
            <a
              key={topic.tag}
              href={href}
              aria-current={isSelected ? 'page' : undefined}
              onClick={(e) =>
                handleClientNavigation(e, () =>
                  onSelectTag(isSelected ? '' : topic.tag),
                )
              }
              className={cn(
                'inline-flex shrink-0 items-center gap-0.5 whitespace-nowrap rounded-full border px-3 py-1 text-xs font-semibold transition',
                isSelected
                  ? 'border-accent bg-accent text-accent-foreground shadow-sm'
                  : 'border-line-subtle bg-surface text-ink-secondary hover:border-accent/50 hover:text-accent-text',
              )}
            >
              <Hash className="h-3 w-3 shrink-0 opacity-75" />
              <span>{topic.tag}</span>
            </a>
          );
        })}
      </div>
    </nav>
  );
}
