import * as Tabs from '@radix-ui/react-tabs';
import {
  Clock,
  Heart,
  Image as ImageIcon,
  Link2Off,
  Loader2,
  Lock,
  Quote,
  RefreshCw,
  Repeat2,
  RotateCcw,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import * as React from 'react';
import { AvatarBadge } from '@/components/AvatarBadge';
import { ContentWarningBanner } from '@/components/ContentWarningBanner';
import { LoadMoreFooter } from '@/components/LoadMoreFooter';
import { OfficialBadge } from '@/components/OfficialBadge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  SettingsDialogBody,
  SettingsDialogContent,
} from '@/components/ui/dialog';
import type { ShowToastFn } from '@/components/ui/toast';
import { useFollowToggle } from '@/hooks/useFollowToggle';
import { usePaginatedList } from '@/hooks/usePaginatedList';
import {
  ApiError,
  api,
  type PostInteractionTab,
  type PostInteractionUserItem,
  type PostItem,
  type PostQuoteInteractionItem,
  type UserProfile,
} from '@/lib/api';
import { cn, formatRelativeTime } from '@/lib/utils';

const INTERACTIONS_PAGE_SIZE = 20;

export interface PostInteractionsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  post: PostItem | null;
  initialTab: PostInteractionTab;
  currentUser: UserProfile | null;
  onRequireAuth: () => void;
  onOpenAuthor?: (userId: string) => void;
  onOpenPost?: (postId: string) => void;
  onQuoteDetachedChange?: (quotingPostId: string, detached: boolean) => void;
  onToast?: ShowToastFn;
}

