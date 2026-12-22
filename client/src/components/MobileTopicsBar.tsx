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
  onOpenDiscover: () => void;
}

export function MobileTopicsBar({
  topics,
  loading,
  activeTag,
  sort,
  onSelectTag,
  onOpenDiscover,
}: MobileTopicsBarProps) {
  const displayTopics = React.useMemo(() => {
    if (!activeTag) return topics;
    if (topics.some((t) => t.tag === activeTag)) return topics;
    return [{ tag: activeTag, postsCount: 0, heatScore: 0 }, ...topics];
  }, [topics, activeTag]);

  const effectiveSort: FeedSort = sort === 'hot' ? 'hot' : 'latest';

  return (
    <nav
      aria-label="移动端热门话题与发现"
      data-testid="mobile-topics-bar"
      className="mb-3 flex items-center justify-between gap-2 lg:hidden"
    >
      <div className="flex min-w-0 flex-1 items-center gap-2 overflow-x-auto py-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {loading && displayTopics.length === 0 ? (
          [1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-7 w-20 shrink-0 animate-pulse rounded-full bg-slate-200/80 dark:bg-slate-800"
            />
          ))
        ) : displayTopics.length > 0 ? (
          displayTopics.map((topic) => {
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
                  'inline-flex shrink-0 items-center gap-0.5 whitespace-nowrap rounded-full border px-3 py-1.5 text-xs font-semibold shadow-sm transition',
                  isSelected
                    ? 'border-blue-600 bg-blue-600 text-white dark:border-blue-500 dark:bg-blue-500'
                    : 'border-slate-200/80 bg-white text-slate-600 hover:border-blue-200 hover:text-blue-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-blue-700 dark:hover:text-blue-400',
                )}
              >
                <Hash className="h-3 w-3 shrink-0 opacity-75" />
                <span>{topic.tag}</span>
              </a>
            );
          })
        ) : (
          <span className="truncate text-xs text-slate-400 dark:text-slate-500">
            探索热门话题与推荐创作者
          </span>
        )}
      </div>

      <button
        type="button"
        data-testid="mobile-discover-trigger"
        onClick={onOpenDiscover}
        className="inline-flex shrink-0 items-center gap-1 rounded-full border border-blue-200/80 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-600 shadow-sm transition hover:bg-blue-100/80 dark:border-blue-800/80 dark:bg-blue-950/70 dark:text-blue-400 dark:hover:bg-blue-900/70"
      >
        <Flame className="h-3.5 w-3.5 shrink-0" />
        <span>发现 · 推荐</span>
      </button>
    </nav>
  );
}
