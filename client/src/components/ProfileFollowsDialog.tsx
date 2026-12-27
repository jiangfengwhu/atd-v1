import { Loader2, Lock, RefreshCw, RotateCcw, Search, X } from 'lucide-react';
import * as React from 'react';
import { AvatarBadge } from '@/components/AvatarBadge';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { FollowActionButton } from '@/components/FollowActionButton';
import { LoadMoreFooter } from '@/components/LoadMoreFooter';
import { OfficialBadge } from '@/components/OfficialBadge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import type { ShowToastFn } from '@/components/ui/toast';
import {
  computeFollowCountDeltaCorrection,
  computeOptimisticFollowState,
  resolveFollowToggleResponse,
  useFollowToggle,
} from '@/hooks/useFollowToggle';
import { usePaginatedList } from '@/hooks/usePaginatedList';
import type { FollowUserItem, UserProfile } from '@/lib/api';
import { ApiError } from '@/lib/apiClient';
import type { RequireAuthHandler } from '@/lib/authPrompt';
import { getFollows, getKnownFollowers, removeFollower } from '@/lib/userApi';
import { invalidateUserHoverCardCache } from '@/lib/userHoverCardCache';
import { cn } from '@/lib/utils';

export type ProfileFollowsModalType =
  'following' | 'followers' | 'known-followers';

export interface ProfileFollowsDialogProps {
  open: boolean;
  type: ProfileFollowsModalType;
  profileId: string;
  profileNickname: string;
  isSelfProfile: boolean;
  currentUser: UserProfile | null;
  onClose: () => void;
  onOpenUserProfile: (userId: string) => void;
  onSelfFollowingCountDelta: (delta: number) => void;
  onSelfFollowersCountChange: (followersCount: number) => void;
  onRequireAuth?: RequireAuthHandler;
  onToast?: ShowToastFn;
}

