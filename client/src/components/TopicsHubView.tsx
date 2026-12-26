import { buildPaginationWindow } from '@shared/pagination';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Flame,
  Hash,
  RefreshCw,
} from 'lucide-react';
import * as React from 'react';
import { Button } from '@/components/ui/button';
import {
  ApiError,
  api,
  type TopicsDirectoryResponse,
  type TrendingTopicItem,
} from '@/lib/api';
import {
  buildTopicHref,
  buildTopicsIndexHref,
  handleClientNavigation,
} from '@/lib/routes';

const SKELETON_KEYS = [
  's1',
  's2',
  's3',
  's4',
  's5',
  's6',
  's7',
  's8',
  's9',
] as const;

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
  const paginationWindow = buildPaginationWindow(currentPage, totalPages);
  if (paginationWindow.items.length === 0) {
    return null;
  }

  return (
    <nav
      aria-label="分页导航"
      data-testid="topics-hub-pagination"
      className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-line-subtle bg-surface px-4 py-3 text-sm shadow-card"
    >
      {paginationWindow.prevPage !== null ? (
        <a
          href={buildTopicsIndexHref(paginationWindow.prevPage)}
          rel="prev"
          onClick={(e) => {
            const target = paginationWindow.prevPage;
            if (target !== null) {
              handleClientNavigation(e, () => onChangePage(target));
            }
          }}
          className="inline-flex items-center gap-1 rounded-xl px-3 py-1.5 font-semibold text-ink-primary transition hover:bg-surface-subtle"
        >
          <ChevronLeft className="h-4 w-4" />
          上一页
        </a>
      ) : (
        <span className="inline-flex items-center gap-1 px-3 py-1.5 text-ink-muted opacity-50">
          <ChevronLeft className="h-4 w-4" />
          上一页
        </span>
      )}

      <div className="flex flex-wrap items-center justify-center gap-1">
        {paginationWindow.items.map((item) => {
          if (item.type === 'ellipsis') {
            return (
              <span
                key={`ellipsis-${item.id}`}
                aria-hidden="true"
                className="inline-flex h-8 min-w-6 items-center justify-center px-1 text-xs font-medium text-ink-muted"
              >
                …
              </span>
            );
          }

          if (item.isCurrent) {
            return (
              <span
                key={item.page}
                aria-current="page"
                className="inline-flex h-8 min-w-8 items-center justify-center rounded-xl bg-accent px-2.5 text-xs font-bold tabular-nums text-white"
              >
                {item.page}
              </span>
            );
          }

          return (
            <a
              key={item.page}
              href={buildTopicsIndexHref(item.page)}
              aria-label={`第 ${item.page} 页`}
              onClick={(e) =>
                handleClientNavigation(e, () => onChangePage(item.page))
              }
              className="inline-flex h-8 min-w-8 items-center justify-center rounded-xl px-2.5 text-xs font-semibold tabular-nums text-ink-primary transition hover:bg-surface-subtle"
            >
              {item.page}
            </a>
          );
        })}
      </div>

      {paginationWindow.nextPage !== null ? (
        <a
          href={buildTopicsIndexHref(paginationWindow.nextPage)}
          rel="next"
          onClick={(e) => {
            const target = paginationWindow.nextPage;
            if (target !== null) {
              handleClientNavigation(e, () => onChangePage(target));
            }
          }}
          className="inline-flex items-center gap-1 rounded-xl px-3 py-1.5 font-semibold text-ink-primary transition hover:bg-surface-subtle"
        >
          下一页
          <ChevronRight className="h-4 w-4" />
        </a>
      ) : (
        <span className="inline-flex items-center gap-1 px-3 py-1.5 text-ink-muted opacity-50">
          下一页
          <ChevronRight className="h-4 w-4" />
        </span>
      )}
    </nav>
  );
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
  const [topics, setTopics] = React.useState<TrendingTopicItem[]>([]);
  const [pagination, setPagination] = React.useState<
    TopicsDirectoryResponse['pagination']
  >({
    page,
    limit: 24,
    total: 0,
    totalPages: 1,
    hasPrev: false,
    hasNext: false,
  });
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const requestIdRef = React.useRef(0);
  const onPaginationMetaChangeRef = React.useRef(onPaginationMetaChange);
  onPaginationMetaChangeRef.current = onPaginationMetaChange;

  const loadDirectory = React.useCallback(async (targetPage: number) => {
    const reqId = ++requestIdRef.current;
    setLoading(true);
    setError(null);
    try {
      const res = await api.getTopicsDirectory(targetPage, 24);
      if (reqId !== requestIdRef.current) return;
      setTopics(res.topics);
      setPagination(res.pagination);
      onPaginationMetaChangeRef.current?.({
        page: targetPage,
        totalPages: res.pagination.totalPages,
        isOutOfRange: targetPage > 1 && targetPage > res.pagination.totalPages,
      });
    } catch (err) {
      if (reqId !== requestIdRef.current) return;
      setError(err instanceof ApiError ? err.message : '加载热门话题目录失败');
    } finally {
      if (reqId === requestIdRef.current) {
        setLoading(false);
      }
    }
  }, []);

  React.useEffect(() => {
    void loadDirectory(page);
  }, [page, loadDirectory]);

  const isOutOfRange = page > 1 && page > pagination.totalPages;

  return (
    <section
      data-testid="topics-hub-view"
      aria-label="热门话题目录"
      className="space-y-5"
    >
      <header className="rounded-2xl border border-line-subtle bg-surface p-5 shadow-card">
        <nav
          aria-label="面包屑"
          className="mb-3 flex items-center gap-1.5 text-xs text-ink-muted"
        >
          <a
            href="/"
            onClick={(e) => handleClientNavigation(e, onGoFeed)}
            className="inline-flex items-center gap-1 font-medium text-ink-secondary hover:text-accent-text hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            首页
          </a>
          <span aria-hidden="true">/</span>
          <span aria-current="page" className="font-semibold text-ink-primary">
            话题目录
          </span>
        </nav>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="flex items-center gap-2 text-xl font-extrabold tracking-tight text-ink-primary">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-accent-soft text-accent-text">
                <Flame className="h-4 w-4" />
              </span>
              <span>热门话题目录</span>
            </h1>
            <p className="mt-1.5 text-sm text-ink-secondary">
              按话题热度与公开动态数聚合全站技术讨论，共{' '}
              <span className="font-semibold tabular-nums text-ink-primary">
                {pagination.total}
              </span>{' '}
              个热门话题
            </p>
          </div>
        </div>
      </header>

      {loading ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {SKELETON_KEYS.map((key) => (
            <div
              key={key}
              className="h-24 animate-pulse rounded-2xl border border-line-subtle bg-surface p-4"
            />
          ))}
        </div>
      ) : error ? (
        <div className="rounded-2xl border border-line-subtle bg-surface p-6 text-center shadow-card">
          <p className="text-sm text-danger-fg">{error}</p>
          <Button
            variant="outline"
            size="sm"
            onClick={() => void loadDirectory(page)}
            className="mt-3"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            重新加载
          </Button>
        </div>
      ) : topics.length === 0 ? (
        <div className="rounded-2xl border border-line-subtle bg-surface p-8 text-center shadow-card">
          <p className="text-sm text-ink-secondary">
            {isOutOfRange
              ? '当前页码超出范围，暂无话题'
              : '暂无可展示的热门话题'}
          </p>
          {isOutOfRange && (
            <div className="mt-4 flex items-center justify-center gap-3">
              <a
                href={buildTopicsIndexHref(1)}
                onClick={(e) =>
                  handleClientNavigation(e, () => onChangePage(1))
                }
                className="inline-flex items-center rounded-xl border border-line-subtle bg-surface-elevated px-3.5 py-2 text-xs font-semibold text-ink-primary hover:bg-surface-muted"
              >
                返回话题目录首页
              </a>
            </div>
          )}
        </div>
      ) : (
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
      )}

      {!loading && !error && pagination.totalPages > 1 && !isOutOfRange && (
        <TopicsHubPaginationNav
          currentPage={pagination.page}
          totalPages={pagination.totalPages}
          onChangePage={onChangePage}
        />
      )}
    </section>
  );
}
