import { Flame, Hash } from 'lucide-react';
import {
  DirectoryPageShell,
  DirectoryPaginationNav,
  useDirectoryPagination,
} from '@/components/DirectoryPageShell';
import type { TrendingTopicItem } from '@/lib/api';
import { getTopicsDirectory } from '@/lib/feedApi';
import {
  buildTopicHref,
  buildTopicsIndexHref,
  handleClientNavigation,
} from '@/lib/routes';

export interface TopicsHubPaginationNavProps {
  currentPage: number;
  totalPages: number;
  onChangePage: (page: number) => void;
}

export function TopicsHubPaginationNav({
  currentPage,
  totalPages,
  onChangePage,
}: TopicsHubPaginationNavProps) {
  return (
    <DirectoryPaginationNav
      currentPage={currentPage}
      totalPages={totalPages}
      onChangePage={onChangePage}
      buildPageHref={buildTopicsIndexHref}
      testId="topics-hub-pagination"
    />
  );
}

async function fetchTopicsPage(page: number, limit: number) {
  const res = await getTopicsDirectory(page, limit);
  return {
    items: res.topics,
    pagination: res.pagination,
  };
}

export interface TopicsHubViewProps {
  page: number;
  onChangePage: (page: number) => void;
  onSelectTag: (tag: string) => void;
  onGoFeed: () => void;
  onPaginationMetaChange?: (meta: {
    page: number;
    totalPages: number;
    isOutOfRange: boolean;
  }) => void;
}

export function TopicsHubView({
  page,
  onChangePage,
  onSelectTag,
  onGoFeed,
  onPaginationMetaChange,
}: TopicsHubViewProps) {
  const {
    items: topics,
    pagination,
    loading,
    error,
    isOutOfRange,
    reload,
  } = useDirectoryPagination<TrendingTopicItem>({
    page,
    fetchPage: fetchTopicsPage,
    fallbackErrorMessage: '加载热门话题目录失败',
    onPaginationMetaChange,
  });

  return (
    <DirectoryPageShell
      testId="topics-hub-view"
      ariaLabel="热门话题目录"
      breadcrumbLabel="话题目录"
      title="热门话题目录"
      icon={<Flame className="h-4 w-4" />}
      description={
        <>
          按话题热度与公开动态数聚合全站技术讨论，共{' '}
          <span className="font-semibold tabular-nums text-ink-primary">
            {pagination.total}
          </span>{' '}
          个热门话题
        </>
      }
      onGoFeed={onGoFeed}
      loading={loading}
      error={error}
      onRetry={reload}
      isEmpty={topics.length === 0}
      isOutOfRange={isOutOfRange}
      emptyMessage="暂无可展示的热门话题"
      outOfRangeMessage="当前页码超出范围，暂无话题"
      homeHref={buildTopicsIndexHref(1)}
      backHomeLabel="返回话题目录首页"
      skeleton={{ columns: 3, count: 9, heightClass: 'h-24' }}
      pagination={pagination}
      paginationTestId="topics-hub-pagination"
      buildPageHref={buildTopicsIndexHref}
      onChangePage={onChangePage}
    >
      <ul
        data-testid="topics-hub-list"
        className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3"
      >
        {topics.map((topic, index) => {
          const rank = (pagination.page - 1) * pagination.limit + index + 1;
          const href = buildTopicHref(topic.tag);
          return (
            <li key={topic.tag}>
              <a
                href={href}
                onClick={(e) =>
                  handleClientNavigation(e, () => onSelectTag(topic.tag))
                }
                className="group flex h-full flex-col justify-between rounded-2xl border border-line-subtle bg-surface p-4 shadow-card transition hover:border-accent/40 hover:bg-surface-elevated"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-1.5">
                    <Hash className="h-4 w-4 shrink-0 text-accent-text" />
                    <span className="truncate text-sm font-bold text-ink-primary group-hover:text-accent-text">
                      {topic.tag}
                    </span>
                  </div>
                  <span className="shrink-0 rounded-full bg-surface-subtle px-2 py-0.5 text-[11px] font-semibold tabular-nums text-ink-muted">
                    #{rank}
                  </span>
                </div>
                <div className="mt-3 flex items-center justify-between text-xs text-ink-muted tabular-nums">
                  <span>{topic.postsCount} 条公开动态</span>
                  <span>热度 {topic.heatScore}</span>
                </div>
              </a>
            </li>
          );
        })}
      </ul>
    </DirectoryPageShell>
  );
}
