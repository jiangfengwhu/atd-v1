import { Flame, Hash, RefreshCw } from 'lucide-react';
import * as React from 'react';
import type { TrendingTopicItem } from '@/lib/api';
import {
  buildFeedHref,
  buildTopicHref,
  type FeedSort,
  handleClientNavigation,
} from '@/lib/routes';
import { cn } from '@/lib/utils';

export interface MobileTopicsBarProps {
  topics: TrendingTopicItem[];
  loading: boolean;
  error?: string | null;
  onReload?: () => void;
  activeTag: string;
  sort: FeedSort;
  onSelectTag: (tag: string) => void;
  onOpenTopicsIndex?: () => void;
  onOpenStarterPacks?: () => void;
  onOpenDiscover: () => void;
}

export function MobileTopicsBar({
  topics,
  loading,
  error,
  onReload,
  activeTag,
  sort,
  onSelectTag,
  onOpenTopicsIndex,
  onOpenStarterPacks,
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
      <div className="scrollbar-none flex min-w-0 flex-1 items-center gap-2 overflow-x-auto py-0.5">
        {loading && displayTopics.length === 0 ? (
          [1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-7 w-20 shrink-0 animate-pulse rounded-full bg-surface-muted"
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
                    ? 'border-accent bg-accent text-accent-foreground'
                    : 'border-line-subtle bg-surface text-ink-secondary hover:border-accent/50 hover:text-accent-text',
                )}
              >
                <Hash className="h-3 w-3 shrink-0 opacity-75" />
                <span>{topic.tag}</span>
              </a>
            );
          })
        ) : error ? (
          <div className="flex min-w-0 items-center gap-2">
            <span
              data-testid="mobile-topics-error"
              className="min-w-0 truncate text-xs text-danger-fg"
            >
              {error}
            </span>
            {onReload && (
              <button
                type="button"
                data-testid="mobile-topics-retry"
                onClick={onReload}
                className="inline-flex shrink-0 items-center gap-1 rounded-full border border-line-subtle bg-surface px-2.5 py-1 text-xs font-semibold text-ink-secondary shadow-sm transition hover:border-accent/50 hover:text-accent-text"
              >
                <RefreshCw className="h-3 w-3 shrink-0" />
                <span>重试</span>
              </button>
            )}
          </div>
        ) : (
          <span className="truncate text-xs text-ink-muted">
            探索热门话题与推荐创作者
          </span>
        )}
      </div>

      <div className="flex shrink-0 items-center gap-1.5">
        <a
          href="/starter-packs"
          data-testid="mobile-starter-packs-link"
          onClick={(e) => {
            if (!onOpenStarterPacks) return;
            handleClientNavigation(e, onOpenStarterPacks);
          }}
          className="inline-flex shrink-0 items-center whitespace-nowrap rounded-full border border-line-subtle bg-surface px-2.5 py-1.5 text-xs font-semibold text-ink-secondary shadow-sm transition hover:border-accent/50 hover:text-accent-text"
        >
          关注包
        </a>
        <a
          href="/topics"
          data-testid="mobile-topics-directory-link"
          onClick={(e) => {
            if (!onOpenTopicsIndex) return;
            handleClientNavigation(e, onOpenTopicsIndex);
          }}
          className="inline-flex shrink-0 items-center whitespace-nowrap rounded-full border border-line-subtle bg-surface px-2.5 py-1.5 text-xs font-semibold text-ink-secondary shadow-sm transition hover:border-accent/50 hover:text-accent-text"
        >
          全部话题
        </a>
        <button
          type="button"
          data-testid="mobile-discover-trigger"
          onClick={onOpenDiscover}
          className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-info-border bg-accent-soft px-3 py-1.5 text-xs font-semibold text-accent-text shadow-sm transition hover:bg-info-bg"
        >
          <Flame className="h-3.5 w-3.5 shrink-0" />
          <span>发现 · 推荐</span>
        </button>
      </div>
    </nav>
  );
}