export function PostInteractionsDialog({
  open,
  onOpenChange,
  post,
  initialTab,
  currentUser,
  onRequireAuth,
  onOpenAuthor,
  onOpenPost,
  onQuoteDetachedChange,
  onToast,
}: PostInteractionsDialogProps) {
  const postId = post?.id ?? null;
  const isOriginalAuthor = Boolean(
    currentUser && post && currentUser.id === post.author.id,
  );

  const [activeTab, setActiveTab] =
    React.useState<PostInteractionTab>(initialTab);
  const [quoteBusyIds, setQuoteBusyIds] = React.useState<Set<string>>(
    () => new Set(),
  );
  const [expandedQuoteIds, setExpandedQuoteIds] = React.useState<Set<string>>(
    () => new Set(),
  );
  const loadedTabsRef = React.useRef<Set<PostInteractionTab>>(new Set());
  const boundPostIdRef = React.useRef<string | null>(null);

  const likesList = usePaginatedList<PostInteractionUserItem>({
    pageSize: INTERACTIONS_PAGE_SIZE,
    getId: (item) => item.id,
    fetchPage: async (offset, limit) => {
      if (!postId) return { items: [], total: 0, hasMore: false };
      return api.getPostLikes(postId, { limit, offset });
    },
    defaultErrorMessage: '加载点赞列表失败，请稍后重试',
  });

  const repostsList = usePaginatedList<PostInteractionUserItem>({
    pageSize: INTERACTIONS_PAGE_SIZE,
    getId: (item) => item.id,
    fetchPage: async (offset, limit) => {
      if (!postId) return { items: [], total: 0, hasMore: false };
      return api.getPostReposts(postId, { limit, offset });
    },
    defaultErrorMessage: '加载转发列表失败，请稍后重试',
  });

  const quotesList = usePaginatedList<PostQuoteInteractionItem>({
    pageSize: INTERACTIONS_PAGE_SIZE,
    getId: (item) => item.id,
    fetchPage: async (offset, limit) => {
      if (!postId) return { items: [], total: 0, hasMore: false };
      return api.getPostQuotes(postId, { limit, offset });
    },
    defaultErrorMessage: '加载引用列表失败，请稍后重试',
  });

  const { isFollowPending, toggleFollow } = useFollowToggle({
    currentUser,
    onRequireAuth,
    onToast,
  });

  // Sync activeTab when opening with a specific tab
  React.useEffect(() => {
    if (open) {
      setActiveTab(initialTab);
    }
  }, [open, initialTab]);

  // Reset cached lists when dialog closes or target post changes
  const resetLikes = likesList.reset;
  const resetReposts = repostsList.reset;
  const resetQuotes = quotesList.reset;
  const resetDialogState = React.useCallback(() => {
    loadedTabsRef.current.clear();
    resetLikes();
    resetReposts();
    resetQuotes();
    setQuoteBusyIds(new Set());
    setExpandedQuoteIds(new Set());
  }, [resetLikes, resetReposts, resetQuotes]);

  React.useEffect(() => {
    if (!open || !postId) {
      boundPostIdRef.current = null;
      resetDialogState();
      return;
    }
    if (boundPostIdRef.current !== postId) {
      boundPostIdRef.current = postId;
      resetDialogState();
    }
  }, [open, postId, resetDialogState]);

  // Clear tab's requested marker on initial load error so switching back or retrying reloads cleanly
  React.useEffect(() => {
    if (likesList.error) {
      loadedTabsRef.current.delete('likes');
    }
  }, [likesList.error]);

  React.useEffect(() => {
    if (repostsList.error) {
      loadedTabsRef.current.delete('reposts');
    }
  }, [repostsList.error]);

  React.useEffect(() => {
    if (quotesList.error) {
      loadedTabsRef.current.delete('quotes');
    }
  }, [quotesList.error]);

  // Lazy-load the currently selected tab on demand
  const loadInitialLikes = likesList.loadInitial;
  const loadInitialReposts = repostsList.loadInitial;
  const loadInitialQuotes = quotesList.loadInitial;
  const loadTabInitial = React.useCallback(
    (tab: PostInteractionTab) => {
      loadedTabsRef.current.add(tab);
      if (tab === 'likes') {
        void loadInitialLikes();
      } else if (tab === 'reposts') {
        void loadInitialReposts();
      } else {
        void loadInitialQuotes();
      }
    },
    [loadInitialLikes, loadInitialReposts, loadInitialQuotes],
  );

  React.useEffect(() => {
    if (!open || !postId) return;
    if (loadedTabsRef.current.has(activeTab)) return;
    loadTabInitial(activeTab);
  }, [open, postId, activeTab, loadTabInitial]);

  const syncUserFollowInLists = React.useCallback(
    (
      targetId: string,
      updater: (item: PostInteractionUserItem) => PostInteractionUserItem,
    ) => {
      const apply = (prev: PostInteractionUserItem[]) =>
        prev.map((item) => (item.id === targetId ? updater(item) : item));
      likesList.setItems(apply);
      repostsList.setItems(apply);
    },
    [likesList.setItems, repostsList.setItems],
  );

  const handleToggleUserFollow = React.useCallback(
    async (targetUser: PostInteractionUserItem, e: React.MouseEvent) => {
      e.stopPropagation();
      const targetId = targetUser.id;
      const prevFollowing = targetUser.isFollowing;
      const prevRequested = Boolean(
        !prevFollowing && targetUser.hasRequestedFollow,
      );
      const isPrivateTarget = Boolean(targetUser.isPrivate);
      const nextFollowing = prevFollowing ? false : !isPrivateTarget;
      const nextRequested = prevFollowing
        ? false
        : isPrivateTarget
          ? !prevRequested
          : false;

      await toggleFollow({
        targetId,
        prevFollowing,
        prevRequested,
        onOptimistic: () => {
          syncUserFollowInLists(targetId, (item) => ({
            ...item,
            isFollowing: nextFollowing,
            hasRequestedFollow: nextRequested,
          }));
        },
        onSuccess: (res) => {
          const resRequested = Boolean(
            !res.following &&
              (res.requested || res.followRequestStatus === 'pending'),
          );
          syncUserFollowInLists(targetId, (item) => ({
            ...item,
            isFollowing: res.following,
            hasRequestedFollow: resRequested,
            isPrivate: item.isPrivate || resRequested,
          }));
        },
        onRollback: () => {
          syncUserFollowInLists(targetId, (item) => ({
            ...item,
            isFollowing: prevFollowing,
            hasRequestedFollow: prevRequested,
          }));
        },
      });
    },
    [toggleFollow, syncUserFollowInLists],
  );

  const handleToggleQuoteDetach = React.useCallback(
    async (quote: PostQuoteInteractionItem, e: React.MouseEvent) => {
      e.stopPropagation();
      if (!postId || !isOriginalAuthor) return;
      if (!currentUser) {
        onRequireAuth();
        return;
      }
      if (quoteBusyIds.has(quote.id)) return;

      const nextDetached = !quote.isDetached;
      setQuoteBusyIds((prev) => {
        const next = new Set(prev);
        next.add(quote.id);
        return next;
      });

      try {
        if (nextDetached) {
          await api.detachQuote(postId, quote.id);
        } else {
          await api.restoreQuote(postId, quote.id);
        }
        quotesList.setItems((prev) =>
          prev.map((item) =>
            item.id === quote.id ? { ...item, isDetached: nextDetached } : item,
          ),
        );
        onQuoteDetachedChange?.(quote.id, nextDetached);
        onToast?.(nextDetached ? '已解除引用' : '已恢复引用');
      } catch (err) {
        onToast?.(
          err instanceof ApiError
            ? err.message
            : nextDetached
              ? '解除引用失败，请稍后重试'
              : '恢复引用失败，请稍后重试',
          'error',
        );
      } finally {
        setQuoteBusyIds((prev) => {
          const next = new Set(prev);
          next.delete(quote.id);
          return next;
        });
      }
    },
    [
      postId,
      isOriginalAuthor,
      currentUser,
      onRequireAuth,
      quoteBusyIds,
      quotesList.setItems,
      onQuoteDetachedChange,
      onToast,
    ],
  );

  const handleNavigateAuthor = React.useCallback(
    (userId: string) => {
      onOpenChange(false);
      onOpenAuthor?.(userId);
    },
    [onOpenChange, onOpenAuthor],
  );

  const handleNavigatePost = React.useCallback(
    (targetPostId: string) => {
      onOpenChange(false);
      onOpenPost?.(targetPostId);
    },
    [onOpenChange, onOpenPost],
  );

  const likesCountDisplay = likesList.hasLoaded
    ? likesList.total
    : (post?.likesCount ?? 0);
  const repostsCountDisplay = repostsList.hasLoaded
    ? repostsList.total
    : (post?.repostsCount ?? 0);
  const quotesCountDisplay = quotesList.hasLoaded
    ? quotesList.total
    : (post?.quotesCount ?? 0);

  const renderUserListTab = (
    list: typeof likesList,
    emptyText: string,
    tabKey: 'likes' | 'reposts',
  ) => {
    if (list.loading) {
      return (
        <div
          className="flex items-center justify-center py-10 text-ink-muted"
          data-testid={`interactions-loading-${tabKey}`}
        >
          <Loader2 className="h-5 w-5 animate-spin" />
        </div>
      );
    }

    if (list.error) {
      return (
        <div
          className="flex flex-col items-center justify-center gap-3 py-10 text-center"
          data-testid={`interactions-error-${tabKey}`}
        >
          <p className="text-xs text-danger-fg">{list.error}</p>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => loadTabInitial(tabKey)}
            className="gap-1.5"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            重试
          </Button>
        </div>
      );
    }

    if (list.items.length === 0) {
      return (
        <p
          className="py-10 text-center text-sm text-ink-muted"
          data-testid={`interactions-empty-${tabKey}`}
        >
          {emptyText}
        </p>
      );
    }

    return (
      <div className="space-y-1">
        <ul className="divide-y divide-line-subtle">
          {list.items.map((u) => {
            const isSelfItem = Boolean(currentUser && currentUser.id === u.id);
            const pending = isFollowPending(u.id);
            const isRequested = Boolean(!u.isFollowing && u.hasRequestedFollow);
            return (
              <li
                key={u.id}
                data-testid={`interaction-user-row-${u.id}`}
                className="flex items-center justify-between gap-3 py-3"
              >
                <button
                  type="button"
                  onClick={() => handleNavigateAuthor(u.id)}
                  className="flex min-w-0 flex-1 items-center gap-3 text-left transition-opacity hover:opacity-80"
                >
                  <AvatarBadge
                    nickname={u.nickname}
                    seed={u.avatarSeed}
                    avatarUrl={u.avatarUrl}
                    size="sm"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="truncate text-sm font-semibold text-ink-primary">
                        {u.nickname}
                      </span>
                      {u.isOfficial && (
                        <OfficialBadge label={u.officialBadge} />
                      )}
                      {u.followsYou && !isSelfItem && (
                        <span className="inline-flex shrink-0 items-center rounded-full bg-accent-soft px-2 py-0.5 text-[10px] font-medium text-accent-text">
                          关注了你
                        </span>
                      )}
                    </div>
                    <p className="truncate text-xs text-ink-muted">
                      {u.bio || formatRelativeTime(u.interactedAt)}
                    </p>
                  </div>
                </button>

                {!isSelfItem && (
                  <Button
                    type="button"
                    size="sm"
                    variant={
                      u.isFollowing || isRequested ? 'outline' : 'default'
                    }
                    data-testid={`interaction-follow-btn-${u.id}`}
                    title={isRequested ? '点击撤回关注申请' : undefined}
                    disabled={pending}
                    onClick={(e) => void handleToggleUserFollow(u, e)}
                    className="h-7 shrink-0 rounded-full px-3 text-[11px] font-semibold"
                  >
                    {pending ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : u.isFollowing ? (
                      <>
                        <UserCheck className="h-3 w-3" />
                        已关注
                      </>
                    ) : isRequested ? (
                      <>
                        <Clock className="h-3 w-3" />
                        已申请
                      </>
                    ) : u.isPrivate ? (
                      <>
                        <Lock className="h-3 w-3" />
                        {u.followsYou ? '申请回关' : '申请关注'}
                      </>
                    ) : (
                      <>
                        <UserPlus className="h-3 w-3" />
                        {u.followsYou ? '回关' : '关注'}
                      </>
                    )}
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
        <LoadMoreFooter
          compact
          loadedCount={list.items.length}
          total={list.total}
          hasMore={list.hasMore}
          loadingMore={list.loadingMore}
          error={list.loadMoreError}
          onLoadMore={list.loadMore}
        />
      </div>
    );
  };

  const renderQuotesTab = () => {
    if (quotesList.loading) {
      return (
        <div
          className="flex items-center justify-center py-10 text-ink-muted"
          data-testid="interactions-loading-quotes"
        >
          <Loader2 className="h-5 w-5 animate-spin" />
        </div>
      );
    }

    if (quotesList.error) {
      return (
        <div
          className="flex flex-col items-center justify-center gap-3 py-10 text-center"
          data-testid="interactions-error-quotes"
        >
          <p className="text-xs text-danger-fg">{quotesList.error}</p>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => loadTabInitial('quotes')}
            className="gap-1.5"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            重试
          </Button>
        </div>
      );
    }

    if (quotesList.items.length === 0) {
      return (
        <p
          className="py-10 text-center text-sm text-ink-muted"
          data-testid="interactions-empty-quotes"
        >
          还没有引用动态
        </p>
      );
    }

    return (
      <div className="space-y-2.5 py-1">
        <ul className="space-y-2.5">
          {quotesList.items.map((quote) => {
            const busy = quoteBusyIds.has(quote.id);
            const imageCount =
              quote.images && quote.images.length > 0
                ? quote.images.length
                : quote.imageUrl
                  ? 1
                  : 0;
            const trimmedContentWarning = (quote.contentWarning ?? '').trim();
            const hasContentWarning = trimmedContentWarning.length > 0;
            const isQuoteExpanded = expandedQuoteIds.has(quote.id);
            return (
              <li
                key={quote.id}
                data-testid={`interaction-quote-row-${quote.id}`}
                className={cn(
                  'rounded-2xl border border-line-subtle bg-surface-subtle/60 p-3.5 transition-colors hover:bg-surface-muted/60',
                  quote.isDetached && 'opacity-80',
                )}
              >
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => handleNavigateAuthor(quote.author.id)}
                    className="flex min-w-0 items-center gap-2.5 text-left transition-opacity hover:opacity-80"
                  >
                    <AvatarBadge
                      nickname={quote.author.nickname}
                      seed={quote.author.avatarSeed}
                      avatarUrl={quote.author.avatarUrl}
                      size="sm"
                    />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="truncate text-sm font-semibold text-ink-primary">
                          {quote.author.nickname}
                        </span>
                        {quote.author.isOfficial && (
                          <OfficialBadge label={quote.author.officialBadge} />
                        )}
                        {quote.isDetached && (
                          <span
                            data-testid={`interaction-quote-detached-badge-${quote.id}`}
                            className="inline-flex items-center gap-1 rounded-full border border-warning-border bg-warning-bg px-2 py-0.5 text-[10px] font-medium text-warning-fg"
                          >
                            已解除引用
                          </span>
                        )}
                      </div>
                      <span className="text-[11px] text-ink-muted">
                        {formatRelativeTime(quote.createdAt)}
                      </span>
                    </div>
                  </button>

                  {isOriginalAuthor && (
                    <Button
                      type="button"
                      size="sm"
                      variant={quote.isDetached ? 'outline' : 'ghost'}
                      disabled={busy}
                      data-testid={
                        quote.isDetached
                          ? `interaction-restore-quote-${quote.id}`
                          : `interaction-detach-quote-${quote.id}`
                      }
                      onClick={(e) => void handleToggleQuoteDetach(quote, e)}
                      className={cn(
                        'h-7 shrink-0 gap-1 rounded-full px-2.5 text-[11px] font-semibold',
                        !quote.isDetached &&
                          'text-danger-fg hover:bg-danger-bg hover:text-danger-fg',
                      )}
                    >
                      {busy ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : quote.isDetached ? (
                        <>
                          <RotateCcw className="h-3 w-3" />
                          恢复引用
                        </>
                      ) : (
                        <>
                          <Link2Off className="h-3 w-3" />
                          解除引用
                        </>
                      )}
                    </Button>
                  )}
                </div>

                <div className="mt-2 space-y-2">
                  {hasContentWarning && (
                    <ContentWarningBanner
                      warning={trimmedContentWarning}
                      expanded={isQuoteExpanded}
                      onToggle={() =>
                        setExpandedQuoteIds((prev) => {
                          const next = new Set(prev);
                          if (next.has(quote.id)) {
                            next.delete(quote.id);
                          } else {
                            next.add(quote.id);
                          }
                          return next;
                        })
                      }
                    />
                  )}
                  {(!hasContentWarning || isQuoteExpanded) && (
                    <button
                      type="button"
                      data-testid={`interaction-quote-body-${quote.id}`}
                      onClick={() => handleNavigatePost(quote.id)}
                      className="block w-full text-left"
                    >
                      <p className="line-clamp-3 whitespace-pre-wrap break-words text-sm text-ink-primary">
                        {quote.content || (imageCount > 0 ? '[图片动态]' : '')}
                      </p>
                      {imageCount > 0 && (
                        <span className="mt-1.5 inline-flex items-center gap-1 text-[11px] text-ink-muted">
                          <ImageIcon className="h-3 w-3" />
                          包含 {imageCount} 张图片
                        </span>
                      )}
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
        <LoadMoreFooter
          compact
          loadedCount={quotesList.items.length}
          total={quotesList.total}
          hasMore={quotesList.hasMore}
          loadingMore={quotesList.loadingMore}
          error={quotesList.loadMoreError}
          onLoadMore={quotesList.loadMore}
        />
      </div>
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <SettingsDialogContent
        data-testid="post-interactions-dialog"
        className="max-w-lg gap-4"
      >
        <DialogHeader className="pr-8">
          <DialogTitle>帖子互动明细</DialogTitle>
          <DialogDescription>
            查看点赞、转发与引用该帖子的用户及动态
          </DialogDescription>
        </DialogHeader>

        <Tabs.Root
          value={activeTab}
          onValueChange={(value) => setActiveTab(value as PostInteractionTab)}
          className="flex min-h-0 flex-1 flex-col gap-3"
        >
          <Tabs.List
            aria-label="互动类型"
            className="grid grid-cols-3 gap-1.5 rounded-xl border border-line-subtle bg-surface-subtle p-1"
          >
            <Tabs.Trigger
              value="likes"
              data-testid="interactions-tab-likes"
              className="inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-ink-secondary transition-colors hover:text-ink-primary data-[state=active]:bg-surface data-[state=active]:text-ink-primary data-[state=active]:shadow-sm"
            >
              <Heart className="h-3.5 w-3.5" />
              <span>点赞</span>
              <span className="tabular-nums text-[11px] text-ink-muted">
                {likesCountDisplay}
              </span>
            </Tabs.Trigger>
            <Tabs.Trigger
              value="reposts"
              data-testid="interactions-tab-reposts"
              className="inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-ink-secondary transition-colors hover:text-ink-primary data-[state=active]:bg-surface data-[state=active]:text-ink-primary data-[state=active]:shadow-sm"
            >
              <Repeat2 className="h-3.5 w-3.5" />
              <span>转发</span>
              <span className="tabular-nums text-[11px] text-ink-muted">
                {repostsCountDisplay}
              </span>
            </Tabs.Trigger>
            <Tabs.Trigger
              value="quotes"
              data-testid="interactions-tab-quotes"
              className="inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-ink-secondary transition-colors hover:text-ink-primary data-[state=active]:bg-surface data-[state=active]:text-ink-primary data-[state=active]:shadow-sm"
            >
              <Quote className="h-3.5 w-3.5" />
              <span>引用</span>
              <span className="tabular-nums text-[11px] text-ink-muted">
                {quotesCountDisplay}
              </span>
            </Tabs.Trigger>
          </Tabs.List>

          <SettingsDialogBody className="pr-1">
            <Tabs.Content value="likes" className="outline-none">
              {renderUserListTab(likesList, '还没有人点赞这条动态', 'likes')}
            </Tabs.Content>
            <Tabs.Content value="reposts" className="outline-none">
              {renderUserListTab(
                repostsList,
                '还没有人转发这条动态',
                'reposts',
              )}
            </Tabs.Content>
            <Tabs.Content value="quotes" className="outline-none">
              {renderQuotesTab()}
            </Tabs.Content>
          </SettingsDialogBody>
        </Tabs.Root>
      </SettingsDialogContent>
    </Dialog>
  );
}
