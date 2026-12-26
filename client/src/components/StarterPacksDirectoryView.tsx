import { buildPaginationWindow } from '@shared/pagination';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  Sparkles,
  Users,
} from 'lucide-react';
import * as React from 'react';
import { AvatarBadge } from '@/components/AvatarBadge';
import { OfficialBadge } from '@/components/OfficialBadge';
import { Button } from '@/components/ui/button';
import {
  ApiError,
  api,
  type StarterPacksDirectoryResponse,
  type UserStarterPackItem,
} from '@/lib/api';
import {
  buildStarterPackHref,
  buildStarterPacksIndexHref,
  buildUserHref,
  handleClientNavigation,
} from '@/lib/routes';

const SKELETON_KEYS = ['sp1', 'sp2', 'sp3', 'sp4', 'sp5', 'sp6'] as const;

export interface StarterPacksPaginationNavProps {
  currentPage: number;
  totalPages: number;
  onChangePage: (page: number) => void;
}

export function StarterPacksPaginationNav({
  currentPage,
  totalPages,
  onChangePage,
}: StarterPacksPaginationNavProps) {
  const paginationWindow = buildPaginationWindow(currentPage, totalPages);
  if (paginationWindow.items.length === 0) {
    return null;
  }

  return (
    <nav
      aria-label="分页导航"
      data-testid="starter-packs-pagination"
      className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-line-subtle bg-surface px-4 py-3 text-sm shadow-card"
    >
      {paginationWindow.prevPage !== null ? (
        <a
          href={buildStarterPacksIndexHref(paginationWindow.prevPage)}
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
              href={buildStarterPacksIndexHref(item.page)}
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
          href={buildStarterPacksIndexHref(paginationWindow.nextPage)}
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

export interface StarterPacksDirectoryViewProps {
  page: number;
  onChangePage: (page: number) => void;
  onOpenStarterPack: (packId: string) => void;
  onOpenUserProfile: (userId: string) => void;
  onGoFeed: () => void;
  onPaginationMetaChange?: (meta: {
    page: number;
    totalPages: number;
    total?: number;
    isOutOfRange: boolean;
  }) => void;
}

export function StarterPacksDirectoryView({
  page,
  onChangePage,
  onOpenStarterPack,
  onOpenUserProfile,
  onGoFeed,
  onPaginationMetaChange,
}: StarterPacksDirectoryViewProps) {
  const [packs, setPacks] = React.useState<UserStarterPackItem[]>([]);
  const [pagination, setPagination] = React.useState<
    StarterPacksDirectoryResponse['pagination']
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
      const res = await api.getStarterPacksDirectory(targetPage, 24);
      if (reqId !== requestIdRef.current) return;
      setPacks(res.packs);
      setPagination(res.pagination);
      onPaginationMetaChangeRef.current?.({
        page: targetPage,
        totalPages: res.pagination.totalPages,
        total: res.pagination.total,
        isOutOfRange: targetPage > 1 && targetPage > res.pagination.totalPages,
      });
    } catch (err) {
      if (reqId !== requestIdRef.current) return;
      setError(
        err instanceof ApiError ? err.message : '加载推荐关注包目录失败',
      );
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
      data-testid="starter-packs-directory-view"
      aria-label="推荐关注包目录"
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
            关注包目录
          </span>
        </nav>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="flex items-center gap-2 text-xl font-extrabold tracking-tight text-ink-primary">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-accent-soft text-accent-text">
                <Sparkles className="h-4 w-4" />
              </span>
              <span>推荐关注包目录</span>
            </h1>
            <p className="mt-1.5 text-sm text-ink-secondary">
              发现社区成员整理的优质创作者清单，共{' '}
              <span className="font-semibold tabular-nums text-ink-primary">
                {pagination.total}
              </span>{' '}
              个公开关注包，进入详情即可一键全部关注
            </p>
          </div>
        </div>
      </header>

      {loading ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {SKELETON_KEYS.map((key) => (
            <div
              key={key}
              className="h-40 animate-pulse rounded-2xl border border-line-subtle bg-surface p-4"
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
      ) : packs.length === 0 ? (
        <div className="rounded-2xl border border-line-subtle bg-surface p-8 text-center shadow-card">
          <p className="text-sm text-ink-secondary">
            {isOutOfRange
              ? '当前页码超出范围，暂无关注包'
              : '暂无公开推荐关注包'}
          </p>
          {isOutOfRange && (
            <div className="mt-4 flex items-center justify-center gap-3">
              <a
                href={buildStarterPacksIndexHref(1)}
                onClick={(e) =>
                  handleClientNavigation(e, () => onChangePage(1))
                }
                className="inline-flex items-center rounded-xl border border-line-subtle bg-surface-elevated px-3.5 py-2 text-xs font-semibold text-ink-primary hover:bg-surface-muted"
              >
                返回关注包目录首页
              </a>
            </div>
          )}
        </div>
      ) : (
        <ul
          data-testid="starter-packs-directory-list"
          className="grid grid-cols-1 gap-3 sm:grid-cols-2"
        >
          {packs.map((pack) => {
            const packHref = buildStarterPackHref(pack.id);
            const creatorHref = buildUserHref(pack.creator.id);
            const previewMembers = pack.previewMembers ?? [];
            return (
              <li
                key={pack.id}
                data-testid={`starter-pack-directory-card-${pack.id}`}
                className="flex flex-col justify-between rounded-2xl border border-line-subtle bg-surface p-4 shadow-card transition hover:border-accent/40 hover:bg-surface-elevated"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <a
                      href={packHref}
                      onClick={(e) =>
                        handleClientNavigation(e, () =>
                          onOpenStarterPack(pack.id),
                        )
                      }
                      className="line-clamp-1 text-base font-bold text-ink-primary hover:text-accent-text hover:underline"
                    >
                      {pack.title}
                    </a>
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-surface-subtle px-2 py-0.5 text-[11px] font-semibold tabular-nums text-ink-muted">
                      <Users className="h-3 w-3" />
                      {pack.membersCount} 位
                    </span>
                  </div>

                  {pack.description && (
                    <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-ink-secondary">
                      {pack.description}
                    </p>
                  )}

                  {previewMembers.length > 0 && (
                    <div className="mt-3 flex items-center gap-2">
                      <div className="flex -space-x-2">
                        {previewMembers.slice(0, 5).map((member) => (
                          <div
                            key={member.id}
                            className="rounded-full ring-2 ring-surface"
                            title={member.nickname}
                          >
                            <AvatarBadge
                              seed={member.avatarSeed}
                              nickname={member.nickname}
                              avatarUrl={member.avatarUrl}
                              size="sm"
                            />
                          </div>
                        ))}
                      </div>
                      <span className="truncate text-[11px] text-ink-muted">
                        {previewMembers
                          .slice(0, 3)
                          .map((m) => m.nickname)
                          .join('、')}
                        {pack.membersCount > 3 ? ' 等' : ''}
                      </span>
                    </div>
                  )}
                </div>

                <div className="mt-4 flex items-center justify-between gap-2 border-t border-line-subtle pt-3">
                  <a
                    href={creatorHref}
                    onClick={(e) =>
                      handleClientNavigation(e, () =>
                        onOpenUserProfile(pack.creator.id),
                      )
                    }
                    className="flex min-w-0 items-center gap-2 text-xs text-ink-secondary hover:text-accent-text"
                  >
                    <AvatarBadge
                      seed={pack.creator.avatarSeed}
                      nickname={pack.creator.nickname}
                      avatarUrl={pack.creator.avatarUrl}
                      size="sm"
                    />
                    <span className="truncate font-medium">
                      {pack.creator.nickname}
                    </span>
                    {pack.creator.isOfficial && (
                      <OfficialBadge
                        label={pack.creator.officialBadge}
                        size="sm"
                      />
                    )}
                  </a>

                  <a
                    href={packHref}
                    onClick={(e) =>
                      handleClientNavigation(e, () =>
                        onOpenStarterPack(pack.id),
                      )
                    }
                    className="shrink-0 rounded-full bg-accent-soft px-3 py-1 text-xs font-semibold text-accent-text transition hover:bg-accent-soft/80"
                  >
                    查看详情
                  </a>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {!loading && !error && pagination.totalPages > 1 && !isOutOfRange && (
        <StarterPacksPaginationNav
          currentPage={pagination.page}
          totalPages={pagination.totalPages}
          onChangePage={onChangePage}
        />
      )}
    </section>
  );
}
