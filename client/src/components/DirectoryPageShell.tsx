import { buildPaginationWindow } from '@shared/pagination';
import { ArrowLeft, ChevronLeft, ChevronRight, RefreshCw } from 'lucide-react';
import * as React from 'react';
import { Button } from '@/components/ui/button';
import { ApiError } from '@/lib/apiClient';
import { handleClientNavigation } from '@/lib/routes';

export interface DirectoryPaginationNavProps {
  currentPage: number;
  totalPages: number;
  onChangePage: (page: number) => void;
  buildPageHref: (page: number) => string;
  testId: string;
}

export function DirectoryPaginationNav({
  currentPage,
  totalPages,
  onChangePage,
  buildPageHref,
  testId,
}: DirectoryPaginationNavProps) {
  const paginationWindow = buildPaginationWindow(currentPage, totalPages);
  if (paginationWindow.items.length === 0) {
    return null;
  }

  return (
    <nav
      aria-label="分页导航"
      data-testid={testId}
      className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-line-subtle bg-surface px-4 py-3 text-sm shadow-card"
    >
      {paginationWindow.prevPage !== null ? (
        <a
          href={buildPageHref(paginationWindow.prevPage)}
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
              href={buildPageHref(item.page)}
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
          href={buildPageHref(paginationWindow.nextPage)}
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

export interface DirectoryPaginationState {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasPrev: boolean;
  hasNext: boolean;
}

export interface DirectoryPaginationMeta {
  page: number;
  totalPages: number;
  total?: number;
  isOutOfRange: boolean;
}

export interface DirectoryPageResult<T> {
  items: T[];
  pagination: DirectoryPaginationState;
}

export interface UseDirectoryPaginationOptions<T> {
  page: number;
  limit?: number;
  fetchPage: (page: number, limit: number) => Promise<DirectoryPageResult<T>>;
  fallbackErrorMessage: string;
  onPaginationMetaChange?: (meta: DirectoryPaginationMeta) => void;
}

export function useDirectoryPagination<T>({
  page,
  limit = 24,
  fetchPage,
  fallbackErrorMessage,
  onPaginationMetaChange,
}: UseDirectoryPaginationOptions<T>) {
  const [items, setItems] = React.useState<T[]>([]);
  const [pagination, setPagination] = React.useState<DirectoryPaginationState>({
    page,
    limit,
    total: 0,
    totalPages: 1,
    hasPrev: false,
    hasNext: false,
  });
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const requestIdRef = React.useRef(0);
  const fetchPageRef = React.useRef(fetchPage);
  fetchPageRef.current = fetchPage;
  const fallbackErrorMessageRef = React.useRef(fallbackErrorMessage);
  fallbackErrorMessageRef.current = fallbackErrorMessage;
  const onPaginationMetaChangeRef = React.useRef(onPaginationMetaChange);
  onPaginationMetaChangeRef.current = onPaginationMetaChange;

  const loadDirectory = React.useCallback(
    async (targetPage: number) => {
      const reqId = ++requestIdRef.current;
      setLoading(true);
      setError(null);
      try {
        const res = await fetchPageRef.current(targetPage, limit);
        if (reqId !== requestIdRef.current) return;
        setItems(res.items);
        setPagination(res.pagination);
        onPaginationMetaChangeRef.current?.({
          page: targetPage,
          totalPages: res.pagination.totalPages,
          total: res.pagination.total,
          isOutOfRange:
            targetPage > 1 && targetPage > res.pagination.totalPages,
        });
      } catch (err) {
        if (reqId !== requestIdRef.current) return;
        setError(
          err instanceof ApiError
            ? err.message
            : fallbackErrorMessageRef.current,
        );
      } finally {
        if (reqId === requestIdRef.current) {
          setLoading(false);
        }
      }
    },
    [limit],
  );

  React.useEffect(() => {
    void loadDirectory(page);
  }, [page, loadDirectory]);

  const reload = React.useCallback(() => {
    void loadDirectory(page);
  }, [loadDirectory, page]);

  const isOutOfRange = page > 1 && page > pagination.totalPages;

  return {
    items,
    pagination,
    loading,
    error,
    isOutOfRange,
    reload,
  };
}

export interface DirectorySkeletonConfig {
  columns: 2 | 3;
  count: number;
  heightClass: string;
}

const SKELETON_GRID_CLASSES: Record<2 | 3, string> = {
  2: 'grid grid-cols-1 gap-3 sm:grid-cols-2',
  3: 'grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3',
};

export interface DirectoryPageShellProps {
  testId: string;
  ariaLabel: string;
  breadcrumbLabel: string;
  title: string;
  icon: React.ReactNode;
  description: React.ReactNode;
  onGoFeed: () => void;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  isEmpty: boolean;
  isOutOfRange: boolean;
  emptyMessage: string;
  outOfRangeMessage: string;
  homeHref: string;
  backHomeLabel: string;
  skeleton: DirectorySkeletonConfig;
  pagination: Pick<DirectoryPaginationState, 'page' | 'totalPages'>;
  paginationTestId: string;
  buildPageHref: (page: number) => string;
  onChangePage: (page: number) => void;
  children: React.ReactNode;
}

export function DirectoryPageShell({
  testId,
  ariaLabel,
  breadcrumbLabel,
  title,
  icon,
  description,
  onGoFeed,
  loading,
  error,
  onRetry,
  isEmpty,
  isOutOfRange,
  emptyMessage,
  outOfRangeMessage,
  homeHref,
  backHomeLabel,
  skeleton,
  pagination,
  paginationTestId,
  buildPageHref,
  onChangePage,
  children,
}: DirectoryPageShellProps) {
  const skeletonKeys = React.useMemo(
    () =>
      Array.from(
        { length: skeleton.count },
        (_, index) => `${testId}-skeleton-${index + 1}`,
      ),
    [skeleton.count, testId],
  );

  return (
    <section data-testid={testId} aria-label={ariaLabel} className="space-y-5">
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
            {breadcrumbLabel}
          </span>
        </nav>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="flex items-center gap-2 text-xl font-extrabold tracking-tight text-ink-primary">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-accent-soft text-accent-text">
                {icon}
              </span>
              <span>{title}</span>
            </h1>
            <p className="mt-1.5 text-sm text-ink-secondary">{description}</p>
          </div>
        </div>
      </header>

      {loading ? (
        <div className={SKELETON_GRID_CLASSES[skeleton.columns]}>
          {skeletonKeys.map((key) => (
            <div
              key={key}
              className={`${skeleton.heightClass} animate-pulse rounded-2xl border border-line-subtle bg-surface p-4`}
            />
          ))}
        </div>
      ) : error ? (
        <div className="rounded-2xl border border-line-subtle bg-surface p-6 text-center shadow-card">
          <p className="text-sm text-danger-fg">{error}</p>
          <Button
            variant="outline"
            size="sm"
            onClick={onRetry}
            className="mt-3"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            重新加载
          </Button>
        </div>
      ) : isEmpty ? (
        <div className="rounded-2xl border border-line-subtle bg-surface p-8 text-center shadow-card">
          <p className="text-sm text-ink-secondary">
            {isOutOfRange ? outOfRangeMessage : emptyMessage}
          </p>
          {isOutOfRange && (
            <div className="mt-4 flex items-center justify-center gap-3">
              <a
                href={homeHref}
                onClick={(e) =>
                  handleClientNavigation(e, () => onChangePage(1))
                }
                className="inline-flex items-center rounded-xl border border-line-subtle bg-surface-elevated px-3.5 py-2 text-xs font-semibold text-ink-primary hover:bg-surface-muted"
              >
                {backHomeLabel}
              </a>
            </div>
          )}
        </div>
      ) : (
        children
      )}

      {!loading && !error && pagination.totalPages > 1 && !isOutOfRange && (
        <DirectoryPaginationNav
          currentPage={pagination.page}
          totalPages={pagination.totalPages}
          onChangePage={onChangePage}
          buildPageHref={buildPageHref}
          testId={paginationTestId}
        />
      )}
    </section>
  );
}
