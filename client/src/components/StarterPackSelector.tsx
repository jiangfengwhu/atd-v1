import {
  Check,
  CheckSquare,
  Hash,
  Loader2,
  RefreshCw,
  Sparkles,
  Square,
  UserPlus,
  Users,
} from 'lucide-react';
import * as React from 'react';
import { AvatarBadge } from '@/components/AvatarBadge';
import { OfficialBadge } from '@/components/OfficialBadge';
import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import type { ShowToastFn } from '@/components/ui/toast';
import type { BatchFollowResponse, StarterPackItem } from '@/lib/api';
import { ApiError } from '@/lib/apiClient';
import { getStarterPacks } from '@/lib/feedApi';
import { buildUserHref, handleClientNavigation } from '@/lib/routes';
import { followUsersBatch } from '@/lib/userApi';
import { cn } from '@/lib/utils';

const MAX_BATCH_SELECTION = 30;

export interface StarterPackSelectorProps {
  mode: 'wizard' | 'inline';
  refreshKey?: number;
  onFollowed?: (result: BatchFollowResponse) => void;
  onOpenUserProfile?: (userId: string) => void;
  onToast?: ShowToastFn;
}

export function StarterPackSelector({
  mode,
  refreshKey = 0,
  onFollowed,
  onOpenUserProfile,
  onToast,
}: StarterPackSelectorProps) {
  const [packs, setPacks] = React.useState<StarterPackItem[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [activePackId, setActivePackId] = React.useState<string>('');
  const [selectedIds, setSelectedIds] = React.useState<Set<string>>(
    () => new Set(),
  );
  const [submitting, setSubmitting] = React.useState(false);
  const [actionError, setActionError] = React.useState<string | null>(null);
  const [actionNotice, setActionNotice] = React.useState<string | null>(null);

  const loadPacks = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    setActionError(null);
    setActionNotice(null);
    try {
      const res = await getStarterPacks({
        limit: 4,
        usersPerPack: mode === 'wizard' ? 6 : 6,
      });
      setPacks(res.packs);
      if (res.packs.length > 0) {
        const firstPack = res.packs[0];
        setActivePackId(firstPack.id);
        setSelectedIds(
          new Set(
            firstPack.users.slice(0, MAX_BATCH_SELECTION).map((u) => u.id),
          ),
        );
      } else {
        setActivePackId('');
        setSelectedIds(new Set());
      }
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : '加载话题入门包失败，请重试',
      );
    } finally {
      setLoading(false);
    }
  }, [mode]);

  React.useEffect(() => {
    void refreshKey;
    loadPacks();
  }, [loadPacks, refreshKey]);

  const activePack =
    packs.find((p) => p.id === activePackId) ?? packs[0] ?? null;

  const isPackAllSelected = React.useCallback(
    (pack: StarterPackItem) =>
      pack.users.length > 0 && pack.users.every((u) => selectedIds.has(u.id)),
    [selectedIds],
  );

  const toggleUser = (userId: string) => {
    setActionError(null);
    setActionNotice(null);
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(userId)) {
        next.delete(userId);
      } else {
        if (next.size >= MAX_BATCH_SELECTION) {
          setActionError(`单次最多选择 ${MAX_BATCH_SELECTION} 位创作者`);
          return prev;
        }
        next.add(userId);
      }
      return next;
    });
  };

  const togglePackSelection = (pack: StarterPackItem) => {
    setActionError(null);
    setActionNotice(null);
    setSelectedIds((prev) => {
      const next = new Set(prev);
      const allSelected =
        pack.users.length > 0 && pack.users.every((u) => next.has(u.id));
      if (allSelected) {
        for (const u of pack.users) {
          next.delete(u.id);
        }
      } else {
        for (const u of pack.users) {
          if (next.size >= MAX_BATCH_SELECTION && !next.has(u.id)) {
            setActionError(`单次最多选择 ${MAX_BATCH_SELECTION} 位创作者`);
            break;
          }
          next.add(u.id);
        }
      }
      return next;
    });
  };

  const submitBatchFollow = async (targetIds: string[]) => {
    const uniqueIds = Array.from(new Set(targetIds)).slice(
      0,
      MAX_BATCH_SELECTION,
    );
    if (uniqueIds.length === 0 || submitting) return;

    setSubmitting(true);
    setActionError(null);
    setActionNotice(null);
    try {
      const res = await followUsersBatch(uniqueIds);
      const followedSet = new Set(res.followedUserIds);
      const requestedSet = new Set(res.requestedUserIds ?? []);
      const alreadyFollowingSet = new Set(res.alreadyFollowingUserIds ?? []);
      const confirmedHandledSet = new Set([
        ...followedSet,
        ...requestedSet,
        ...alreadyFollowingSet,
      ]);
      const requestedCount = res.requestedCount ?? requestedSet.size;
      const skippedCount =
        res.skippedUserIds?.length ??
        Math.max(
          0,
          uniqueIds.length -
            followedSet.size -
            requestedSet.size -
            alreadyFollowingSet.size,
        );

      setPacks((prev) =>
        prev
          .map((pack) => ({
            ...pack,
            users: pack.users.filter((u) => !confirmedHandledSet.has(u.id)),
          }))
          .filter((pack) => pack.users.length > 0),
      );
      setSelectedIds((prev) => {
        const next = new Set(prev);
        for (const id of uniqueIds) {
          next.delete(id);
        }
        return next;
      });

      if (res.followedCount === 0 && requestedCount > 0) {
        const notice =
          skippedCount > 0
            ? `已向 ${requestedCount} 位私密账号发送关注申请，${skippedCount} 位因拉黑或账号不可用被跳过。`
            : `已向 ${requestedCount} 位私密账号发送关注申请，对方批准后将自动加入关注列表。`;
        setActionNotice(notice);
        onToast?.(notice);
      } else if (res.followedCount === 0) {
        let notice: string;
        if (skippedCount > 0 && alreadyFollowingSet.size > 0) {
          notice = `未新增关注：${alreadyFollowingSet.size} 位作者已关注，${skippedCount} 位因拉黑或账号不可用被跳过。你可以继续调整勾选或手动关闭。`;
        } else if (skippedCount > 0) {
          notice = `未新增关注：所选 ${skippedCount} 位作者因拉黑或账号不可用无法关注，请调整勾选后重试。`;
        } else if (alreadyFollowingSet.size > 0) {
          notice = `所选 ${alreadyFollowingSet.size} 位作者均已关注，未新增关注，可继续选择其他创作者。`;
        } else {
          notice = '未新增关注，请调整勾选后重试或手动关闭。';
        }
        setActionNotice(notice);
        onToast?.(notice);
      } else if (requestedCount > 0) {
        const notice = `已直接关注 ${res.followedCount} 位作者，并向 ${requestedCount} 位私密账号发送关注申请。`;
        setActionNotice(notice);
        onToast?.(notice);
      }

      onFollowed?.(res);
    } catch (err) {
      const msg =
        err instanceof ApiError ? err.message : '批量关注失败，请稍后重试';
      setActionError(msg);
      onToast?.(msg);
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div data-testid={`starter-packs-loading-${mode}`} className="space-y-3">
        <div className="flex gap-2 overflow-hidden">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-8 w-24 shrink-0 animate-pulse rounded-full bg-surface-muted"
            />
          ))}
        </div>
        <div className="grid gap-2.5 sm:grid-cols-2">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="flex items-center gap-3 rounded-xl border border-line-subtle bg-surface-subtle p-3"
            >
              <div className="h-9 w-9 shrink-0 animate-pulse rounded-full bg-surface-muted" />
              <div className="flex-1 space-y-1.5">
                <div className="h-3.5 w-24 animate-pulse rounded bg-surface-muted" />
                <div className="h-3 w-36 animate-pulse rounded bg-surface-muted/70" />
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <Banner
        variant="danger"
        className="rounded-xl bg-surface p-5 text-center"
      >
        <p className="text-xs font-medium text-danger-fg">{error}</p>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={loadPacks}
          className="mt-3"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          重新加载
        </Button>
      </Banner>
    );
  }

  if (packs.length === 0) {
    return (
      <div className="space-y-3">
        {actionNotice && (
          <Banner data-testid="starter-packs-feedback" variant="warning">
            {actionNotice}
          </Banner>
        )}
        <div className="rounded-xl border border-dashed border-line-strong bg-surface-subtle/60 px-4 py-8 text-center">
          <Users className="mx-auto h-7 w-7 text-ink-muted" />
          <p className="mt-2 text-xs font-semibold text-ink-primary">
            暂无更多未关注的推荐创作者
          </p>
          <p className="mt-1 text-[11px] text-ink-secondary">
            你可以先去「最新」动态广场探索社区内容
          </p>
        </div>
      </div>
    );
  }

  return (
    <div
      data-testid={`starter-packs-${mode}`}
      className="space-y-3.5 text-left"
    >
      {/* Topic Pack Tabs */}
      <div
        role="tablist"
        aria-label="话题入门包列表"
        className="flex flex-wrap gap-1.5"
      >
        {packs.map((pack) => {
          const isActive = activePack?.id === pack.id;
          const packSelectedCount = pack.users.filter((u) =>
            selectedIds.has(u.id),
          ).length;
          return (
            <button
              key={pack.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              data-testid={`starter-pack-tab-${pack.tag}`}
              onClick={() => setActivePackId(pack.id)}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition',
                isActive
                  ? 'border-accent bg-accent text-accent-foreground shadow-sm'
                  : 'border-line-subtle bg-surface-subtle text-ink-secondary hover:border-line-strong hover:text-ink-primary',
              )}
            >
              <Hash className="h-3 w-3 opacity-80" />
              <span className="max-w-[120px] truncate">{pack.tag}</span>
              {packSelectedCount > 0 && (
                <span
                  className={cn(
                    'rounded-full px-1.5 py-0.2 text-[10px] font-bold tabular-nums',
                    isActive
                      ? 'bg-white/20 text-accent-foreground'
                      : 'bg-accent-soft text-accent-text',
                  )}
                >
                  {packSelectedCount}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Active Pack Header & Creator List */}
      {activePack && (
        <div className="rounded-2xl border border-line-subtle bg-surface-subtle/50 p-3.5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <Sparkles className="h-3.5 w-3.5 shrink-0 text-accent-text" />
                <h3 className="truncate text-sm font-bold text-ink-primary">
                  {activePack.title}
                </h3>
              </div>
              <p className="mt-0.5 text-[11px] text-ink-secondary">
                {activePack.description}
              </p>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              <Button
                type="button"
                variant="outline"
                size="sm"
                data-testid="starter-pack-toggle-all"
                disabled={submitting}
                onClick={() => togglePackSelection(activePack)}
                className="h-7 rounded-full px-2.5 text-[11px]"
              >
                {isPackAllSelected(activePack) ? (
                  <>
                    <CheckSquare className="h-3 w-3" />
                    取消全选
                  </>
                ) : (
                  <>
                    <Square className="h-3 w-3" />
                    全选本包
                  </>
                )}
              </Button>
            </div>
          </div>

          <ul
            className={cn(
              'grid min-w-0 grid-cols-1 gap-2',
              mode === 'wizard'
                ? 'max-h-[260px] overflow-y-auto pr-0.5 sm:grid-cols-2'
                : 'sm:grid-cols-2',
            )}
          >
            {activePack.users.map((creator) => {
              const checked = selectedIds.has(creator.id);
              return (
                <li
                  key={creator.id}
                  className={cn(
                    'flex min-w-0 items-center justify-between gap-2.5 overflow-hidden rounded-xl border p-2.5 transition',
                    checked
                      ? 'border-accent/60 bg-accent-soft/40'
                      : 'border-line-subtle bg-surface hover:border-line-strong',
                  )}
                >
                  <label
                    data-testid={`starter-pack-creator-${creator.id}`}
                    className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 text-left"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleUser(creator.id)}
                      className="sr-only"
                    />
                    <span
                      aria-hidden="true"
                      className={cn(
                        'flex h-4 w-4 shrink-0 items-center justify-center rounded border transition',
                        checked
                          ? 'border-accent bg-accent text-accent-foreground'
                          : 'border-line-strong bg-surface',
                      )}
                    >
                      {checked && <Check className="h-3 w-3 stroke-[3]" />}
                    </span>
                    <AvatarBadge
                      nickname={creator.nickname}
                      seed={creator.avatarSeed}
                      avatarUrl={creator.avatarUrl}
                      size="sm"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1">
                        {onOpenUserProfile ? (
                          <a
                            href={buildUserHref(creator.id)}
                            onClick={(e) => {
                              e.stopPropagation();
                              handleClientNavigation(e, () =>
                                onOpenUserProfile(creator.id),
                              );
                            }}
                            className="truncate text-xs font-bold text-ink-primary hover:underline"
                          >
                            {creator.nickname}
                          </a>
                        ) : (
                          <span className="truncate text-xs font-bold text-ink-primary">
                            {creator.nickname}
                          </span>
                        )}
                        {creator.isOfficial && (
                          <OfficialBadge label={creator.officialBadge} />
                        )}
                      </div>
                      <p className="truncate text-[11px] text-ink-muted">
                        {creator.bio ||
                          `${creator.followersCount} 粉丝 · ${
                            creator.topicPostsCount > 0
                              ? `本话题 ${creator.topicPostsCount} 篇`
                              : `${creator.postsCount} 动态`
                          }`}
                      </p>
                    </div>
                  </label>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {actionError && <Banner variant="danger">{actionError}</Banner>}
      {actionNotice && (
        <Banner data-testid="starter-packs-feedback" variant="warning">
          {actionNotice}
        </Banner>
      )}

      {/* Primary Batch Follow Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
        <p className="text-xs text-ink-secondary">
          已选择{' '}
          <span className="font-bold text-ink-primary tabular-nums">
            {selectedIds.size}
          </span>{' '}
          位创作者（跨话题自动去重）
        </p>
        <Button
          type="button"
          variant="gradient"
          size={mode === 'inline' ? 'sm' : 'default'}
          data-testid={`starter-packs-submit-${mode}`}
          disabled={submitting || selectedIds.size === 0}
          onClick={() => submitBatchFollow(Array.from(selectedIds))}
          className="rounded-xl"
        >
          {submitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              正在关注...
            </>
          ) : (
            <>
              <UserPlus className="h-4 w-4" />
              一键关注已选 ({selectedIds.size})
            </>
          )}
        </Button>
      </div>
    </div>
  );
}
