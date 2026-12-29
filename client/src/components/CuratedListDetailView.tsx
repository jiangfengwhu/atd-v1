import * as Tabs from '@radix-ui/react-tabs';
import type { PostLanguageCode } from '@shared/languages';
import {
  AlertTriangle,
  ArrowLeft,
  BellMinus,
  BellPlus,
  Check,
  Copy,
  Edit3,
  Globe,
  Link2,
  List,
  Loader2,
  Lock,
  Pin,
  PinOff,
  RefreshCw,
  Users,
} from 'lucide-react';
import * as React from 'react';
import { AvatarBadge } from '@/components/AvatarBadge';
import { LoggedOutRestrictedCard } from '@/components/LoggedOutRestrictedCard';
import { OfficialBadge } from '@/components/OfficialBadge';
import { PostCard } from '@/components/PostCard';
import { Badge } from '@/components/ui/badge';
import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import {
  ListCardSkeleton,
  PostCardSkeletonList,
} from '@/components/ui/skeletons';
import type { ShowToastFn } from '@/components/ui/toast';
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
  PollSummary,
  PostItem,
  ShareChannel,
  UserListItem,
  UserListMemberItem,
  UserListVisibility,
  UserProfile,
} from '@/lib/api';
import { ApiError } from '@/lib/apiClient';
import {
  AUTH_PROMPT_CONTEXTS,
  type RequireAuthHandler,
} from '@/lib/authPrompt';
import { copyTextToClipboard } from '@/lib/clipboard';
import {
  getUserListDetail,
  getUserListMembers,
  listPosts,
  subscribeUserList,
  unsubscribeUserList,
  updateUserList,
  updateUserListSubscription,
} from '@/lib/feedApi';
import {
  buildPostCardAuthorAndSafetyProps,
  type PostCardAuthorAndSafetyCallbacks,
} from '@/lib/postCardActions';
import {
  getLoggedOutRestrictedMessage,
  isLoggedOutRestrictedError,
} from '@/lib/restrictedAuth';
import {
  buildCuratedListHref,
  buildUserHref,
  handleClientNavigation,
} from '@/lib/routes';
import {
  applyThreadMuteStateToPosts,
  filterPostsExcludingSafetyUser,
  isBulkSafetyImportAction,
  isModerationListSafetyAction,
  isMutedWordSafetyAction,
  isThreadMuteSafetyAction,
  useSafetySync,
} from '@/lib/safetySync';
import {
  getUserListRepliesPolicyShortLabel,
  getUserListVisibilityBadgeLabel,
  normalizeClientUserListVisibility,
} from '@/lib/userListPolicy';
import { cn } from '@/lib/utils';

export interface CuratedListMetaUpdate {
  listId: string;
  name?: string;
  description?: string;
  creatorNickname?: string;
  creatorIsPrivate?: boolean;
  creatorNoindex?: boolean;
  membersCount?: number;
  subscribersCount?: number;
  visibility?: UserListVisibility;
  notFound?: boolean;
}

export interface CuratedListDetailViewProps
  extends PostCardAuthorAndSafetyCallbacks {
  listId: string;
  user: UserProfile | null;
  currentUserPinnedCount?: number;
  refreshKey?: number;
  shareSync?: ShareSyncState | null;
  postSync?: PostSyncState | null;
  preferredLanguages?: readonly PostLanguageCode[];
  onGoBack: () => void;
  onOpenPost: (postId: string) => void;
  onOpenUserProfile: (userId: string) => void;
  onSelectTag?: (tag: string) => void;
  onRequireAuth: RequireAuthHandler;
  onToast?: ShowToastFn;
  onQuotePost?: (post: PostItem) => void;
  onDetachQuote?: (
    quotedPostId: string,
    quotingPostId: string,
  ) => Promise<void> | void;
  onRestoreQuote?: (
    quotedPostId: string,
    quotingPostId: string,
  ) => Promise<void> | void;
  onShareViaDm?: (post: PostItem) => void;
  onPostShared?: (
    postId: string,
    sharesCount: number,
    channel?: ShareChannel,
  ) => void;
  onBookmarkChanged?: (
    postId: string,
    bookmarked: boolean,
    bookmarksCount: number,
  ) => void;
  onManageBookmarkCollections?: (post: PostItem, e?: React.MouseEvent) => void;
  onLikeChanged?: (postId: string, liked: boolean, likesCount: number) => void;
  onPollUpdated?: (postId: string, poll: PollSummary) => void;
  onOpenListManager?: (listId: string) => void;
  onListSubscriptionChanged?: () => void;
  onListMetaChange?: (meta: CuratedListMetaUpdate) => void;
}

