import {
  Bookmark,
  Folder,
  FolderPlus,
  Loader2,
  Lock,
  Plus,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import * as React from 'react';
import { BookmarkCollectionPickerDialog } from '@/components/BookmarkCollectionPickerDialog';
import { BookmarkCollectionsManagerDialog } from '@/components/BookmarkCollectionsManagerDialog';
import { LoadMoreFooter } from '@/components/LoadMoreFooter';
import { PostCard } from '@/components/PostCard';
import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { ShowToastFn } from '@/components/ui/toast';
import { usePaginatedList } from '@/hooks/usePaginatedList';
import {
  applyOptimisticToggleInList,
  applyPostSyncToList,
  type PostSyncState,
  patchPostInList,
  type ShareSyncState,
  usePostActions,
} from '@/hooks/usePostActions';
import { useThreadMuteToggle } from '@/hooks/useThreadMuteToggle';
import type {
  BookmarkCollectionItem,
  PollSummary,
  PostItem,
  ShareChannel,
  UserProfile,
} from '@/lib/api';
import type { RequireAuthHandler } from '@/lib/authPrompt';
import {
  createUndoUnbookmarkHandler,
  formatRestoreBookmarkToastMessage,
  formatUnbookmarkToastMessage,
  shouldRestorePostIntoCollectionFilter,
} from '@/lib/bookmarkUndo';
import { listBookmarkCollections, toggleBookmark } from '@/lib/feedApi';
import {
  buildPostCardAuthorAndSafetyProps,
  type PostCardAuthorAndSafetyCallbacks,
} from '@/lib/postCardActions';
import {
  applyThreadMuteStateToPosts,
  filterPostsExcludingSafetyUser,
  isBulkSafetyImportAction,
  isMutedWordSafetyAction,
  isThreadMuteSafetyAction,
  shouldHidePostForSafetyUser,
  useSafetySync,
} from '@/lib/safetySync';
import { getUserActivity } from '@/lib/userApi';
import { cn } from '@/lib/utils';

interface BookmarksViewProps extends PostCardAuthorAndSafetyCallbacks {
  hidden?: boolean;
  currentUser: UserProfile;
  currentUserPinnedCount?: number;
  refreshKey?: number;
  shareSync?: ShareSyncState | null;
  postSync?: PostSyncState | null;
  onRequireAuth?: RequireAuthHandler;
  onOpenPost: (postId: string) => void;
  onOpenAuthor: (userId: string) => void;
  onSelectTag: (tag: string) => void;
  onQuotePost?: (post: PostItem) => void;
  onDetachQuote?: (
    quotedPostId: string,
    quotingPostId: string,
  ) => Promise<void> | void;
  onRestoreQuote?: (
    quotedPostId: string,
    quotingPostId: string,
  ) => Promise<void> | void;
  onShareViaDm: (post: PostItem) => void;
  onPostShared: (
    postId: string,
    sharesCount: number,
    channel?: ShareChannel,
  ) => void;
  onToast?: ShowToastFn;
  onBookmarkChanged?: (
    postId: string,
    bookmarked: boolean,
    bookmarksCount: number,
  ) => void;
  onLikeChanged?: (postId: string, liked: boolean, likesCount: number) => void;
  onPollUpdated?: (postId: string, poll: PollSummary) => void;
  onGoFeed: () => void;
}

const SEARCH_DEBOUNCE_MS = 300;

export const BookmarksView = React.memo(function BookmarksView({
  hidden = false,
  currentUser,
  currentUserPinnedCount,
  refreshKey = 0,
  shareSync,
  postSync,
  onRequireAuth,
  onOpenPost,
  onOpenAuthor,
  onSelectTag,
  onQuotePost,
  onDetachQuote,
  onRestoreQuote,
  onShareViaDm,
  onPostShared,
  onToast,
  onBookmarkChanged,
  onLikeChanged,
  onPollUpdated,
  onGoFeed,
  onAddAuthorToList,
  onMuteAuthor,
  onBlockAuthor,
  onReportPost,
  onEditPost,
  onDeleteAndRedraftPost,
  onDeletePost,
  onTogglePin,
  onViewHistory,
}: BookmarksViewProps) {
  const [collections, setCollections] = React.useState<
    BookmarkCollectionItem[]
  >([]);
  const [totalBookmarks, setTotalBookmarks] = React.useState(0);
  const [uncategorizedCount, setUncategorizedCount] = React.useState(0);
  const [activeCollectionId, setActiveCollectionId] = React.useState('');
  const [searchInput, setSearchInput] = React.useState('');
  const [debouncedQuery, setDebouncedQuery] = React.useState('');
  const [collectionIdsByPost, setCollectionIdsByPost] = React.useState<
    Record<string, string[]>
  >({});

  const [managerOpen, setManagerOpen] = React.useState(false);
  const [pickerPost, setPickerPost] = React.useState<PostItem | null>(null);
  const hiddenSafetyUserIdsRef = React.useRef<Set<string>>(new Set());
  const isMountedRef = React.useRef(true);
  const undoBookmarkInFlightRef = React.useRef<Set<string>>(new Set());
  const activeCollectionIdRef = React.useRef(activeCollectionId);
  activeCollectionIdRef.current = activeCollectionId;
  const debouncedQueryRef = React.useRef(debouncedQuery);
  debouncedQueryRef.current = debouncedQuery;

  React.useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  React.useEffect(() => {
    void currentUser.id;
    hiddenSafetyUserIdsRef.current.clear();
  }, [currentUser.id]);

  React.useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(searchInput.trim());
    }, SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const loadCollections = React.useCallback(async () => {
    try {
      const res = await listBookmarkCollections();
      setCollections(res.collections);
      setTotalBookmarks(res.totalBookmarks);
      setUncategorizedCount(res.uncategorizedCount);
    } catch {
      // Non-fatal: bookmark list still works even if collections metadata fails transiently
    }
  }, []);

  const activeCollection = React.useMemo(
    () => collections.find((c) => c.id === activeCollectionId) ?? null,
    [collections, activeCollectionId],
  );

  const collectionNameMap = React.useMemo(() => {
    const map = new Map<string, string>();
    for (const col of collections) {
      map.set(col.id, col.name);
    }
    return map;
  }, [collections]);

  const {
    items,
    total,
    hasMore,
    loading,
    loadingMore,
    error,
    loadMoreError,
    loadInitial: loadBookmarks,
    refreshSilent: refreshBookmarksSilent,
    loadMore: loadMoreBookmarks,
    setItems,
    setTotal,
    insertItemAt,
    removeItem,
  } = usePaginatedList<PostItem>({
    pageSize: 24,
    initialLoading: true,
    getId: (post) => post.id,
    defaultErrorMessage: '加载收藏列表失败',
    fetchPage: async (offset, limit) => {
      const res = await getUserActivity<PostItem>(
        'me',
        'bookmarks',
        limit,
        offset,
        {
          ...(debouncedQuery ? { q: debouncedQuery } : {}),
          ...(activeCollectionId ? { collectionId: activeCollectionId } : {}),
        },
      );
      if (res.collectionIdsByPost) {
        setCollectionIdsByPost((prev) =>
          offset === 0
            ? (res.collectionIdsByPost ?? {})
            : { ...prev, ...res.collectionIdsByPost },
        );
      } else if (offset === 0) {
        setCollectionIdsByPost({});
      }
      const hiddenIds = hiddenSafetyUserIdsRef.current;
      const filteredItems =
        hiddenIds.size > 0
          ? res.items.filter(
              (post) =>
                !Array.from(hiddenIds).some((uid) =>
                  shouldHidePostForSafetyUser(post, uid),
                ),
            )
          : res.items;
      const hiddenCount = res.items.length - filteredItems.length;
      return {
        items: filteredItems,
        total: Math.max(filteredItems.length, res.total - hiddenCount),
      };
    },
  });

  const lastLoadedCollectionsKeyRef = React.useRef<string | null>(null);
  const lastLoadedBookmarksKeyRef = React.useRef<string | null>(null);

  React.useEffect(() => {
    return () => {
      lastLoadedCollectionsKeyRef.current = null;
      lastLoadedBookmarksKeyRef.current = null;
    };
  }, []);

  React.useEffect(() => {
    if (hidden) return;
    const nextKey = `${currentUser.id}:${refreshKey}`;
    if (lastLoadedCollectionsKeyRef.current === nextKey) return;
    lastLoadedCollectionsKeyRef.current = nextKey;
    void loadCollections();
  }, [hidden, currentUser.id, refreshKey, loadCollections]);

  React.useEffect(() => {
    if (hidden) return;
    const nextKey = JSON.stringify([
      currentUser.id,
      refreshKey,
      debouncedQuery,
      activeCollectionId,
    ]);
    if (lastLoadedBookmarksKeyRef.current === nextKey) return;
    lastLoadedBookmarksKeyRef.current = nextKey;
    void loadBookmarks();
  }, [
    hidden,
    currentUser.id,
    refreshKey,
    debouncedQuery,
    activeCollectionId,
    loadBookmarks,
  ]);

  const handleRefreshAll = React.useCallback(() => {
    void loadCollections();
    void loadBookmarks();
  }, [loadCollections, loadBookmarks]);

  const handleClearFilters = React.useCallback(() => {
    setSearchInput('');
    setDebouncedQuery('');
    setActiveCollectionId('');
  }, []);

  const handleSearchSubmit = React.useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      setDebouncedQuery(searchInput.trim());
    },
    [searchInput],
  );

  useSafetySync((event) => {
    if (isThreadMuteSafetyAction(event.action) && event.rootPostId) {
      const nextMuted = event.action === 'thread_mute';
      const targetRootId = event.rootPostId;
      setItems((prev) =>
        applyThreadMuteStateToPosts(prev, targetRootId, nextMuted),
      );
      return;
    }

    if (isBulkSafetyImportAction(event.action)) {
      hiddenSafetyUserIdsRef.current.clear();
      if (hidden) {
        lastLoadedBookmarksKeyRef.current = null;
        lastLoadedCollectionsKeyRef.current = null;
        return;
      }
      void loadCollections();
      void refreshBookmarksSilent();
      return;
    }

    if (isMutedWordSafetyAction(event.action)) {
      if (hidden) {
        lastLoadedBookmarksKeyRef.current = null;
        return;
      }
      void refreshBookmarksSilent();
      return;
    }

    if (event.action === 'block' || event.action === 'mute') {
      if (event.userId) {
        hiddenSafetyUserIdsRef.current.add(event.userId);
        setItems((prev) => {
          const next = filterPostsExcludingSafetyUser(prev, event.userId);
          const removedCount = prev.length - next.length;
          if (removedCount > 0) {
            setTotal((prevTotal) =>
              Math.max(next.length, prevTotal - removedCount),
            );
          }
          return next;
        });
      }
      if (hidden) {
        lastLoadedBookmarksKeyRef.current = null;
        lastLoadedCollectionsKeyRef.current = null;
        return;
      }
      void loadCollections();
      void refreshBookmarksSilent();
      return;
    }

    if (event.action === 'unblock' || event.action === 'unmute') {
      if (event.userId) {
        hiddenSafetyUserIdsRef.current.delete(event.userId);
      }
      if (hidden) {
        lastLoadedBookmarksKeyRef.current = null;
        lastLoadedCollectionsKeyRef.current = null;
        return;
      }
      void loadCollections();
      void refreshBookmarksSilent();
    }
  });

  const { toggleMuteThread: handleToggleMuteThread } = useThreadMuteToggle({
    currentUser,
    onRequireAuth,
    onToast,
    onSuccess: (res, nextMuted) => {
      setItems((prev) =>
        applyThreadMuteStateToPosts(prev, res.rootPostId, nextMuted),
      );
    },
  });

  const handleActionError = React.useCallback(
    (msg: string) => onToast?.(msg, 'error'),
    [onToast],
  );

  const {
    handleToggleLike,
    handleToggleBookmark,
    handleToggleRepost,
    handlePostShared,
  } = usePostActions({
    currentUser,
    shareSync,
    postSync,
    onRequireAuth,
    onActionError: handleActionError,
    onLikeOptimistic: (postId) =>
      applyOptimisticToggleInList(items, setItems, postId, 'like')?.rollback,
    onBookmarkOptimistic: (postId) =>
      applyOptimisticToggleInList(items, setItems, postId, 'bookmark')
        ?.rollback,
    onRepostOptimistic: (postId, currentlyReposted) =>
      applyOptimisticToggleInList(
        items,
        setItems,
        postId,
        'repost',
        currentlyReposted,
      )?.rollback,
    onLikeToggled: (postId, res) => {
      setItems((prev) =>
        patchPostInList(prev, postId, {
          likedByMe: res.liked,
          likesCount: res.likesCount,
        }),
      );
      onLikeChanged?.(postId, res.liked, res.likesCount);
    },
    onBookmarkToggled: (postId, res) => {
      if (!res.bookmarked) {
        const removedIndex = items.findIndex((item) => item.id === postId);
        const removedPost = removedIndex >= 0 ? items[removedIndex] : null;
        const removedCollectionIds =
          res.removedCollectionIds ?? collectionIdsByPost[postId] ?? [];
        const snapshotQuery = debouncedQuery;

        removeItem(postId, true);
        setCollectionIdsByPost((prev) => {
          const next = { ...prev };
          delete next[postId];
          return next;
        });
        void loadCollections();

        if (onToast) {
          const handleUndo = createUndoUnbookmarkHandler({
            postId,
            removedCollectionIds,
            inFlightIds: undoBookmarkInFlightRef.current,
            restoreBookmark: toggleBookmark,
            onRestored: (restored, restoredIds) => {
              if (isMountedRef.current) {
                setCollectionIdsByPost((prev) => ({
                  ...prev,
                  [postId]: restoredIds,
                }));
                if (
                  removedPost &&
                  debouncedQueryRef.current === snapshotQuery &&
                  shouldRestorePostIntoCollectionFilter(
                    activeCollectionIdRef.current,
                    restoredIds,
                  )
                ) {
                  insertItemAt(
                    {
                      ...removedPost,
                      bookmarkedByMe: true,
                      bookmarksCount: restored.bookmarksCount,
                    },
                    removedIndex,
                    true,
                  );
                }
                void loadCollections();
              }
              onBookmarkChanged?.(
                postId,
                restored.bookmarked,
                restored.bookmarksCount,
              );
              onToast(
                formatRestoreBookmarkToastMessage(restoredIds),
                'success',
              );
            },
            onError: (message) => {
              onToast(message, 'error');
            },
          });

          onToast(formatUnbookmarkToastMessage(removedCollectionIds), {
            duration: 5000,
            action: {
              label: '撤销',
              onClick: handleUndo,
            },
          });
        }
      } else {
        setItems((prev) =>
          patchPostInList(prev, postId, {
            bookmarkedByMe: res.bookmarked,
            bookmarksCount: res.bookmarksCount,
          }),
        );
      }
      onBookmarkChanged?.(postId, res.bookmarked, res.bookmarksCount);
    },
    onRepostToggled: (postId, res) => {
      setItems((prev) =>
        patchPostInList(prev, postId, {
          repostedByMe: res.reposted,
          repostsCount: res.repostsCount,
          quotesCount: res.quotesCount,
        }),
      );
      onToast?.(res.reposted ? '已转发到主页' : '已取消转发');
    },
    onShareSynced: (postId, sharesCount) => {
      setItems((prev) => patchPostInList(prev, postId, { sharesCount }));
    },
    onPostSynced: (postId, patch, pinContext) => {
      if (patch.bookmarkedByMe === false) {
        removeItem(postId, true);
        if (hidden) {
          lastLoadedCollectionsKeyRef.current = null;
        } else {
          void loadCollections();
        }
        return;
      }
      setItems((prev) => applyPostSyncToList(prev, postId, patch, pinContext));
    },
    onPostShared,
  });

  const handlePollUpdated = React.useCallback(
    (postId: string, updatedPoll: PollSummary) => {
      setItems((prev) =>
        patchPostInList(prev, postId, {
          poll: updatedPoll,
        }),
      );
      onPollUpdated?.(postId, updatedPoll);
    },
    [setItems, onPollUpdated],
  );

  const handleManageBookmarkCollections = React.useCallback(
    (post: PostItem) => {
      setPickerPost(post);
    },
    [],
  );

  const handleMembershipChanged = React.useCallback(
    (
      postId: string,
      nextCollectionIds: string[],
      autoBookmarked?: boolean,
      bookmarksCount?: number,
    ) => {
      setCollectionIdsByPost((prev) => ({
        ...prev,
        [postId]: nextCollectionIds,
      }));
      if (autoBookmarked && bookmarksCount !== undefined) {
        onBookmarkChanged?.(postId, true, bookmarksCount);
      }
      if (activeCollectionId === 'uncategorized') {
        if (nextCollectionIds.length > 0) {
          removeItem(postId, true);
        }
      } else if (
        activeCollectionId &&
        !nextCollectionIds.includes(activeCollectionId)
      ) {
        removeItem(postId, true);
      }
      void loadCollections();
    },
    [activeCollectionId, loadCollections, onBookmarkChanged, removeItem],
  );

  const handleCollectionsChanged = React.useCallback(
    (
      nextCollections: BookmarkCollectionItem[],
      deletedCollectionId?: string,
    ) => {
      setCollections(nextCollections);
      if (deletedCollectionId) {
        setCollectionIdsByPost((prev) => {
          const next: Record<string, string[]> = {};
          for (const [pid, ids] of Object.entries(prev)) {
            next[pid] = ids.filter((id) => id !== deletedCollectionId);
          }
          return next;
        });
        if (activeCollectionId === deletedCollectionId) {
          setActiveCollectionId('');
        }
      }
      void loadCollections();
    },
    [activeCollectionId, loadCollections],
  );

  const postCardAuthorAndSafetyProps = buildPostCardAuthorAndSafetyProps({
    onAddAuthorToList,
    onToggleMuteThread: handleToggleMuteThread,
    onMuteAuthor,
    onBlockAuthor,
    onReportPost,
    onEditPost,
    onDeleteAndRedraftPost,
    onDeletePost,
    onTogglePin,
    onViewHistory,
  });

  const hasActiveFilters = Boolean(searchInput.trim() || activeCollectionId);

  const headerSubtitle = React.useMemo(() => {
    if (debouncedQuery || activeCollectionId) {
      const scopeLabel =
        activeCollectionId === 'uncategorized'
          ? '未分类'
          : activeCollection
            ? `收藏夹「${activeCollection.name}」`
            : '全部收藏';
      return `${scopeLabel} · 共命中 ${total} 条收藏动态`;
    }
    return `共 ${total} 条已收藏的社区动态`;
  }, [activeCollection, activeCollectionId, debouncedQuery, total]);

  return (
    <div className="space-y-4">
      <div className="space-y-3 rounded-2xl border border-line-subtle bg-surface px-4 py-3.5 shadow-card">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-warning-bg text-warning-fg">
              <Bookmark className="h-4 w-4" />
            </span>
            <div>
              <h1 className="text-base font-extrabold tracking-tight text-ink-primary sm:text-lg">
                我的收藏
              </h1>
              <p
                data-testid="bookmarks-total-summary"
                className="text-xs text-ink-muted"
              >
                {headerSubtitle}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              data-testid="bookmarks-manage-collections-btn"
              onClick={() => setManagerOpen(true)}
              className="h-8 text-xs"
            >
              <Folder className="h-3.5 w-3.5" />
              管理收藏夹
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleRefreshAll}
              className="h-8 text-xs"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              刷新
            </Button>
          </div>
        </div>

        {/* Collection switcher bar */}
        <div
          data-testid="bookmarks-collection-bar"
          className="flex flex-wrap items-center gap-1.5 border-t border-line-subtle pt-3"
        >
          <button
            type="button"
            data-testid="bookmarks-collection-tab-all"
            onClick={() => setActiveCollectionId('')}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition',
              activeCollectionId === ''
                ? 'border-accent/50 bg-accent-soft text-accent-text'
                : 'border-line-subtle bg-surface-muted/60 text-ink-secondary hover:border-line-strong hover:text-ink-primary',
            )}
          >
            <span>全部收藏</span>
            <span className="tabular-nums opacity-80">{totalBookmarks}</span>
          </button>

          <button
            type="button"
            data-testid="bookmarks-collection-tab-uncategorized"
            onClick={() => setActiveCollectionId('uncategorized')}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition',
              activeCollectionId === 'uncategorized'
                ? 'border-accent/50 bg-accent-soft text-accent-text'
                : 'border-line-subtle bg-surface-muted/60 text-ink-secondary hover:border-line-strong hover:text-ink-primary',
            )}
          >
            <span>未分类</span>
            <span className="tabular-nums opacity-80">
              {uncategorizedCount}
            </span>
          </button>

          {collections.map((col) => {
            const isSelected = activeCollectionId === col.id;
            return (
              <button
                key={col.id}
                type="button"
                data-testid={`bookmarks-collection-tab-${col.id}`}
                title={col.description || col.name}
                onClick={() => setActiveCollectionId(col.id)}
                className={cn(
                  'inline-flex max-w-[180px] items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition',
                  isSelected
                    ? 'border-accent/50 bg-accent-soft text-accent-text'
                    : 'border-line-subtle bg-surface-muted/60 text-ink-secondary hover:border-line-strong hover:text-ink-primary',
                )}
              >
                <Lock className="h-3 w-3 shrink-0 opacity-70" />
                <span className="truncate">{col.name}</span>
                <span className="shrink-0 tabular-nums opacity-80">
                  {col.itemsCount}
                </span>
              </button>
            );
          })}

          <button
            type="button"
            data-testid="bookmarks-quick-create-collection-btn"
            onClick={() => setManagerOpen(true)}
            className="inline-flex items-center gap-1 rounded-full border border-dashed border-line-strong px-2.5 py-1 text-xs font-medium text-ink-muted transition hover:border-accent/50 hover:text-accent-text"
          >
            <Plus className="h-3 w-3" />
            新建收藏夹
          </button>
        </div>

        {/* Active collection description */}
        {activeCollection?.description && (
          <p className="rounded-xl bg-surface-muted/60 px-3 py-1.5 text-xs text-ink-secondary">
            {activeCollection.description}
          </p>
        )}

        {/* Search bar */}
        <form
          onSubmit={handleSearchSubmit}
          data-testid="bookmarks-search-form"
          className="flex flex-wrap items-center gap-2"
        >
          <div className="relative min-w-[200px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-muted" />
            <Input
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder='搜索收藏：关键词、"短语"、#标签、from:作者、since:2026-05-01'
              data-testid="bookmarks-search-input"
              aria-label="搜索收藏动态"
              className="h-9 pl-8 pr-8 text-xs"
            />
            {searchInput && (
              <button
                type="button"
                aria-label="清除搜索词"
                onClick={() => {
                  setSearchInput('');
                  setDebouncedQuery('');
                }}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-0.5 text-ink-muted hover:bg-surface-muted hover:text-ink-primary"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
          {hasActiveFilters && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              data-testid="bookmarks-clear-filters-btn"
              onClick={handleClearFilters}
              className="h-9 px-3 text-xs text-ink-secondary"
            >
              <X className="h-3.5 w-3.5" />
              清空筛选
            </Button>
          )}
        </form>
      </div>

      {loading ? (
        <div className="flex h-56 items-center justify-center rounded-2xl border border-line-subtle bg-surface shadow-card">
          <Loader2 className="h-6 w-6 animate-spin text-accent-text" />
        </div>
      ) : error ? (
        <Banner
          variant="danger"
          className="flex flex-col items-center justify-center rounded-2xl bg-surface py-14 px-6 text-center shadow-card"
        >
          <p className="text-sm font-medium text-danger-fg">{error}</p>
          <Button
            variant="outline"
            size="sm"
            onClick={() => void loadBookmarks()}
            className="mt-4"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            重新加载
          </Button>
        </Banner>
      ) : items.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-line-strong bg-surface/80 py-20 px-6 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-surface-muted text-ink-muted">
            {hasActiveFilters ? (
              <FolderPlus className="h-6 w-6" />
            ) : (
              <Bookmark className="h-6 w-6" />
            )}
          </div>
          <h2 className="mt-4 text-base font-bold text-ink-primary">
            {hasActiveFilters
              ? '当前筛选条件下没有匹配的收藏动态'
              : '还没有收藏任何动态'}
          </h2>
          <p className="mt-1 text-xs text-ink-muted">
            {hasActiveFilters
              ? '可以尝试调整关键词、日期范围或切换到其他收藏夹查看'
              : '在社区浏览到优质内容时点击收藏按钮，方便随时回看'}
          </p>
          {hasActiveFilters ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleClearFilters}
              className="mt-4"
            >
              清空筛选
            </Button>
          ) : (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onGoFeed}
              className="mt-4"
            >
              去逛逛动态
            </Button>
          )}
        </div>
      ) : (
        <div className="space-y-2.5">
          {items.map((post) => {
            const assignedNames = (collectionIdsByPost[post.id] ?? [])
              .map((cid) => collectionNameMap.get(cid))
              .filter((n): n is string => Boolean(n));
            return (
              <PostCard
                key={post.id}
                post={post}
                currentUserId={currentUser.id}
                preferredLanguages={currentUser.preferredLanguages}
                currentUserPinnedCount={
                  currentUserPinnedCount ?? currentUser.pinnedPostIds?.length
                }
                onOpen={onOpenPost}
                onToggleLike={handleToggleLike}
                onToggleBookmark={handleToggleBookmark}
                onManageBookmarkCollections={handleManageBookmarkCollections}
                bookmarkCollectionNames={assignedNames}
                onToggleRepost={handleToggleRepost}
                onQuotePost={onQuotePost}
                onDetachQuote={onDetachQuote}
                onRestoreQuote={onRestoreQuote}
                onShareViaDm={onShareViaDm}
                onPostShared={handlePostShared}
                onPollUpdated={handlePollUpdated}
                onRequireAuth={onRequireAuth}
                onToast={onToast}
                onOpenAuthor={onOpenAuthor}
                onSelectTag={onSelectTag}
                {...postCardAuthorAndSafetyProps}
              />
            );
          })}
          <LoadMoreFooter
            loadedCount={items.length}
            total={total}
            hasMore={hasMore}
            loadingMore={loadingMore}
            error={loadMoreError}
            onLoadMore={loadMoreBookmarks}
          />
        </div>
      )}

      <BookmarkCollectionsManagerDialog
        open={managerOpen}
        onOpenChange={setManagerOpen}
        collections={collections}
        onCollectionsChanged={handleCollectionsChanged}
        onToast={onToast}
      />

      <BookmarkCollectionPickerDialog
        open={Boolean(pickerPost)}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) setPickerPost(null);
        }}
        postId={pickerPost?.id ?? null}
        postPreview={pickerPost?.content}
        onToast={onToast}
        onMembershipChanged={handleMembershipChanged}
      />
    </div>
  );
});