export function ProfileFollowsDialog({
  open,
  type,
  profileId,
  profileNickname,
  isSelfProfile,
  currentUser,
  onClose,
  onOpenUserProfile,
  onSelfFollowingCountDelta,
  onSelfFollowersCountChange,
  onRequireAuth,
  onToast,
}: ProfileFollowsDialogProps) {
  const [followsHiddenByServer, setFollowsHiddenByServer] =
    React.useState(false);
  const [followsSearchInput, setFollowsSearchInput] = React.useState('');
  const [followsDebouncedQuery, setFollowsDebouncedQuery] = React.useState('');
  const [followsRelationFilter, setFollowsRelationFilter] = React.useState<
    'all' | 'mutual' | 'not_following_back'
  >('all');
  const [removeFollowerTarget, setRemoveFollowerTarget] =
    React.useState<FollowUserItem | null>(null);
  const [removingFollowerId, setRemovingFollowerId] = React.useState<
    string | null
  >(null);
  const [removeFollowerError, setRemoveFollowerError] = React.useState<
    string | null
  >(null);
  const followsListScrollRef = React.useRef<HTMLDivElement | null>(null);

  const { isFollowPending, toggleFollow } = useFollowToggle({
    currentUser,
    onRequireAuth,
    onToast,
  });

  const isFollowsSearchableModal = type === 'following' || type === 'followers';
  const effectiveFollowsRelation = currentUser ? followsRelationFilter : 'all';
  const hasActiveFollowsFilter =
    isFollowsSearchableModal &&
    (followsDebouncedQuery.length > 0 || effectiveFollowsRelation !== 'all');

  const follows = usePaginatedList<FollowUserItem>({
    pageSize: 30,
    getId: (u) => u.id,
    defaultErrorMessage: '加载用户列表失败',
    fetchPage: async (offset, limit) => {
      if (!profileId || !open) {
        return { items: [], total: 0 };
      }
      const res =
        type === 'known-followers'
          ? await getKnownFollowers(profileId, limit, offset)
          : await getFollows(profileId, type, limit, offset, {
              q: followsDebouncedQuery || undefined,
              relation: currentUser ? followsRelationFilter : 'all',
            });
      setFollowsHiddenByServer(Boolean(res.hideCollections));
      return {
        items: res.users,
        total: res.total,
      };
    },
  });

  React.useEffect(() => {
    if (!isFollowsSearchableModal) return;
    const trimmed = followsSearchInput.trim();
    if (trimmed === followsDebouncedQuery) return;
    const timer = window.setTimeout(() => {
      setFollowsDebouncedQuery(trimmed);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [isFollowsSearchableModal, followsSearchInput, followsDebouncedQuery]);

  React.useEffect(() => {
    if (!currentUser && followsRelationFilter !== 'all') {
      setFollowsRelationFilter('all');
    }
  }, [currentUser, followsRelationFilter]);

  React.useEffect(() => {
    if (!profileId || !open) return;
    if (followsListScrollRef.current) {
      followsListScrollRef.current.scrollTop = 0;
    }
    void follows.loadInitial(async (offset, limit) => {
      const res =
        type === 'known-followers'
          ? await getKnownFollowers(profileId, limit, offset)
          : await getFollows(profileId, type, limit, offset, {
              q: followsDebouncedQuery || undefined,
              relation: effectiveFollowsRelation,
            });
      setFollowsHiddenByServer(Boolean(res.hideCollections));
      return {
        items: res.users,
        total: res.total,
      };
    });
  }, [
    profileId,
    open,
    type,
    followsDebouncedQuery,
    effectiveFollowsRelation,
    follows.loadInitial,
  ]);

  const resetFollowsModalFilters = React.useCallback(() => {
    setFollowsSearchInput('');
    setFollowsDebouncedQuery('');
    setFollowsRelationFilter('all');
  }, []);

  const handleClose = React.useCallback(() => {
    setRemoveFollowerTarget(null);
    setRemoveFollowerError(null);
    setFollowsHiddenByServer(false);
    resetFollowsModalFilters();
    follows.reset();
    onClose();
  }, [follows.reset, onClose, resetFollowsModalFilters]);

  const handleToggleModalFollow = async (
    targetUser: FollowUserItem,
    e: React.MouseEvent,
  ) => {
    e.stopPropagation();
    const targetId = targetUser.id;
    const {
      prevFollowing,
      prevRequested,
      nextFollowing,
      nextRequested,
      optimisticDelta,
    } = computeOptimisticFollowState(targetUser);

    await toggleFollow({
      targetId,
      prevFollowing,
      prevRequested,
      onOptimistic: () => {
        follows.setItems((prev) =>
          prev.map((item) =>
            item.id === targetId
              ? {
                  ...item,
                  isFollowing: nextFollowing,
                  hasRequestedFollow: nextRequested,
                }
              : item,
          ),
        );
        if (isSelfProfile && optimisticDelta !== 0) {
          onSelfFollowingCountDelta(optimisticDelta);
        }
      },
      onSuccess: (res) => {
        const resolved = resolveFollowToggleResponse(res);
        follows.setItems((prev) =>
          prev.map((item) =>
            item.id === targetId
              ? {
                  ...item,
                  isFollowing: resolved.following,
                  hasRequestedFollow: resolved.requested,
                  isPrivate: item.isPrivate || resolved.requested,
                }
              : item,
          ),
        );
        const deltaCorrection = computeFollowCountDeltaCorrection(
          prevFollowing,
          optimisticDelta,
          resolved.following,
        );
        if (isSelfProfile && deltaCorrection !== 0) {
          onSelfFollowingCountDelta(deltaCorrection);
        }
      },
      onRollback: () => {
        follows.setItems((prev) =>
          prev.map((item) =>
            item.id === targetId
              ? {
                  ...item,
                  isFollowing: prevFollowing,
                  hasRequestedFollow: prevRequested,
                }
              : item,
          ),
        );
        if (isSelfProfile && optimisticDelta !== 0) {
          onSelfFollowingCountDelta(-optimisticDelta);
        }
      },
    });
  };

  return (
    <>
      <Dialog
        open={open}
        onOpenChange={(v) => {
          if (!v) {
            if (removingFollowerId) return;
            handleClose();
          }
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>
              {type === 'following'
                ? '关注列表'
                : type === 'followers'
                  ? '粉丝列表'
                  : '共同关注'}
            </DialogTitle>
            <DialogDescription>
              {type === 'known-followers'
                ? `你关注的人中也关注了 ${profileNickname} 的用户`
                : `${profileNickname} 的社交关系`}
            </DialogDescription>
          </DialogHeader>

          {isFollowsSearchableModal && !followsHiddenByServer && (
            <div className="mt-3 space-y-2.5">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-muted" />
                <input
                  type="text"
                  value={followsSearchInput}
                  onChange={(e) => setFollowsSearchInput(e.target.value)}
                  placeholder="搜索昵称或简介..."
                  maxLength={64}
                  data-testid="follows-modal-search-input"
                  aria-label="搜索昵称或简介"
                  className="h-9 w-full rounded-xl border border-line-subtle bg-surface-subtle pl-8 pr-8 text-xs text-ink-primary placeholder:text-ink-muted focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
                />
                {followsSearchInput.length > 0 && (
                  <button
                    type="button"
                    data-testid="follows-modal-search-clear-btn"
                    aria-label="清空搜索词"
                    onClick={() => {
                      setFollowsSearchInput('');
                      setFollowsDebouncedQuery('');
                    }}
                    className="absolute right-2 top-1/2 inline-flex h-5 w-5 -translate-y-1/2 items-center justify-center rounded-full text-ink-muted transition hover:bg-surface-muted hover:text-ink-primary"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              {currentUser && (
                <div
                  role="tablist"
                  aria-label="关系筛选"
                  data-testid="follows-modal-relation-tabs"
                  className="flex flex-wrap items-center gap-1.5"
                >
                  {(
                    [
                      { value: 'all', label: '全部' },
                      { value: 'mutual', label: '互相关注' },
                      { value: 'not_following_back', label: '未回关' },
                    ] as const
                  ).map((tab) => {
                    const active = followsRelationFilter === tab.value;
                    return (
                      <button
                        key={tab.value}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        data-testid={`follows-modal-relation-${tab.value}`}
                        onClick={() => setFollowsRelationFilter(tab.value)}
                        className={cn(
                          'inline-flex items-center rounded-full px-3 py-1 text-xs font-medium transition',
                          active
                            ? 'bg-accent text-accent-foreground shadow-sm'
                            : 'bg-surface-subtle text-ink-secondary hover:bg-surface-muted hover:text-ink-primary',
                        )}
                      >
                        {tab.label}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {follows.loading ? (
            <div className="flex h-40 items-center justify-center">
              <Loader2 className="h-5 w-5 animate-spin text-accent" />
            </div>
          ) : follows.error ? (
            <div className="flex flex-col items-center justify-center py-10 text-center">
              <p className="text-xs font-medium text-danger-fg">
                {follows.error}
              </p>
              <Button
                variant="outline"
                size="sm"
                onClick={() => void follows.loadInitial()}
                className="mt-3 h-8 text-xs"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                重新加载
              </Button>
            </div>
          ) : followsHiddenByServer ? (
            <p
              data-testid="follows-modal-hidden-notice"
              className="py-10 text-center text-sm text-ink-muted"
            >
              该用户已隐藏关注与粉丝列表
            </p>
          ) : follows.items.length === 0 ? (
            hasActiveFollowsFilter ? (
              <div
                data-testid="follows-modal-empty-filtered"
                className="flex flex-col items-center justify-center gap-3 py-10 text-center"
              >
                <p className="text-sm text-ink-muted">没有匹配的账号</p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  data-testid="follows-modal-filter-reset-btn"
                  onClick={resetFollowsModalFilters}
                  className="h-8 gap-1.5 text-xs"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  重置筛选
                </Button>
              </div>
            ) : (
              <p className="py-10 text-center text-sm text-ink-muted">
                {type === 'following'
                  ? '还没有关注任何人'
                  : type === 'followers'
                    ? '还没有粉丝'
                    : '暂无共同关注'}
              </p>
            )
          ) : (
            <div
              ref={followsListScrollRef}
              className="mt-3 max-h-80 overflow-y-auto pr-1"
            >
              <ul className="space-y-2.5">
                {follows.items.map((u) => {
                  const isSelfItem = currentUser?.id === u.id;
                  const pending = isFollowPending(u.id);
                  return (
                    // biome-ignore lint/a11y/useSemanticElements: Interactive user row contains a nested follow button
                    <li
                      key={u.id}
                      tabIndex={0}
                      // biome-ignore lint/a11y/noNoninteractiveElementToInteractiveRole: User row supports keyboard activation alongside nested follow button
                      role="button"
                      onClick={() => {
                        handleClose();
                        onOpenUserProfile(u.id);
                      }}
                      onKeyDown={(e) => {
                        if (
                          e.target === e.currentTarget &&
                          (e.key === 'Enter' || e.key === ' ')
                        ) {
                          e.preventDefault();
                          handleClose();
                          onOpenUserProfile(u.id);
                        }
                      }}
                      className="flex cursor-pointer items-center justify-between gap-3 rounded-2xl border border-line-subtle bg-surface-subtle p-3 transition hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <AvatarBadge
                          nickname={u.nickname}
                          seed={u.avatarSeed}
                          avatarUrl={u.avatarUrl}
                          size="md"
                        />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="truncate text-sm font-semibold text-ink-primary">
                              {u.nickname}
                            </p>
                            {u.isPrivate && (
                              <span
                                data-testid="follows-modal-private-badge"
                                title="私密账号：新关注需经本人手动审批"
                                className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-accent-soft px-2 py-0.5 text-[10px] font-semibold text-accent-text"
                              >
                                <Lock className="h-2.5 w-2.5" />
                                私密
                              </span>
                            )}
                            {u.isOfficial && (
                              <OfficialBadge label={u.officialBadge} />
                            )}
                            {!isSelfItem &&
                              (u.isFollowing && u.followsYou ? (
                                <span
                                  data-testid="follows-modal-relation-badge"
                                  className="inline-flex shrink-0 items-center rounded-full bg-accent-soft px-2 py-0.5 text-[10px] font-medium text-accent-text"
                                >
                                  互相关注
                                </span>
                              ) : u.followsYou ? (
                                <span
                                  data-testid="follows-modal-relation-badge"
                                  className="inline-flex shrink-0 items-center rounded-full bg-accent-soft px-2 py-0.5 text-[10px] font-medium text-accent-text"
                                >
                                  关注了你
                                </span>
                              ) : null)}
                          </div>
                          <p className="truncate text-xs text-ink-muted">
                            {u.bio || '暂无个人简介'}
                          </p>
                        </div>
                      </div>
                      {!isSelfItem && (
                        <div className="flex shrink-0 items-center gap-1.5">
                          <FollowActionButton
                            isFollowing={u.isFollowing}
                            isRequested={Boolean(
                              !u.isFollowing && u.hasRequestedFollow,
                            )}
                            isPrivate={Boolean(u.isPrivate)}
                            followsYou={Boolean(u.followsYou)}
                            pending={pending}
                            stopKeyDownPropagation
                            testIdMap={{
                              following: 'follows-modal-following-btn',
                              requested: 'follows-modal-follow-pending-btn',
                              requestFollow: 'follows-modal-request-follow-btn',
                              follow: 'follows-modal-follow-btn',
                            }}
                            onClick={(e) => void handleToggleModalFollow(u, e)}
                            className="h-7 shrink-0 rounded-full px-3 text-[11px] font-semibold"
                          />
                          {type === 'followers' && isSelfProfile && (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              data-testid="follows-modal-remove-follower-btn"
                              aria-label={`移除粉丝 ${u.nickname}`}
                              disabled={removingFollowerId === u.id}
                              onClick={(e) => {
                                e.stopPropagation();
                                setRemoveFollowerError(null);
                                setRemoveFollowerTarget(u);
                              }}
                              onKeyDown={(e) => {
                                e.stopPropagation();
                              }}
                              className="h-7 shrink-0 rounded-full px-2.5 text-[11px] font-medium text-ink-muted hover:border-danger-border hover:bg-danger-bg/60 hover:text-danger-fg"
                            >
                              {removingFollowerId === u.id
                                ? '移除中...'
                                : '移除粉丝'}
                            </Button>
                          )}
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
              <LoadMoreFooter
                compact
                loadedCount={follows.items.length}
                total={follows.total}
                hasMore={follows.hasMore}
                loadingMore={follows.loadingMore}
                error={follows.loadMoreError}
                onLoadMore={follows.loadMore}
              />
            </div>
          )}
        </DialogContent>
      </Dialog>

      {removeFollowerTarget && (
        <ConfirmDialog
          open={Boolean(removeFollowerTarget)}
          onOpenChange={(nextOpen) => {
            if (!nextOpen && removingFollowerId) return;
            if (!nextOpen) {
              setRemoveFollowerTarget(null);
              setRemoveFollowerError(null);
            }
          }}
          title={`确认移除粉丝 ${removeFollowerTarget.nickname}？`}
          description="移除后对方将不再关注你；此操作不会拉黑对方，也不会取消你对对方的关注。"
          confirmLabel="确认移除"
          loading={removingFollowerId === removeFollowerTarget.id}
          error={removeFollowerError}
          testId="profile-remove-follower-confirm-dialog"
          onConfirm={async () => {
            if (!removeFollowerTarget || removingFollowerId) return;
            const target = removeFollowerTarget;
            setRemovingFollowerId(target.id);
            setRemoveFollowerError(null);
            try {
              const res = await removeFollower(target.id);
              invalidateUserHoverCardCache(target.id);
              follows.removeItem(target.id, true);
              onSelfFollowersCountChange(res.followersCount);
              setRemoveFollowerTarget(null);
              onToast?.(`已移除粉丝 ${target.nickname}`);
            } catch (err) {
              setRemoveFollowerError(
                err instanceof ApiError
                  ? err.message
                  : '移除粉丝失败，请稍后重试',
              );
            } finally {
              setRemovingFollowerId(null);
            }
          }}
        />
      )}
    </>
  );
}