const POSTS_PAGE_SIZE = 20;
const MEMBERS_PAGE_SIZE = 30;

function VisibilityIcon({ visibility }: { visibility: UserListVisibility }) {
  if (visibility === 'public') return <Globe className="h-3 w-3" />;
  if (visibility === 'unlisted') return <Link2 className="h-3 w-3" />;
  return <Lock className="h-3 w-3" />;
}

export function CuratedListDetailView({
  listId,
  user,
  currentUserPinnedCount,
  refreshKey = 0,
  shareSync,
  postSync,
  preferredLanguages,
  onGoBack,
  onOpenPost,
  onOpenUserProfile,
  onSelectTag,
  onRequireAuth,
  onToast,
  onQuotePost,
  onDetachQuote,
  onRestoreQuote,
  onShareViaDm,
  onPostShared,
  onBookmarkChanged,
  onManageBookmarkCollections,
  onLikeChanged,
  onPollUpdated,
  onAddAuthorToList,
  onMuteAuthor,
  onBlockAuthor,
  onReportPost,
  onEditPost,
  onDeleteAndRedraftPost,
  onDeletePost,
  onTogglePin,
  onViewHistory,
  onOpenListManager,
  onListSubscriptionChanged,
  onListMetaChange,
}: CuratedListDetailViewProps) {
  const [activeTab, setActiveTab] = React.useState<'posts' | 'members'>(
    'posts',
  );
  const [list, setList] = React.useState<UserListItem | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [loadError, setLoadError] = React.useState<string | null>(null);
  const [errorStatus, setErrorStatus] = React.useState<number | null>(null);
  const [authRequired, setAuthRequired] = React.useState(false);

  const [posts, setPosts] = React.useState<PostItem[]>([]);
  const [postsLoading, setPostsLoading] = React.useState(true);
  const [postsLoadingMore, setPostsLoadingMore] = React.useState(false);
  const [postsError, setPostsError] = React.useState<string | null>(null);
  const [postsHasMore, setPostsHasMore] = React.useState(false);
  const [postsOffset, setPostsOffset] = React.useState(0);

  const [members, setMembers] = React.useState<UserListMemberItem[]>([]);
  const [membersLoaded, setMembersLoaded] = React.useState(false);
  const [membersLoading, setMembersLoading] = React.useState(false);
  const [membersLoadingMore, setMembersLoadingMore] = React.useState(false);
  const [membersError, setMembersError] = React.useState<string | null>(null);
  const [membersHasMore, setMembersHasMore] = React.useState(false);
  const [membersOffset, setMembersOffset] = React.useState(0);

  const [actionBusy, setActionBusy] = React.useState(false);
  const [copied, setCopied] = React.useState(false);

  const loadSeqRef = React.useRef(0);
  const postsSeqRef = React.useRef(0);
  const membersSeqRef = React.useRef(0);
  const onListMetaChangeRef = React.useRef(onListMetaChange);
  onListMetaChangeRef.current = onListMetaChange;

  React.useEffect(() => {
    void listId;
    setActiveTab('posts');
  }, [listId]);

  const loadListAndPosts = React.useCallback(async () => {
    const seq = ++loadSeqRef.current;
    postsSeqRef.current += 1;
    membersSeqRef.current += 1;
    setLoading(true);
    setPostsLoading(true);
    setLoadError(null);
    setErrorStatus(null);
    setAuthRequired(false);
    setPostsError(null);
    setMembers([]);
    setMembersLoaded(false);
    setMembersError(null);
    setMembersOffset(0);
    setMembersHasMore(false);

    try {
      const [detailRes, postsRes] = await Promise.all([
        getUserListDetail(listId),
        listPosts({
          listId,
          sort: 'latest',
          limit: POSTS_PAGE_SIZE,
          offset: 0,
        }),
      ]);
      if (seq !== loadSeqRef.current) return;
      setList(detailRes.list);
      setPosts(postsRes.posts);
      setPostsOffset(postsRes.posts.length);
      setPostsHasMore(Boolean(postsRes.hasMore));
      onListMetaChangeRef.current?.({
        listId,
        name: detailRes.list.name,
        description: detailRes.list.description,
        creatorNickname: detailRes.list.owner?.nickname,
        creatorIsPrivate: Boolean(detailRes.list.owner?.isPrivate),
        creatorNoindex: Boolean(detailRes.list.owner?.noindex),
        membersCount: detailRes.list.membersCount,
        subscribersCount: detailRes.list.subscribersCount,
        visibility: normalizeClientUserListVisibility(
          detailRes.list.visibility,
        ),
        notFound: false,
      });
    } catch (err) {
      if (seq !== loadSeqRef.current) return;
      const isAuthRequired = isLoggedOutRestrictedError(err);
      const status = err instanceof ApiError ? err.status : null;
      const msg = isAuthRequired
        ? getLoggedOutRestrictedMessage(
            err,
            '该列表创建者已设置对未登录访客隐藏主页与动态，请登录后查看',
          )
        : err instanceof ApiError
          ? err.message
          : '加载列表详情失败，请重试';
      setList(null);
      setPosts([]);
      setLoadError(msg);
      setErrorStatus(status);
      setAuthRequired(isAuthRequired);
      onListMetaChangeRef.current?.({
        listId,
        notFound: status === 404 || status === 403,
      });
    } finally {
      if (seq === loadSeqRef.current) {
        setLoading(false);
        setPostsLoading(false);
      }
    }
  }, [listId]);

  React.useEffect(() => {
    void user?.id;
    void refreshKey;
    void loadListAndPosts();
  }, [loadListAndPosts, user?.id, refreshKey]);

  const loadMembersPage = React.useCallback(
    async (offset: number, append: boolean) => {
      const seq = ++membersSeqRef.current;
      if (append) {
        setMembersLoadingMore(true);
      } else {
        setMembersLoading(true);
        setMembersError(null);
      }
      try {
        const res = await getUserListMembers(listId, {
          limit: MEMBERS_PAGE_SIZE,
          offset,
        });
        if (seq !== membersSeqRef.current) return;
        setMembers((prev) =>
          append ? [...prev, ...res.members] : res.members,
        );
        setMembersOffset(offset + res.members.length);
        setMembersHasMore(Boolean(res.hasMore));
        setMembersLoaded(true);
      } catch (err) {
        if (seq !== membersSeqRef.current) return;
        setMembersError(
          err instanceof ApiError ? err.message : '加载成员列表失败，请重试',
        );
      } finally {
        if (seq === membersSeqRef.current) {
          setMembersLoading(false);
          setMembersLoadingMore(false);
        }
      }
    },
    [listId],
  );

  React.useEffect(() => {
    if (
      activeTab === 'members' &&
      !loading &&
      list &&
      !membersLoaded &&
      !membersLoading
    ) {
      void loadMembersPage(0, false);
    }
  }, [
    activeTab,
    loading,
    list,
    membersLoaded,
    membersLoading,
    loadMembersPage,
  ]);

  const reloadPostsFirstPage = React.useCallback(async () => {
    if (postsLoading) return;
    const seq = ++postsSeqRef.current;
    setPostsLoading(true);
    setPostsError(null);
    try {
      const postsRes = await listPosts({
        listId,
        sort: 'latest',
        limit: POSTS_PAGE_SIZE,
        offset: 0,
      });
      if (seq !== postsSeqRef.current) return;
      setPosts(postsRes.posts);
      setPostsOffset(postsRes.posts.length);
      setPostsHasMore(Boolean(postsRes.hasMore));
    } catch (err) {
      if (seq !== postsSeqRef.current) return;
      setPostsError(
        err instanceof ApiError ? err.message : '加载列表动态失败，请重试',
      );
    } finally {
      if (seq === postsSeqRef.current) {
        setPostsLoading(false);
      }
    }
  }, [listId, postsLoading]);

  const handleLoadMorePosts = async () => {
    if (postsLoadingMore || !postsHasMore) return;
    setPostsLoadingMore(true);
    setPostsError(null);
    try {
      const res = await listPosts({
        listId,
        sort: 'latest',
        limit: POSTS_PAGE_SIZE,
        offset: postsOffset,
      });
      setPosts((prev) => {
        const seen = new Set(prev.map((p) => p.id));
        const next = res.posts.filter((p) => !seen.has(p.id));
        return [...prev, ...next];
      });
      setPostsOffset((prev) => prev + res.posts.length);
      setPostsHasMore(Boolean(res.hasMore));
    } catch (err) {
      setPostsError(
        err instanceof ApiError ? err.message : '加载更多动态失败，请重试',
      );
    } finally {
      setPostsLoadingMore(false);
    }
  };

  const handleSubscribe = async (pinToHome: boolean) => {
    if (!list || actionBusy) return;
    if (!user) {
      onRequireAuth(() => {
        void handleSubscribe(pinToHome);
      });
      return;
    }
    setActionBusy(true);
    try {
      const res = await subscribeUserList(list.id, { isPinned: pinToHome });
      setList((prev) =>
        prev
          ? {
              ...prev,
              isSubscribed: true,
              isPinned: res.subscription.isPinned,
              pinOrder: res.subscription.pinOrder,
              subscription: res.subscription,
              subscribersCount: res.subscribersCount,
            }
          : prev,
      );
      onListSubscriptionChanged?.();
      onToast?.(
        pinToHome ? '已订阅并置顶到首页顶栏' : '已订阅该列表',
        'success',
      );
    } catch (err) {
      onToast?.(
        err instanceof ApiError ? err.message : '订阅列表失败，请重试',
        'error',
      );
    } finally {
      setActionBusy(false);
    }
  };

  const handleTogglePin = async () => {
    if (!list || actionBusy) return;
    if (!user) {
      onRequireAuth();
      return;
    }
    setActionBusy(true);
    try {
      if (list.isOwner) {
        const res = await updateUserList(list.id, {
          isPinned: !list.isPinned,
        });
        setList((prev) =>
          prev
            ? {
                ...prev,
                isPinned: res.list.isPinned,
                pinOrder: res.list.pinOrder,
              }
            : prev,
        );
        onListSubscriptionChanged?.();
        onToast?.(
          res.list.isPinned ? '已置顶到首页顶栏' : '已取消首页置顶',
          'success',
        );
      } else {
        const currentlyPinned = Boolean(
          list.subscription?.isPinned ?? list.isPinned,
        );
        const res = await updateUserListSubscription(list.id, {
          isPinned: !currentlyPinned,
        });
        setList((prev) =>
          prev
            ? {
                ...prev,
                isPinned: res.subscription.isPinned,
                pinOrder: res.subscription.pinOrder,
                subscription: res.subscription,
              }
            : prev,
        );
        onListSubscriptionChanged?.();
        onToast?.(
          res.subscription.isPinned ? '已置顶到首页顶栏' : '已取消首页置顶',
          'success',
        );
      }
    } catch (err) {
      onToast?.(
        err instanceof ApiError ? err.message : '更新置顶状态失败，请重试',
        'error',
      );
    } finally {
      setActionBusy(false);
    }
  };

  const handleUnsubscribe = async () => {
    if (!list || actionBusy) return;
    setActionBusy(true);
    try {
      const res = await unsubscribeUserList(list.id);
      setList((prev) =>
        prev
          ? {
              ...prev,
              isSubscribed: false,
              isPinned: false,
              pinOrder: 0,
              subscription: null,
              subscribersCount: res.subscribersCount,
            }
          : prev,
      );
      onListSubscriptionChanged?.();
      onToast?.('已取消订阅该列表', 'success');
    } catch (err) {
      onToast?.(
        err instanceof ApiError ? err.message : '取消订阅失败，请重试',
        'error',
      );
    } finally {
      setActionBusy(false);
    }
  };

  const handleCopyShareLink = async () => {
    if (!list) return;
    const url = `${window.location.origin}${buildCuratedListHref(list.id)}`;
    const ok = await copyTextToClipboard(url);
    if (ok) {
      setCopied(true);
      onToast?.('已复制列表分享链接', 'success');
      window.setTimeout(() => setCopied(false), 2000);
    } else {
      onToast?.('复制链接失败，请手动复制地址栏链接', 'error');
    }
  };

  useSafetySync((event) => {
    if (isThreadMuteSafetyAction(event.action) && event.rootPostId) {
      const nextMuted = event.action === 'thread_mute';
      const targetRootId = event.rootPostId;
      setPosts((prev) =>
        applyThreadMuteStateToPosts(prev, targetRootId, nextMuted),
      );
      return;
    }

    if (event.action === 'block' || event.action === 'mute') {
      if (event.userId) {
        setPosts((prev) => filterPostsExcludingSafetyUser(prev, event.userId));
      }
      return;
    }

    if (
      event.action === 'unblock' ||
      event.action === 'unmute' ||
      isBulkSafetyImportAction(event.action) ||
      isMutedWordSafetyAction(event.action) ||
      isModerationListSafetyAction(event.action)
    ) {
      void loadListAndPosts();
    }
  });

  const { toggleMuteThread: handleToggleMuteThread } = useThreadMuteToggle({
    currentUser: user,
    onRequireAuth,
    onToast,
    onSuccess: (res, nextMuted) => {
      setPosts((prev) =>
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
    currentUser: user,
    shareSync,
    postSync,
    onRequireAuth,
    onActionError: handleActionError,
    onLikeOptimistic: (postId) =>
      applyOptimisticToggleInList(posts, setPosts, postId, 'like')?.rollback,
    onBookmarkOptimistic: (postId) =>
      applyOptimisticToggleInList(posts, setPosts, postId, 'bookmark')
        ?.rollback,
    onRepostOptimistic: (postId, currentlyReposted) =>
      applyOptimisticToggleInList(
        posts,
        setPosts,
        postId,
        'repost',
        currentlyReposted,
      )?.rollback,
    onLikeToggled: (postId, res) => {
      setPosts((prev) =>
        patchPostInList(prev, postId, {
          likedByMe: res.liked,
          likesCount: res.likesCount,
        }),
      );
      onLikeChanged?.(postId, res.liked, res.likesCount);
    },
    onBookmarkToggled: (postId, res) => {
      setPosts((prev) =>
        patchPostInList(prev, postId, {
          bookmarkedByMe: res.bookmarked,
          bookmarksCount: res.bookmarksCount,
        }),
      );
      onBookmarkChanged?.(postId, res.bookmarked, res.bookmarksCount);
    },
    onRepostToggled: (postId, res) => {
      setPosts((prev) =>
        patchPostInList(prev, postId, {
          repostedByMe: res.reposted,
          repostsCount: res.repostsCount,
          quotesCount: res.quotesCount,
        }),
      );
      onToast?.(res.reposted ? '已转发到主页' : '已取消转发');
    },
    onShareSynced: (postId, sharesCount) => {
      setPosts((prev) => patchPostInList(prev, postId, { sharesCount }));
    },
    onPostSynced: (postId, patch, pinContext) => {
      setPosts((prev) => applyPostSyncToList(prev, postId, patch, pinContext));
    },
    onPostShared,
  });

  const handlePollUpdated = React.useCallback(
    (postId: string, updatedPoll: PollSummary) => {
      setPosts((prev) =>
        patchPostInList(prev, postId, {
          poll: updatedPoll,
        }),
      );
      onPollUpdated?.(postId, updatedPoll);
    },
    [onPollUpdated],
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

  if (loading) {
    return (
      <ListCardSkeleton
        variant="detail"
        count={3}
        data-testid="curated-list-loading"
        label="正在加载精选列表..."
      />
    );
  }

  if (authRequired) {
    return (
      <LoggedOutRestrictedCard
        testId="curated-list-logged-out-restricted"
        loginButtonTestId="curated-list-restricted-login-btn"
        dataErrorKind="auth_required"
        title="该精选列表仅对登录用户可见"
        description={
          loadError ??
          '该列表创建者已设置对未登录访客隐藏主页与动态，请登录后查看。'
        }
        onLogin={() =>
          onRequireAuth(undefined, AUTH_PROMPT_CONTEXTS.restrictedList)
        }
        onGoHome={onGoBack}
      />
    );
  }

  if (loadError || !list) {
    return (
      <div
        data-testid="curated-list-error"
        className="space-y-4 rounded-3xl border border-line-subtle bg-surface p-6 text-center shadow-card"
      >
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-danger-bg text-danger-fg">
          {errorStatus === 403 ? (
            <Lock className="h-6 w-6" />
          ) : (
            <AlertTriangle className="h-6 w-6" />
          )}
        </div>
        <div className="space-y-1">
          <h1 className="text-base font-bold text-ink-primary">
            {errorStatus === 403
              ? '无权访问该列表'
              : errorStatus === 404
                ? '列表不存在'
                : '加载列表失败'}
          </h1>
          <p className="text-xs text-ink-secondary">
            {loadError ?? '该列表可能已被删除或已切换为仅创建者可见。'}
          </p>
        </div>
        <div className="flex items-center justify-center gap-2">
          <Button type="button" variant="outline" size="sm" onClick={onGoBack}>
            <ArrowLeft className="h-3.5 w-3.5" />
            返回首页
          </Button>
          {errorStatus !== 403 && errorStatus !== 404 && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void loadListAndPosts()}
            >
              <RefreshCw className="h-3.5 w-3.5" />
              重试
            </Button>
          )}
        </div>
      </div>
    );
  }

  const visibility = normalizeClientUserListVisibility(list.visibility);
  const isOwner = Boolean(list.isOwner || (user && list.ownerId === user.id));
  const isSubscribed = Boolean(list.isSubscribed);
  const isPinned = isOwner
    ? Boolean(list.isPinned)
    : Boolean(list.subscription?.isPinned ?? list.isPinned);

  return (
    <div data-testid="curated-list-detail-view" className="space-y-4 pb-8">
      <div className="flex items-center justify-between gap-2">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={onGoBack}
          className="h-8 px-2.5 text-xs text-ink-secondary"
        >
          <ArrowLeft className="h-4 w-4" />
          返回
        </Button>
        {visibility !== 'private' && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            data-testid="curated-list-copy-link-btn"
            onClick={() => void handleCopyShareLink()}
            className="h-8 px-2.5 text-xs"
          >
            {copied ? (
              <Check className="h-3.5 w-3.5 text-success-fg" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
            {copied ? '已复制链接' : '复制分享链接'}
          </Button>
        )}
      </div>

      <section className="rounded-3xl border border-line-subtle bg-surface p-5 shadow-card">
        <div className="flex flex-wrap items-center gap-2">
          <span
            data-testid="curated-list-visibility-badge"
            className="inline-flex items-center gap-1 rounded-full bg-accent-soft px-2.5 py-0.5 text-[11px] font-semibold text-accent-text"
          >
            <VisibilityIcon visibility={visibility} />
            {getUserListVisibilityBadgeLabel(visibility)}
          </span>
          {!isOwner && isSubscribed && (
            <Badge
              variant="accent"
              data-testid="curated-list-subscribed-badge"
              className="px-2"
            >
              已订阅
            </Badge>
          )}
          <span className="inline-flex items-center rounded-full border border-line-subtle bg-surface-subtle px-2 py-0.5 text-[11px] font-medium text-ink-secondary">
            {getUserListRepliesPolicyShortLabel(list.repliesPolicy)}
          </span>
        </div>

        <h1
          data-testid="curated-list-title"
          className="mt-2.5 text-xl font-extrabold tracking-tight text-ink-primary"
        >
          {list.name}
        </h1>

        {list.description && (
          <p className="mt-1.5 text-sm leading-relaxed text-ink-secondary">
            {list.description}
          </p>
        )}

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-line-subtle pt-3.5">
          {list.owner ? (
            <a
              href={buildUserHref(list.owner.id)}
              onClick={(e) =>
                handleClientNavigation(e, () =>
                  onOpenUserProfile(list.owner!.id),
                )
              }
              className="flex min-w-0 items-center gap-2.5 group"
            >
              <AvatarBadge
                seed={list.owner.avatarSeed}
                nickname={list.owner.nickname}
                avatarUrl={list.owner.avatarUrl}
                size="sm"
              />
              <div className="min-w-0">
                <div className="flex items-center gap-1">
                  <span className="truncate text-xs font-bold text-ink-primary group-hover:text-accent">
                    {list.owner.nickname}
                  </span>
                  {list.owner.isOfficial && (
                    <OfficialBadge label={list.owner.officialBadge} />
                  )}
                </div>
                <div className="text-[11px] text-ink-muted tabular-nums">
                  {list.membersCount} 位成员 · {list.subscribersCount ?? 0}{' '}
                  人订阅
                </div>
              </div>
            </a>
          ) : (
            <div className="text-xs text-ink-muted tabular-nums">
              {list.membersCount} 位成员 · {list.subscribersCount ?? 0} 人订阅
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            {isOwner ? (
              <>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  data-testid="curated-list-owner-pin-btn"
                  disabled={actionBusy}
                  onClick={() => void handleTogglePin()}
                  className={cn(
                    'h-8 px-3 text-xs',
                    isPinned &&
                      'border-accent/50 bg-accent-soft/50 text-accent-text',
                  )}
                >
                  {actionBusy ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : isPinned ? (
                    <PinOff className="h-3.5 w-3.5" />
                  ) : (
                    <Pin className="h-3.5 w-3.5" />
                  )}
                  {isPinned ? '已置顶首页' : '置顶到首页'}
                </Button>
                {onOpenListManager && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    data-testid="curated-list-manage-btn"
                    onClick={() => onOpenListManager(list.id)}
                    className="h-8 px-3 text-xs"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    管理列表
                  </Button>
                )}
              </>
            ) : isSubscribed ? (
              <>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  data-testid="curated-list-sub-pin-btn"
                  disabled={actionBusy}
                  onClick={() => void handleTogglePin()}
                  className={cn(
                    'h-8 px-3 text-xs',
                    isPinned &&
                      'border-accent/50 bg-accent-soft/50 text-accent-text',
                  )}
                >
                  {actionBusy ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : isPinned ? (
                    <PinOff className="h-3.5 w-3.5" />
                  ) : (
                    <Pin className="h-3.5 w-3.5" />
                  )}
                  {isPinned ? '已置顶首页' : '置顶到首页'}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  data-testid="curated-list-unsubscribe-btn"
                  disabled={actionBusy}
                  onClick={() => void handleUnsubscribe()}
                  className="h-8 px-3 text-xs text-ink-secondary hover:border-danger-border hover:text-danger-fg"
                >
                  <BellMinus className="h-3.5 w-3.5" />
                  取消订阅
                </Button>
              </>
            ) : (
              <>
                <Button
                  type="button"
                  variant="gradient"
                  size="sm"
                  data-testid="curated-list-subscribe-pin-btn"
                  disabled={actionBusy}
                  onClick={() => void handleSubscribe(true)}
                  className="h-8 px-3 text-xs"
                >
                  {actionBusy ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Pin className="h-3.5 w-3.5" />
                  )}
                  订阅并置顶
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  data-testid="curated-list-subscribe-btn"
                  disabled={actionBusy}
                  onClick={() => void handleSubscribe(false)}
                  className="h-8 px-3 text-xs"
                >
                  <BellPlus className="h-3.5 w-3.5" />
                  仅订阅
                </Button>
              </>
            )}
          </div>
        </div>
      </section>

      <Tabs.Root
        value={activeTab}
        onValueChange={(value) =>
          setActiveTab(value === 'members' ? 'members' : 'posts')
        }
        className="space-y-3"
      >
        <Tabs.List className="grid grid-cols-2 rounded-2xl border border-line-subtle bg-surface p-1 shadow-card">
          <Tabs.Trigger
            value="posts"
            data-testid="curated-list-tab-posts"
            className={cn(
              'inline-flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs sm:text-sm font-semibold transition',
              'data-[state=active]:bg-accent data-[state=active]:text-accent-foreground data-[state=active]:shadow-sm',
              'data-[state=inactive]:text-ink-secondary data-[state=inactive]:hover:bg-surface-subtle',
            )}
          >
            <List className="h-3.5 w-3.5" />
            <span>动态</span>
          </Tabs.Trigger>
          <Tabs.Trigger
            value="members"
            data-testid="curated-list-tab-members"
            className={cn(
              'inline-flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs sm:text-sm font-semibold transition',
              'data-[state=active]:bg-accent data-[state=active]:text-accent-foreground data-[state=active]:shadow-sm',
              'data-[state=inactive]:text-ink-secondary data-[state=inactive]:hover:bg-surface-subtle',
            )}
          >
            <Users className="h-3.5 w-3.5" />
            <span>成员</span>
            <span className="opacity-70 tabular-nums">
              ({list.membersCount})
            </span>
          </Tabs.Trigger>
        </Tabs.List>

        <Tabs.Content
          value="posts"
          data-testid="curated-list-posts-panel"
          className="space-y-3 outline-none"
        >
          {postsLoading ? (
            <PostCardSkeletonList count={3} label="正在加载列表动态..." />
          ) : postsError && posts.length === 0 ? (
            <Banner
              variant="danger"
              action={
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={postsLoading}
                  onClick={() => void reloadPostsFirstPage()}
                >
                  重试
                </Button>
              }
            >
              {postsError}
            </Banner>
          ) : posts.length === 0 ? (
            <div
              data-testid="curated-list-posts-empty"
              className="rounded-2xl border border-dashed border-line-strong bg-surface/80 px-6 py-12 text-center"
            >
              <List className="mx-auto h-7 w-7 text-ink-muted" />
              <p className="mt-2.5 text-sm font-semibold text-ink-primary">
                暂无可见动态
              </p>
              <p className="mt-1 text-xs text-ink-muted">
                列表成员发布新的公开动态后，会实时展示在这里。
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {posts.map((post) => (
                <PostCard
                  key={post.id}
                  post={post}
                  currentUserId={user?.id ?? null}
                  preferredLanguages={
                    preferredLanguages ?? user?.preferredLanguages
                  }
                  currentUserPinnedCount={
                    currentUserPinnedCount ?? user?.pinnedPostIds?.length
                  }
                  onOpen={() => onOpenPost(post.id)}
                  onToggleLike={handleToggleLike}
                  onToggleBookmark={handleToggleBookmark}
                  onManageBookmarkCollections={onManageBookmarkCollections}
                  onToggleRepost={handleToggleRepost}
                  onQuotePost={onQuotePost}
                  onDetachQuote={onDetachQuote}
                  onRestoreQuote={onRestoreQuote}
                  onShareViaDm={onShareViaDm}
                  onPostShared={handlePostShared}
                  onPollUpdated={handlePollUpdated}
                  onOpenAuthor={(authorId) => onOpenUserProfile(authorId)}
                  onSelectTag={
                    onSelectTag
                      ? (tag, e) => {
                          e.stopPropagation();
                          onSelectTag(tag);
                        }
                      : undefined
                  }
                  onRequireAuth={onRequireAuth}
                  onToast={onToast}
                  {...postCardAuthorAndSafetyProps}
                />
              ))}
              {postsError && (
                <Banner
                  variant="danger"
                  action={
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={postsLoadingMore}
                      onClick={() => void handleLoadMorePosts()}
                    >
                      重试
                    </Button>
                  }
                >
                  {postsError}
                </Banner>
              )}
              {postsHasMore && (
                <div className="flex justify-center pt-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={postsLoadingMore}
                    onClick={() => void handleLoadMorePosts()}
                  >
                    {postsLoadingMore && (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    )}
                    加载更多动态
                  </Button>
                </div>
              )}
            </div>
          )}
        </Tabs.Content>

        <Tabs.Content
          value="members"
          data-testid="curated-list-members-panel"
          className="space-y-3 outline-none"
        >
          {membersLoading ? (
            <ListCardSkeleton count={4} label="正在加载列表成员..." />
          ) : membersError && members.length === 0 ? (
            <Banner
              variant="danger"
              action={
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={membersLoading}
                  onClick={() => void loadMembersPage(0, false)}
                >
                  重试
                </Button>
              }
            >
              {membersError}
            </Banner>
          ) : members.length === 0 ? (
            <div
              data-testid="curated-list-members-empty"
              className="rounded-2xl border border-dashed border-line-strong bg-surface/80 px-6 py-12 text-center"
            >
              <Users className="mx-auto h-7 w-7 text-ink-muted" />
              <p className="mt-2.5 text-sm font-semibold text-ink-primary">
                列表暂无成员
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {members.map((member) => (
                <article
                  key={member.id}
                  data-testid={`curated-list-member-${member.id}`}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-line-subtle bg-surface p-3.5 shadow-card transition hover:border-line-strong"
                >
                  <a
                    href={buildUserHref(member.id)}
                    onClick={(e) =>
                      handleClientNavigation(e, () =>
                        onOpenUserProfile(member.id),
                      )
                    }
                    className="flex min-w-0 flex-1 items-center gap-3 group"
                  >
                    <AvatarBadge
                      seed={member.avatarSeed}
                      nickname={member.nickname}
                      avatarUrl={member.avatarUrl}
                      size="md"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-sm font-bold text-ink-primary group-hover:text-accent">
                          {member.nickname}
                        </span>
                        {member.isOfficial && (
                          <OfficialBadge label={member.officialBadge} />
                        )}
                      </div>
                      {member.bio && (
                        <p className="mt-0.5 line-clamp-1 text-xs text-ink-secondary">
                          {member.bio}
                        </p>
                      )}
                    </div>
                  </a>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => onOpenUserProfile(member.id)}
                    className="h-8 shrink-0 px-3 text-xs"
                  >
                    查看主页
                  </Button>
                </article>
              ))}
              {membersHasMore && (
                <div className="flex justify-center pt-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={membersLoadingMore}
                    onClick={() => void loadMembersPage(membersOffset, true)}
                  >
                    {membersLoadingMore && (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    )}
                    加载更多成员
                  </Button>
                </div>
              )}
            </div>
          )}
        </Tabs.Content>
      </Tabs.Root>
    </div>
  );
}
