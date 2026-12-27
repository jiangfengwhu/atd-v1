import { Sparkles, Users } from 'lucide-react';
import { AvatarBadge } from '@/components/AvatarBadge';
import {
  DirectoryPageShell,
  DirectoryPaginationNav,
  useDirectoryPagination,
} from '@/components/DirectoryPageShell';
import { OfficialBadge } from '@/components/OfficialBadge';
import type { UserStarterPackItem } from '@/lib/api';
import { getStarterPacksDirectory } from '@/lib/feedApi';
import {
  buildStarterPackHref,
  buildStarterPacksIndexHref,
  buildUserHref,
  handleClientNavigation,
} from '@/lib/routes';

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
  return (
    <DirectoryPaginationNav
      currentPage={currentPage}
      totalPages={totalPages}
      onChangePage={onChangePage}
      buildPageHref={buildStarterPacksIndexHref}
      testId="starter-packs-pagination"
    />
  );
}

async function fetchStarterPacksPage(page: number, limit: number) {
  const res = await getStarterPacksDirectory(page, limit);
  return {
    items: res.packs,
    pagination: res.pagination,
  };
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
  const {
    items: packs,
    pagination,
    loading,
    error,
    isOutOfRange,
    reload,
  } = useDirectoryPagination<UserStarterPackItem>({
    page,
    fetchPage: fetchStarterPacksPage,
    fallbackErrorMessage: '加载推荐关注包目录失败',
    onPaginationMetaChange,
  });

  return (
    <DirectoryPageShell
      testId="starter-packs-directory-view"
      ariaLabel="推荐关注包目录"
      breadcrumbLabel="关注包目录"
      title="推荐关注包目录"
      icon={<Sparkles className="h-4 w-4" />}
      description={
        <>
          发现社区成员整理的优质创作者清单，共{' '}
          <span className="font-semibold tabular-nums text-ink-primary">
            {pagination.total}
          </span>{' '}
          个公开关注包，进入详情即可一键全部关注
        </>
      }
      onGoFeed={onGoFeed}
      loading={loading}
      error={error}
      onRetry={reload}
      isEmpty={packs.length === 0}
      isOutOfRange={isOutOfRange}
      emptyMessage="暂无公开推荐关注包"
      outOfRangeMessage="当前页码超出范围，暂无关注包"
      homeHref={buildStarterPacksIndexHref(1)}
      backHomeLabel="返回关注包目录首页"
      skeleton={{ columns: 2, count: 6, heightClass: 'h-40' }}
      pagination={pagination}
      paginationTestId="starter-packs-pagination"
      buildPageHref={buildStarterPacksIndexHref}
      onChangePage={onChangePage}
    >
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
                    handleClientNavigation(e, () => onOpenStarterPack(pack.id))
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
    </DirectoryPageShell>
  );
}
