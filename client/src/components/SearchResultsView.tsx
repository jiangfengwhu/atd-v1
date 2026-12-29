import type { PostLanguageCode } from '@shared/languages';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronRight,
  FileText,
  Hash,
  Info,
  List,
  Loader2,
  Package,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Users,
} from 'lucide-react';
import * as React from 'react';
import { ActiveFeedFilterBar } from '@/components/ActiveFeedFilterBar';
import { AvatarBadge } from '@/components/AvatarBadge';
import { BotBadge } from '@/components/BotBadge';
import {
  FeedSearchBox,
  type FeedSearchBoxProps,
} from '@/components/FeedSearchBox';
import { FollowActionButton } from '@/components/FollowActionButton';
import { OfficialBadge } from '@/components/OfficialBadge';
import { PostCard } from '@/components/PostCard';
import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import type { ShowToastFn } from '@/components/ui/toast';
import {
  computeOptimisticPostToggle,
  type PostSyncState,
  type ShareSyncState,
  usePostActions,
} from '@/hooks/usePostActions';
import type {
  PollSummary,
  PostItem,
  ShareChannel,
  UserListItem,
  UserProfile,
  UserStarterPackItem,
} from '@/lib/api';
import type { RequireAuthHandler } from '@/lib/authPrompt';
import { subscribeUserList, unsubscribeUserList } from '@/lib/feedApi';
import {
  buildPostCardAuthorAndSafetyProps,
  type PostCardAuthorAndSafetyCallbacks,
} from '@/lib/postCardActions';
import {
  buildCuratedListHref,
  buildStarterPackHref,
  buildTopicHref,
  buildUserHref,
  type FeedSort,
  handleClientNavigation,
  type SearchTab,
} from '@/lib/routes';
import {
  isBulkSafetyImportAction,
  isModerationListSafetyAction,
  isMutedWordSafetyAction,
  isThreadMuteSafetyAction,
  useSafetySync,
} from '@/lib/safetySync';
import {
  searchAllEntities,
  searchSingleEntity,
  type UnifiedSearchSection,
  type UnifiedSearchTopicItem,
  type UnifiedSearchUserItem,
} from '@/lib/searchApi';
import {
  buildSearchCriteriaKey,
  createSearchRequestController,
  formatSearchSectionCount,
  formatSearchTabCountBadge,
  getAllPostsSectionError,
  getVisibleSectionBoundedHasMore,
  getVisibleSectionCounts,
  hasAllTabVisibleContent,
  hasStructuredPostFilters as hasStructuredPostFiltersFn,
  INITIAL_SEARCH_RESULTS_STATE,
  isAbortError,
  searchResultsReducer,
  shouldShowPostOnlyFiltersNotice,
} from '@/lib/searchStateMachine';
import { toggleFollow } from '@/lib/userApi';
import { cn } from '@/lib/utils';

const TAB_META: ReadonlyArray<{
  id: SearchTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'all', label: '全部', icon: Sparkles },
  { id: 'posts', label: '动态', icon: FileText },
  { id: 'users', label: '用户', icon: Users },
  { id: 'topics', label: '话题', icon: Hash },
  { id: 'lists', label: '公开列表', icon: List },
  { id: 'starter_packs', label: '关注包', icon: Package },
];

const SINGLE_TAB_PAGE_SIZE = 20;
const ALL_TAB_PREVIEW_LIMIT = 5;

export interface DeletedPostSyncState {
  postId: string;
  seq: number;
}

const NOOP_TOGGLE_LIKE = () => {};

export interface SearchResultsViewProps
  extends PostCardAuthorAndSafetyCallbacks {
  query: string;
  activeTab: SearchTab;
  authorFilter: string;
  sinceFilter: string;
  untilFilter: string;
  langFilter: string;
  hasFilter?: string;
  excludeFilter?: string;
  mentionsFilter?: string;
  domainFilter?: string;
  sort: FeedSort;
  isAuthenticated: boolean;
  currentUser?: UserProfile | null;
  currentUserId: string | null;
  preferredLanguages?: readonly PostLanguageCode[];
  currentUserPinnedCount?: number;
  hiddenPostIds?: ReadonlySet<string>;
  pendingHidePostIds?: ReadonlySet<string>;
  shareSync?: ShareSyncState | null;
  postSync?: PostSyncState | null;
  deletedPostSync?: DeletedPostSyncState | null;
  authRevision: number;
  isCurrentSearchSaved: boolean;
  saveCurrentSearchDisabled: boolean;
  mobileSearchBoxProps: Omit<FeedSearchBoxProps, 'variant' | 'className'>;
  isTopicFollowed: (tag: string) => boolean;
  isTopicFollowPending: (tag: string) => boolean;
  onToggleTopicFollow: (
    tag: string,
    meta?: { postsCount?: number; heatScore?: number },
  ) => void;
  onSelectTab: (tab: SearchTab) => void;
  onChangeSort: (sort: FeedSort) => void;
  onClearSearch: () => void;
  onClearAuthorFilter: () => void;
  onClearSinceFilter: () => void;
  onClearUntilFilter: () => void;
  onClearLangFilter: () => void;
  onRemoveHasFilterItem?: (value: string) => void;
  onClearExcludeFilter?: () => void;
  onClearMentionsFilter?: () => void;
  onClearDomainFilter?: () => void;
  onToggleSaveCurrentSearch: () => void;
  onResetAllFilters: () => void;
  onBackToFeed: () => void;
  onOpenPost: (postId: string) => void;
  onReplyPost?: (post: PostItem) => void;
  onManageBookmarkCollections?: (post: PostItem, e: React.MouseEvent) => void;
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
  onLikeChanged?: (postId: string, liked: boolean, likesCount: number) => void;
  onBookmarkChanged?: (
    postId: string,
    bookmarked: boolean,
    bookmarksCount: number,
  ) => void;
  onRepostChanged?: (
    postId: string,
    reposted: boolean,
    repostsCount: number,
    quotesCount: number,
  ) => void;
  onPollUpdated?: (postId: string, poll: PollSummary) => void;
  onOpenUserProfile: (userId: string) => void;
  onOpenTopic: (tag: string) => void;
  onOpenCuratedList: (listId: string) => void;
  onOpenStarterPack: (packId: string) => void;
  onListSubscriptionChanged?: (list: UserListItem, subscribed: boolean) => void;
  onRequireAuth: RequireAuthHandler;
  onToast: ShowToastFn;
}

export interface SearchUserCardProps {
  user: UnifiedSearchUserItem;
  isSelf: boolean;
  pending: boolean;
  onOpenUserProfile: (userId: string) => void;
  onToggleFollowUser: (user: UnifiedSearchUserItem) => void;
}

export const SearchUserCard = React.memo(function SearchUserCard({
  user,
  isSelf,
  pending,
  onOpenUserProfile,
  onToggleFollowUser,
}: SearchUserCardProps) {
  const handleOpenProfile = React.useCallback(
    (e: React.MouseEvent<HTMLAnchorElement>) => {
      handleClientNavigation(e, () => onOpenUserProfile(user.id));
    },
    [onOpenUserProfile, user.id],
  );

  const handleToggleFollow = React.useCallback(() => {
    void onToggleFollowUser(user);
  }, [onToggleFollowUser, user]);

  return (
    <div
      data-testid={`search-user-card-${user.id}`}
      className="flex items-center justify-between gap-3 rounded-2xl border border-line-subtle bg-surface p-3.5 shadow-card transition-colors hover:border-line-strong"
    >
      <a
        href={buildUserHref(user.id)}
        onClick={handleOpenProfile}
        className="flex min-w-0 flex-1 items-center gap-3 text-left hover:opacity-85"
      >
        <AvatarBadge
          nickname={user.nickname}
          seed={user.avatarSeed}
          avatarUrl={user.avatarUrl}
          size="md"
        />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className="truncate text-sm font-bold text-ink-primary">
              {user.nickname}
            </span>
            {user.isOfficial && <OfficialBadge label={user.officialBadge} />}
            {user.isBot && <BotBadge size="sm" />}
            {user.handle && (
              <span className="truncate text-xs text-ink-muted">
                @{user.handle}
              </span>
            )}
          </div>
          {user.bio ? (
            <p className="mt-0.5 line-clamp-1 text-xs text-ink-secondary">
              {user.bio}
            </p>
          ) : null}
          <p className="mt-0.5 text-[11px] text-ink-muted">
            {user.followersCount} 粉丝
            {user.followsYou ? ' · 关注了你' : ''}
          </p>
        </div>
      </a>
      {!isSelf && (
        <FollowActionButton
          isFollowing={user.isFollowing}
          isRequested={Boolean(!user.isFollowing && user.hasRequestedFollow)}
          isPrivate={user.isPrivate}
          followsYou={user.followsYou}
          pending={pending}
          onClick={handleToggleFollow}
          className="h-8 shrink-0 rounded-full px-3.5 text-xs font-semibold"
        />
      )}
    </div>
  );
});

export interface SearchTopicCardProps {
  topic: UnifiedSearchTopicItem;
  followed: boolean;
  pending: boolean;
  onOpenTopic: (tag: string) => void;
  onToggleTopicFollow: (
    tag: string,
    meta?: { postsCount?: number; heatScore?: number },
  ) => void;
}

export const SearchTopicCard = React.memo(function SearchTopicCard({
  topic,
  followed,
  pending,
  onOpenTopic,
  onToggleTopicFollow,
}: SearchTopicCardProps) {
  const handleOpenTopic = React.useCallback(
    (e: React.MouseEvent<HTMLAnchorElement>) => {
      handleClientNavigation(e, () => onOpenTopic(topic.tag));
    },
    [onOpenTopic, topic.tag],
  );

  const handleToggleFollow = React.useCallback(() => {
    onToggleTopicFollow(topic.tag, {
      postsCount: topic.postsCount,
      heatScore: topic.heatScore,
    });
  }, [onToggleTopicFollow, topic.tag, topic.postsCount, topic.heatScore]);

  return (
    <div
      data-testid={`search-topic-card-${topic.tag}`}
      className="flex items-center justify-between gap-3 rounded-2xl border border-line-subtle bg-surface p-3.5 shadow-card transition-colors hover:border-line-strong"
    >
      <a
        href={buildTopicHref(topic.tag)}
        onClick={handleOpenTopic}
        className="flex min-w-0 flex-1 items-center gap-3 text-left hover:opacity-85"
      >
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent/10 text-accent-text">
          <Hash className="h-4 w-4" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-bold text-ink-primary">
            #{topic.tag}
          </p>
          <p className="mt-0.5 text-xs text-ink-muted">
            {topic.postsCount} 条公开动态
          </p>
        </div>
      </a>
      <Button
        type="button"
        size="sm"
        variant={followed ? 'outline' : 'default'}
        disabled={pending}
        onClick={handleToggleFollow}
        className="h-8 shrink-0 rounded-full px-3.5 text-xs font-semibold"
      >
        {pending ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
        ) : followed ? (
          <>
            <Check className="mr-1 h-3.5 w-3.5" />
            已关注
          </>
        ) : (
          <>
            <Plus className="mr-1 h-3.5 w-3.5" />
            关注话题
          </>
        )}
      </Button>
    </div>
  );
});

export interface SearchListCardProps {
  list: UserListItem;
  isOwner: boolean;
  pending: boolean;
  onOpenCuratedList: (listId: string) => void;
  onToggleListSubscription: (list: UserListItem) => void;
}

export const SearchListCard = React.memo(function SearchListCard({
  list,
  isOwner,
  pending,
  onOpenCuratedList,
  onToggleListSubscription,
}: SearchListCardProps) {
  const isSubscribed = Boolean(list.isSubscribed);

  const handleOpenListLink = React.useCallback(
    (e: React.MouseEvent<HTMLAnchorElement>) => {
      handleClientNavigation(e, () => onOpenCuratedList(list.id));
    },
    [onOpenCuratedList, list.id],
  );

  const handleOpenListButton = React.useCallback(() => {
    onOpenCuratedList(list.id);
  }, [onOpenCuratedList, list.id]);

  const handleToggleSubscription = React.useCallback(() => {
    void onToggleListSubscription(list);
  }, [onToggleListSubscription, list]);

  return (
    <div
      data-testid={`search-list-card-${list.id}`}
      className="flex items-start justify-between gap-3 rounded-2xl border border-line-subtle bg-surface p-3.5 shadow-card transition-colors hover:border-line-strong"
    >
      <a
        href={buildCuratedListHref(list.id)}
        onClick={handleOpenListLink}
        className="flex min-w-0 flex-1 items-start gap-3 text-left hover:opacity-85"
      >
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-surface-muted text-ink-secondary">
          <List className="h-4 w-4" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-bold text-ink-primary">
            {list.name}
          </p>
          {list.description ? (
            <p className="mt-0.5 line-clamp-2 text-xs text-ink-secondary">
              {list.description}
            </p>
          ) : null}
          <p className="mt-1 text-[11px] text-ink-muted">
            {list.owner ? `由 ${list.owner.nickname} 创建 · ` : ''}
            {list.membersCount} 位成员 · {list.subscribersCount ?? 0} 人订阅
          </p>
        </div>
      </a>
      {!isOwner ? (
        <Button
          type="button"
          size="sm"
          variant={isSubscribed ? 'outline' : 'default'}
          disabled={pending}
          onClick={handleToggleSubscription}
          className="h-8 shrink-0 rounded-full px-3.5 text-xs font-semibold"
        >
          {pending ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : isSubscribed ? (
            '已订阅'
          ) : (
            '订阅列表'
          )}
        </Button>
      ) : (
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={handleOpenListButton}
          className="h-8 shrink-0 rounded-full px-3 text-xs font-semibold"
        >
          查看
        </Button>
      )}
    </div>
  );
});

export interface SearchStarterPackCardProps {
  pack: UserStarterPackItem;
  onOpenStarterPack: (packId: string) => void;
}

export const SearchStarterPackCard = React.memo(function SearchStarterPackCard({
  pack,
  onOpenStarterPack,
}: SearchStarterPackCardProps) {
  const previewMembers = pack.previewMembers ?? [];

  const handleOpenPack = React.useCallback(
    (e: React.MouseEvent<HTMLAnchorElement>) => {
      handleClientNavigation(e, () => onOpenStarterPack(pack.id));
    },
    [onOpenStarterPack, pack.id],
  );

  return (
    <a
      href={buildStarterPackHref(pack.id)}
      data-testid={`search-starter-pack-card-${pack.id}`}
      onClick={handleOpenPack}
      className="block rounded-2xl border border-line-subtle bg-surface p-3.5 shadow-card transition-colors hover:border-line-strong"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <Package className="h-4 w-4 shrink-0 text-accent-text" />
            <p className="truncate text-sm font-bold text-ink-primary">
              {pack.title}
            </p>
          </div>
          {pack.description ? (
            <p className="mt-1 line-clamp-2 text-xs text-ink-secondary">
              {pack.description}
            </p>
          ) : null}
          <p className="mt-1.5 text-[11px] text-ink-muted">
            创建者：{pack.creator.nickname} · {pack.membersCount} 位成员
          </p>
        </div>
        <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-surface-muted px-2.5 py-1 text-xs font-semibold text-accent-text">
          打开
          <ChevronRight className="h-3.5 w-3.5" />
        </span>
      </div>
      {previewMembers.length > 0 && (
        <div className="mt-2.5 flex items-center gap-1.5">
          <div className="flex -space-x-2">
            {previewMembers.slice(0, 5).map((member) => (
              <div key={member.id} className="rounded-full ring-2 ring-surface">
                <AvatarBadge
                  nickname={member.nickname}
                  seed={member.avatarSeed}
                  avatarUrl={member.avatarUrl}
                  size="sm"
                />
              </div>
            ))}
          </div>
          <span className="text-[11px] text-ink-muted">
            包含{' '}
            {previewMembers
              .slice(0, 3)
              .map((m) => m.nickname)
              .join('、')}
            {pack.membersCount > 3 ? ` 等 ${pack.membersCount} 人` : ''}
          </span>
        </div>
      )}
    </a>
  );
});

export interface SearchAllSectionHeaderProps {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  total: number;
  hasMore: boolean;
  itemsCount: number;
  viewAllTestId: string;
  onViewAll: () => void;
}

export const SearchAllSectionHeader = React.memo(
  function SearchAllSectionHeader({
    icon: Icon,
    title,
    total,
    hasMore,
    itemsCount,
    viewAllTestId,
    onViewAll,
  }: SearchAllSectionHeaderProps) {
    const countLabel = formatSearchSectionCount(total, hasMore, itemsCount);
    const showViewAll = hasMore || total > itemsCount;

    return (
      <div className="flex items-center justify-between px-1">
        <h2 className="inline-flex items-center gap-1.5 text-sm font-bold text-ink-primary">
          <Icon className="h-4 w-4 text-accent-text" />
          {title}
          <span className="text-xs font-normal text-ink-muted">
            ({countLabel})
          </span>
        </h2>
        {showViewAll && (
          <button
            type="button"
            data-testid={viewAllTestId}
            onClick={onViewAll}
            className="inline-flex items-center gap-0.5 text-xs font-semibold text-accent-text hover:underline"
          >
            查看全部
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
    );
  },
);

export interface SearchAllPostsSectionProps {
  section: UnifiedSearchSection<PostItem>;
  currentUserId?: string | null;
  preferredLanguages?: readonly PostLanguageCode[];
  currentUserPinnedCount?: number;
  hiddenPostIds?: ReadonlySet<string>;
  pendingHidePostIds?: ReadonlySet<string>;
  onSelectPostsTab: () => void;
  onRetrySearch: () => void;
  onOpenPost: (postId: string) => void;
  onOpenUserProfile: (userId: string) => void;
  onOpenTopic: (tag: string) => void;
  onSelectTag?: (tag: string, e: React.MouseEvent) => void;
  onReplyPost?: (post: PostItem) => void;
  onToggleLike?: (postId: string, e: React.MouseEvent) => void;
  onToggleBookmark?: (postId: string, e: React.MouseEvent) => void;
  onManageBookmarkCollections?: (post: PostItem, e: React.MouseEvent) => void;
  onToggleRepost?: (
    postId: string,
    currentlyReposted: boolean,
    e?: React.MouseEvent,
  ) => void;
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
    channel: ShareChannel,
  ) => void;
  onPollUpdated?: (postId: string, poll: PollSummary) => void;
  onRequireAuth?: RequireAuthHandler;
  onToast?: ShowToastFn;
  authorAndSafetyProps?: PostCardAuthorAndSafetyCallbacks;
}

export const SearchAllPostsSection = React.memo(function SearchAllPostsSection({
  section,
  currentUserId = null,
  preferredLanguages,
  currentUserPinnedCount,
  hiddenPostIds,
  pendingHidePostIds,
  onSelectPostsTab,
  onRetrySearch,
  onOpenPost,
  onOpenUserProfile,
  onOpenTopic,
  onSelectTag,
  onReplyPost,
  onToggleLike,
  onToggleBookmark,
  onManageBookmarkCollections,
  onToggleRepost,
  onQuotePost,
  onDetachQuote,
  onRestoreQuote,
  onShareViaDm,
  onPostShared,
  onPollUpdated,
  onRequireAuth,
  onToast,
  authorAndSafetyProps,
}: SearchAllPostsSectionProps) {
  const postsError =
    typeof section.error === 'string' && section.error.trim().length > 0
      ? section.error.trim()
      : null;

  const fallbackSelectTag = React.useCallback(
    (tag: string, e: React.MouseEvent) => {
      e.stopPropagation();
      onOpenTopic(tag);
    },
    [onOpenTopic],
  );
  const resolvedSelectTag = onSelectTag ?? fallbackSelectTag;
  const resolvedToggleLike = onToggleLike ?? NOOP_TOGGLE_LIKE;

  if (!postsError && section.items.length === 0) {
    return null;
  }

  return (
    <section
      aria-label="匹配的动态"
      data-testid="search-section-posts"
      className="space-y-2.5"
    >
      <div className="flex items-center justify-between px-1">
        <h2 className="inline-flex items-center gap-1.5 text-sm font-bold text-ink-primary">
          <FileText className="h-4 w-4 text-accent-text" />
          动态
          {!postsError && (
            <span className="text-xs font-normal text-ink-muted">
              (
              {formatSearchSectionCount(
                section.total,
                section.hasMore,
                section.items.length,
              )}
              )
            </span>
          )}
        </h2>
        {!postsError &&
          (section.hasMore || section.total > section.items.length) && (
            <button
              type="button"
              data-testid="search-section-view-all-posts"
              onClick={onSelectPostsTab}
              className="inline-flex items-center gap-0.5 text-xs font-semibold text-accent-text hover:underline"
            >
              查看全部
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          )}
      </div>
      {postsError ? (
        <Banner
          variant="danger"
          data-testid="search-section-posts-error"
          className="flex flex-col items-center justify-center rounded-2xl bg-surface px-5 py-6 text-center shadow-card"
        >
          <p className="text-sm font-medium text-danger-fg">{postsError}</p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            data-testid="search-section-posts-retry"
            onClick={onRetrySearch}
            className="mt-3 rounded-full"
          >
            <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
            重试
          </Button>
        </Banner>
      ) : (
        <div className="space-y-2.5">
          {section.items.map((post) => (
            <PostCard
              key={post.id}
              post={post}
              currentUserId={currentUserId}
              preferredLanguages={preferredLanguages}
              currentUserPinnedCount={currentUserPinnedCount}
              isHidden={hiddenPostIds?.has(post.id) ?? false}
              hidePending={pendingHidePostIds?.has(post.id) ?? false}
              onOpen={onOpenPost}
              onReplyPost={onReplyPost}
              onToggleLike={resolvedToggleLike}
              onToggleBookmark={onToggleBookmark}
              onManageBookmarkCollections={
                currentUserId && post.bookmarkedByMe
                  ? onManageBookmarkCollections
                  : undefined
              }
              onToggleRepost={onToggleRepost}
              onQuotePost={onQuotePost}
              onDetachQuote={onDetachQuote}
              onRestoreQuote={onRestoreQuote}
              onShareViaDm={onShareViaDm}
              onPostShared={onPostShared}
              onPollUpdated={onPollUpdated}
              onOpenAuthor={onOpenUserProfile}
              onSelectTag={resolvedSelectTag}
              onRequireAuth={onRequireAuth}
              onToast={onToast}
              {...authorAndSafetyProps}
            />
          ))}
        </div>
      )}
    </section>
  );
});

export const SearchResultsView = React.memo(function SearchResultsView({
  query,
  activeTab,
  authorFilter,
  sinceFilter,
  untilFilter,
  langFilter,
  hasFilter = '',
  excludeFilter = '',
  mentionsFilter = '',
  domainFilter = '',
  sort,
  isAuthenticated,
  currentUser = null,
  currentUserId,
  preferredLanguages,
  currentUserPinnedCount,
  hiddenPostIds,
  pendingHidePostIds,
  shareSync,
  postSync,
  deletedPostSync,
  authRevision,
  isCurrentSearchSaved,
  saveCurrentSearchDisabled,
  mobileSearchBoxProps,
  isTopicFollowed,
  isTopicFollowPending,
  onToggleTopicFollow,
  onSelectTab,
  onChangeSort,
  onClearSearch,
  onClearAuthorFilter,
  onClearSinceFilter,
  onClearUntilFilter,
  onClearLangFilter,
  onRemoveHasFilterItem,
  onClearExcludeFilter,
  onClearMentionsFilter,
  onClearDomainFilter,
  onToggleSaveCurrentSearch,
  onResetAllFilters,
  onBackToFeed,
  onOpenPost,
  onReplyPost,
  onManageBookmarkCollections,
  onQuotePost,
  onDetachQuote,
  onRestoreQuote,
  onShareViaDm,
  onPostShared,
  onLikeChanged,
  onBookmarkChanged,
  onRepostChanged,
  onPollUpdated,
  onOpenUserProfile,
  onOpenTopic,
  onOpenCuratedList,
  onOpenStarterPack,
  onListSubscriptionChanged,
  onAddAuthorToList,
  onToggleMuteThread,
  onHidePost,
  onUnhidePost,
  onMuteAuthor,
  onBlockAuthor,
  onReportPost,
  onEditPost,
  onDeleteAndRedraftPost,
  onDeletePost,
  onTogglePin,
  onViewHistory,
  onRequireAuth,
  onToast,
}: SearchResultsViewProps) {
  const [state, dispatch] = React.useReducer(
    searchResultsReducer,
    INITIAL_SEARCH_RESULTS_STATE,
  );
  const {
    allData,
    scopedCounts,
    singleItems,
    singleTotal,
    singleHasMore,
    loading,
    loadingMore,
    error,
  } = state;
  const [reloadNonce, setReloadNonce] = React.useState(0);

  const [pendingUserFollowIds, setPendingUserFollowIds] = React.useState<
    ReadonlySet<string>
  >(() => new Set());
  const pendingUserFollowIdsRef =
    React.useRef<ReadonlySet<string>>(pendingUserFollowIds);
  pendingUserFollowIdsRef.current = pendingUserFollowIds;

  const [pendingListSubIds, setPendingListSubIds] = React.useState<
    ReadonlySet<string>
  >(() => new Set());
  const pendingListSubIdsRef =
    React.useRef<ReadonlySet<string>>(pendingListSubIds);
  pendingListSubIdsRef.current = pendingListSubIds;

  const requestControllerRef = React.useRef(createSearchRequestController());
  const stateRef = React.useRef(state);
  stateRef.current = state;
  const activeTabRef = React.useRef(activeTab);
  activeTabRef.current = activeTab;

  const findLoadedPost = React.useCallback(
    (postId: string): PostItem | null => {
      const currentState = stateRef.current;
      const primaryList =
        activeTabRef.current === 'posts'
          ? (currentState.singleItems as PostItem[])
          : (currentState.allData?.sections.posts.items ?? []);
      const primaryMatch = primaryList.find((post) => post.id === postId);
      if (primaryMatch) return primaryMatch;
      const fallbackList =
        activeTabRef.current === 'posts'
          ? (currentState.allData?.sections.posts.items ?? [])
          : [];
      return fallbackList.find((post) => post.id === postId) ?? null;
    },
    [],
  );

  const handlePostActionError = React.useCallback(
    (msg: string) => onToast(msg, 'error'),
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
    onActionError: handlePostActionError,
    onLikeOptimistic: (postId) => {
      const target = findLoadedPost(postId);
      if (!target) return undefined;
      const transition = computeOptimisticPostToggle(target, 'like');
      dispatch({
        type: 'PATCH_POST',
        activeTab: activeTabRef.current,
        postId,
        patch: transition.optimisticPatch,
      });
      return () => {
        dispatch({
          type: 'PATCH_POST',
          activeTab: activeTabRef.current,
          postId,
          patch: transition.rollbackPatch,
        });
      };
    },
    onBookmarkOptimistic: (postId) => {
      const target = findLoadedPost(postId);
      if (!target) return undefined;
      const transition = computeOptimisticPostToggle(target, 'bookmark');
      dispatch({
        type: 'PATCH_POST',
        activeTab: activeTabRef.current,
        postId,
        patch: transition.optimisticPatch,
      });
      return () => {
        dispatch({
          type: 'PATCH_POST',
          activeTab: activeTabRef.current,
          postId,
          patch: transition.rollbackPatch,
        });
      };
    },
    onRepostOptimistic: (postId, currentlyReposted) => {
      const target = findLoadedPost(postId);
      if (!target) return undefined;
      const transition = computeOptimisticPostToggle(
        target,
        'repost',
        currentlyReposted,
      );
      dispatch({
        type: 'PATCH_POST',
        activeTab: activeTabRef.current,
        postId,
        patch: transition.optimisticPatch,
      });
      return () => {
        dispatch({
          type: 'PATCH_POST',
          activeTab: activeTabRef.current,
          postId,
          patch: transition.rollbackPatch,
        });
      };
    },
    onLikeToggled: (postId, res) => {
      dispatch({
        type: 'PATCH_POST',
        activeTab: activeTabRef.current,
        postId,
        patch: {
          likedByMe: res.liked,
          likesCount: res.likesCount,
        },
      });
      onLikeChanged?.(postId, res.liked, res.likesCount);
    },
    onBookmarkToggled: (postId, res) => {
      dispatch({
        type: 'PATCH_POST',
        activeTab: activeTabRef.current,
        postId,
        patch: {
          bookmarkedByMe: res.bookmarked,
          bookmarksCount: res.bookmarksCount,
        },
      });
      onBookmarkChanged?.(postId, res.bookmarked, res.bookmarksCount);
    },
    onRepostToggled: (postId, res) => {
      dispatch({
        type: 'PATCH_POST',
        activeTab: activeTabRef.current,
        postId,
        patch: {
          repostedByMe: res.reposted,
          repostsCount: res.repostsCount,
          quotesCount: res.quotesCount,
        },
      });
      onRepostChanged?.(
        postId,
        res.reposted,
        res.repostsCount,
        res.quotesCount,
      );
      onToast(res.reposted ? '已转发到主页' : '已取消转发');
    },
    onShareSynced: (postId, sharesCount) => {
      dispatch({
        type: 'PATCH_POST',
        activeTab: activeTabRef.current,
        postId,
        patch: { sharesCount },
      });
    },
    onPostSynced: (postId, patch, pinContext) => {
      dispatch({
        type: 'APPLY_POST_SYNC',
        activeTab: activeTabRef.current,
        postId,
        patch,
        pinContext,
      });
    },
    onPostShared,
  });

  React.useEffect(() => {
    if (!deletedPostSync?.postId) return;
    dispatch({
      type: 'REMOVE_POST',
      activeTab: activeTabRef.current,
      postId: deletedPostSync.postId,
    });
  }, [deletedPostSync]);

  useSafetySync((event) => {
    if (isThreadMuteSafetyAction(event.action) && event.rootPostId) {
      dispatch({
        type: 'APPLY_THREAD_MUTE',
        activeTab: activeTabRef.current,
        rootPostId: event.rootPostId,
        isThreadMuted: event.action === 'thread_mute',
      });
      return;
    }

    if (event.action === 'block' || event.action === 'mute') {
      if (event.userId) {
        dispatch({
          type: 'REMOVE_POSTS_BY_SAFETY_USER',
          activeTab: activeTabRef.current,
          userId: event.userId,
        });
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
      setReloadNonce((n) => n + 1);
    }
  });

  const handlePollUpdated = React.useCallback(
    (postId: string, updatedPoll: PollSummary) => {
      dispatch({
        type: 'PATCH_POST',
        activeTab: activeTabRef.current,
        postId,
        patch: { poll: updatedPoll },
      });
      onPollUpdated?.(postId, updatedPoll);
    },
    [onPollUpdated],
  );

  const handleSelectPostTag = React.useCallback(
    (tag: string, e: React.MouseEvent) => {
      e.stopPropagation();
      onOpenTopic(tag);
    },
    [onOpenTopic],
  );

  const resolvedPreferredLanguages =
    preferredLanguages ?? currentUser?.preferredLanguages;
  const resolvedPinnedCount =
    currentUserPinnedCount ?? currentUser?.pinnedPostIds?.length;

  const authorAndSafetyProps = React.useMemo(
    () =>
      buildPostCardAuthorAndSafetyProps({
        onAddAuthorToList,
        onToggleMuteThread,
        onHidePost,
        onUnhidePost,
        onMuteAuthor,
        onBlockAuthor,
        onReportPost,
        onEditPost,
        onDeleteAndRedraftPost,
        onDeletePost,
        onTogglePin,
        onViewHistory,
      }),
    [
      onAddAuthorToList,
      onToggleMuteThread,
      onHidePost,
      onUnhidePost,
      onMuteAuthor,
      onBlockAuthor,
      onReportPost,
      onEditPost,
      onDeleteAndRedraftPost,
      onDeletePost,
      onTogglePin,
      onViewHistory,
    ],
  );

  const trimmedQuery = query.trim();
  const criteria = React.useMemo(
    () => ({
      query: trimmedQuery,
      authorFilter,
      sinceFilter,
      untilFilter,
      langFilter,
      hasFilter,
      excludeFilter,
      mentionsFilter,
      domainFilter,
      sort,
      authRevision,
    }),
    [
      trimmedQuery,
      authorFilter,
      sinceFilter,
      untilFilter,
      langFilter,
      hasFilter,
      excludeFilter,
      mentionsFilter,
      domainFilter,
      sort,
      authRevision,
    ],
  );
  const hasStructuredPostFilters = hasStructuredPostFiltersFn(criteria);
  const hasAnyCriteria = Boolean(trimmedQuery || hasStructuredPostFilters);
  const showPostOnlyFiltersNotice = shouldShowPostOnlyFiltersNotice(
    activeTab,
    criteria,
  );

  const criteriaKey = React.useMemo(
    () => buildSearchCriteriaKey(criteria),
    [criteria],
  );
  const sectionCounts = React.useMemo(
    () => getVisibleSectionCounts(scopedCounts, criteriaKey),
    [scopedCounts, criteriaKey],
  );
  const sectionBoundedHasMore = React.useMemo(
    () => getVisibleSectionBoundedHasMore(scopedCounts, criteriaKey),
    [scopedCounts, criteriaKey],
  );

  const searchKey = `${activeTab}|${criteriaKey}|${reloadNonce}`;

  React.useEffect(() => {
    void searchKey;
    const requestController = requestControllerRef.current;

    if (!hasAnyCriteria) {
      requestController.abortAll();
      dispatch({ type: 'RESET_EMPTY' });
      return;
    }

    const request = requestController.beginPrimaryRequest();
    dispatch({ type: 'PRIMARY_REQUEST_START', criteriaKey });

    if (activeTab === 'all') {
      void searchAllEntities(
        {
          q: trimmedQuery || undefined,
          author: authorFilter || undefined,
          since: sinceFilter || undefined,
          until: untilFilter || undefined,
          lang: langFilter || undefined,
          has: hasFilter || undefined,
          exclude: excludeFilter || undefined,
          mentions: mentionsFilter || undefined,
          domain: domainFilter || undefined,
          sort,
          limit: ALL_TAB_PREVIEW_LIMIT,
        },
        { signal: request.signal },
      )
        .then((res) => {
          if (!request.isCurrent()) return;
          dispatch({
            type: 'PRIMARY_ALL_SUCCESS',
            criteriaKey,
            data: res,
          });
        })
        .catch((err: unknown) => {
          if (!request.isCurrent()) return;
          if (isAbortError(err)) return;
          dispatch({
            type: 'PRIMARY_REQUEST_ERROR',
            message:
              err instanceof Error ? err.message : '搜索失败，请稍后重试',
          });
        })
        .finally(() => {
          request.finish();
        });
    } else {
      void searchSingleEntity(
        {
          type: activeTab,
          q: trimmedQuery || undefined,
          author: activeTab === 'posts' ? authorFilter || undefined : undefined,
          since: activeTab === 'posts' ? sinceFilter || undefined : undefined,
          until: activeTab === 'posts' ? untilFilter || undefined : undefined,
          lang: activeTab === 'posts' ? langFilter || undefined : undefined,
          has: activeTab === 'posts' ? hasFilter || undefined : undefined,
          exclude:
            activeTab === 'posts' ? excludeFilter || undefined : undefined,
          mentions:
            activeTab === 'posts' ? mentionsFilter || undefined : undefined,
          domain: activeTab === 'posts' ? domainFilter || undefined : undefined,
          sort: activeTab === 'posts' ? sort : undefined,
          limit: SINGLE_TAB_PAGE_SIZE,
          offset: 0,
        },
        { signal: request.signal },
      )
        .then((res) => {
          if (!request.isCurrent()) return;
          dispatch({
            type: 'PRIMARY_SINGLE_SUCCESS',
            criteriaKey,
            tab: activeTab,
            data: res,
          });
        })
        .catch((err: unknown) => {
          if (!request.isCurrent()) return;
          if (isAbortError(err)) return;
          dispatch({
            type: 'PRIMARY_REQUEST_ERROR',
            message:
              err instanceof Error ? err.message : '搜索失败，请稍后重试',
          });
        })
        .finally(() => {
          request.finish();
        });
    }

    return () => {
      requestController.abortAll();
    };
  }, [
    searchKey,
    criteriaKey,
    hasAnyCriteria,
    activeTab,
    trimmedQuery,
    authorFilter,
    sinceFilter,
    untilFilter,
    langFilter,
    hasFilter,
    excludeFilter,
    mentionsFilter,
    domainFilter,
    sort,
  ]);

  const handleLoadMore = React.useCallback(async () => {
    if (activeTab === 'all' || loading || loadingMore || !singleHasMore) return;
    const request = requestControllerRef.current.beginLoadMoreRequest();
    dispatch({ type: 'LOAD_MORE_START' });
    try {
      const res = await searchSingleEntity(
        {
          type: activeTab,
          q: trimmedQuery || undefined,
          author: activeTab === 'posts' ? authorFilter || undefined : undefined,
          since: activeTab === 'posts' ? sinceFilter || undefined : undefined,
          until: activeTab === 'posts' ? untilFilter || undefined : undefined,
          lang: activeTab === 'posts' ? langFilter || undefined : undefined,
          has: activeTab === 'posts' ? hasFilter || undefined : undefined,
          exclude:
            activeTab === 'posts' ? excludeFilter || undefined : undefined,
          mentions:
            activeTab === 'posts' ? mentionsFilter || undefined : undefined,
          domain: activeTab === 'posts' ? domainFilter || undefined : undefined,
          sort: activeTab === 'posts' ? sort : undefined,
          limit: SINGLE_TAB_PAGE_SIZE,
          offset: singleItems.length,
        },
        { signal: request.signal },
      );
      if (!request.isCurrent()) return;
      dispatch({
        type: 'LOAD_MORE_SUCCESS',
        criteriaKey,
        tab: activeTab,
        data: res,
      });
    } catch (err) {
      if (!request.isCurrent()) return;
      if (!isAbortError(err)) {
        onToast(err instanceof Error ? err.message : '加载更多搜索结果失败');
      }
      dispatch({ type: 'LOAD_MORE_END' });
    } finally {
      request.finish();
    }
  }, [
    activeTab,
    criteriaKey,
    loading,
    loadingMore,
    singleHasMore,
    trimmedQuery,
    authorFilter,
    sinceFilter,
    untilFilter,
    langFilter,
    hasFilter,
    excludeFilter,
    mentionsFilter,
    domainFilter,
    sort,
    singleItems.length,
    onToast,
  ]);

  const handleToggleFollowUser = React.useCallback(
    async (targetUser: UnifiedSearchUserItem) => {
      if (!isAuthenticated) {
        onRequireAuth(() => {
          void handleToggleFollowUser(targetUser);
        });
        return;
      }
      if (pendingUserFollowIdsRef.current.has(targetUser.id)) return;

      setPendingUserFollowIds((prev) => {
        const next = new Set(prev);
        next.add(targetUser.id);
        pendingUserFollowIdsRef.current = next;
        return next;
      });
      try {
        const res = await toggleFollow(targetUser.id);
        const applyUserPatch = (u: UnifiedSearchUserItem) =>
          u.id === targetUser.id
            ? {
                ...u,
                isFollowing: res.following,
                hasRequestedFollow: Boolean(res.requested),
                followersCount:
                  typeof res.followersCount === 'number'
                    ? res.followersCount
                    : u.followersCount,
              }
            : u;
        dispatch({
          type: 'PATCH_USER',
          activeTab,
          patch: applyUserPatch,
        });
        onToast(
          res.requested
            ? '已发送关注请求'
            : res.following
              ? `已关注 ${targetUser.nickname}`
              : `已取消关注 ${targetUser.nickname}`,
        );
      } catch (err) {
        onToast(err instanceof Error ? err.message : '操作失败，请稍后重试');
      } finally {
        setPendingUserFollowIds((prev) => {
          const next = new Set(prev);
          next.delete(targetUser.id);
          pendingUserFollowIdsRef.current = next;
          return next;
        });
      }
    },
    [isAuthenticated, onRequireAuth, activeTab, onToast],
  );

  const handleToggleListSubscription = React.useCallback(
    async (list: UserListItem) => {
      if (!isAuthenticated) {
        onRequireAuth(() => {
          void handleToggleListSubscription(list);
        });
        return;
      }
      if (pendingListSubIdsRef.current.has(list.id)) return;
      const currentlySubscribed = Boolean(list.isSubscribed);

      setPendingListSubIds((prev) => {
        const next = new Set(prev);
        next.add(list.id);
        pendingListSubIdsRef.current = next;
        return next;
      });
      try {
        if (currentlySubscribed) {
          await unsubscribeUserList(list.id);
        } else {
          await subscribeUserList(list.id);
        }
        const nextSubscribed = !currentlySubscribed;
        const patchList = (item: UserListItem) =>
          item.id === list.id
            ? {
                ...item,
                isSubscribed: nextSubscribed,
                subscribersCount: Math.max(
                  0,
                  (item.subscribersCount ?? 0) + (nextSubscribed ? 1 : -1),
                ),
              }
            : item;
        dispatch({
          type: 'PATCH_LIST',
          activeTab,
          patch: patchList,
        });
        onListSubscriptionChanged?.(list, nextSubscribed);
        onToast(
          nextSubscribed ? `已订阅列表「${list.name}」` : '已取消订阅该列表',
        );
      } catch (err) {
        onToast(
          err instanceof Error ? err.message : '订阅操作失败，请稍后重试',
        );
      } finally {
        setPendingListSubIds((prev) => {
          const next = new Set(prev);
          next.delete(list.id);
          pendingListSubIdsRef.current = next;
          return next;
        });
      }
    },
    [
      isAuthenticated,
      onRequireAuth,
      activeTab,
      onListSubscriptionChanged,
      onToast,
    ],
  );

  const handleRetrySearch = React.useCallback(() => {
    setReloadNonce((n) => n + 1);
  }, []);

  const handleSortLatest = React.useCallback(() => {
    onChangeSort('latest');
  }, [onChangeSort]);

  const handleSortHot = React.useCallback(() => {
    onChangeSort('hot');
  }, [onChangeSort]);

  const handleSelectPostsTab = React.useCallback(() => {
    onSelectTab('posts');
  }, [onSelectTab]);

  const handleSelectAllTab = React.useCallback(() => {
    onSelectTab('all');
  }, [onSelectTab]);

  const handleLoadMoreClick = React.useCallback(() => {
    void handleLoadMore();
  }, [handleLoadMore]);

  const renderUserCard = (user: UnifiedSearchUserItem) => {
    const isSelf =
      user.isSelf || (currentUserId !== null && user.id === currentUserId);
    return (
      <SearchUserCard
        key={user.id}
        user={user}
        isSelf={isSelf}
        pending={pendingUserFollowIds.has(user.id)}
        onOpenUserProfile={onOpenUserProfile}
        onToggleFollowUser={handleToggleFollowUser}
      />
    );
  };

  const renderTopicCard = (topic: UnifiedSearchTopicItem) => {
    const followed = isTopicFollowed(topic.tag) || topic.isFollowing;
    const pending = isTopicFollowPending(topic.tag);
    return (
      <SearchTopicCard
        key={topic.tag}
        topic={topic}
        followed={followed}
        pending={pending}
        onOpenTopic={onOpenTopic}
        onToggleTopicFollow={onToggleTopicFollow}
      />
    );
  };

  const renderListCard = (list: UserListItem) => {
    const isOwner = Boolean(
      list.isOwner || (currentUserId && list.ownerId === currentUserId),
    );
    return (
      <SearchListCard
        key={list.id}
        list={list}
        isOwner={isOwner}
        pending={pendingListSubIds.has(list.id)}
        onOpenCuratedList={onOpenCuratedList}
        onToggleListSubscription={handleToggleListSubscription}
      />
    );
  };

  const renderStarterPackCard = (pack: UserStarterPackItem) => (
    <SearchStarterPackCard
      key={pack.id}
      pack={pack}
      onOpenStarterPack={onOpenStarterPack}
    />
  );

  const postsTotalForBar = React.useMemo(
    () =>
      activeTab === 'all'
        ? (allData?.sections.posts.total ?? sectionCounts.posts ?? 0)
        : activeTab === 'posts'
          ? singleTotal
          : (sectionCounts.posts ?? 0),
    [
      activeTab,
      allData?.sections.posts.total,
      sectionCounts.posts,
      singleTotal,
    ],
  );

  const allPostsSectionError = React.useMemo(
    () => getAllPostsSectionError(allData),
    [allData],
  );

  const allHasAnyHit = React.useMemo(
    () => hasAllTabVisibleContent(allData),
    [allData],
  );

  return (
    <div data-testid="search-results-view" className="space-y-3 pb-10">
      {/* Sticky Header & Tabs */}
      <div className="sticky top-0 z-10 -mx-4 border-b border-line-subtle bg-canvas/90 px-4 pt-3 backdrop-blur-md">
        <div className="flex items-center justify-between gap-2 pb-2.5">
          <div className="flex min-w-0 items-center gap-2">
            <button
              type="button"
              onClick={onBackToFeed}
              aria-label="返回社区首页"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-ink-secondary transition-colors hover:bg-surface-muted hover:text-ink-primary"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <div className="min-w-0">
              <h1 className="truncate text-base font-bold text-ink-primary">
                {trimmedQuery ? `搜索「${trimmedQuery}」` : '全局搜索'}
              </h1>
            </div>
          </div>
          {activeTab === 'posts' && (
            <div className="flex shrink-0 items-center gap-1 rounded-full bg-surface-muted p-0.5 text-xs">
              <button
                type="button"
                onClick={handleSortLatest}
                className={cn(
                  'rounded-full px-2.5 py-1 font-semibold transition-colors',
                  sort !== 'hot'
                    ? 'bg-surface text-ink-primary shadow-sm'
                    : 'text-ink-secondary hover:text-ink-primary',
                )}
              >
                最新
              </button>
              <button
                type="button"
                onClick={handleSortHot}
                className={cn(
                  'rounded-full px-2.5 py-1 font-semibold transition-colors',
                  sort === 'hot'
                    ? 'bg-surface text-ink-primary shadow-sm'
                    : 'text-ink-secondary hover:text-ink-primary',
                )}
              >
                最热
              </button>
            </div>
          )}
        </div>

        {/* Mobile / Tablet Search Box */}
        <FeedSearchBox
          {...mobileSearchBoxProps}
          variant="mobile"
          className="mb-2.5 space-y-2 lg:hidden"
        />

        {/* Horizontal Scrollable Entity Tabs */}
        <div
          role="tablist"
          aria-label="搜索结果分类"
          className="flex items-center gap-1 overflow-x-auto pb-0.5 scrollbar-none"
        >
          {TAB_META.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            const count = tab.id !== 'all' ? sectionCounts[tab.id] : undefined;
            const isBoundedMore =
              tab.id !== 'all' ? Boolean(sectionBoundedHasMore[tab.id]) : false;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                data-testid={`search-tab-${tab.id}`}
                onClick={() => onSelectTab(tab.id)}
                className={cn(
                  'relative inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap px-3 py-2.5 text-xs font-semibold transition-colors',
                  isActive
                    ? 'text-accent-text'
                    : 'text-ink-secondary hover:text-ink-primary',
                )}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{tab.label}</span>
                {typeof count === 'number' && count > 0 && (
                  <span
                    className={cn(
                      'rounded-full px-1.5 py-0.2 text-[10px]',
                      isActive
                        ? 'bg-accent/15 text-accent-text'
                        : 'bg-surface-muted text-ink-muted',
                    )}
                  >
                    {formatSearchTabCountBadge(count, isBoundedMore)}
                  </span>
                )}
                {isActive && (
                  <span className="absolute bottom-0 left-3 right-3 h-0.5 rounded-full bg-accent" />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Active Filter Bar for All & Posts tabs */}
      {hasAnyCriteria && (activeTab === 'all' || activeTab === 'posts') && (
        <ActiveFeedFilterBar
          activeQuery={trimmedQuery}
          authorFilter={authorFilter}
          sinceFilter={sinceFilter}
          untilFilter={untilFilter}
          langFilter={langFilter}
          hasFilter={hasFilter}
          excludeFilter={excludeFilter}
          mentionsFilter={mentionsFilter}
          domainFilter={domainFilter}
          loading={loading}
          error={error}
          total={postsTotalForBar}
          isSaved={isCurrentSearchSaved}
          saveDisabled={saveCurrentSearchDisabled}
          onClearSearch={onClearSearch}
          onClearAuthorFilter={onClearAuthorFilter}
          onClearSinceFilter={onClearSinceFilter}
          onClearUntilFilter={onClearUntilFilter}
          onClearLangFilter={onClearLangFilter}
          onRemoveHasFilterItem={onRemoveHasFilterItem}
          onClearExcludeFilter={onClearExcludeFilter}
          onClearMentionsFilter={onClearMentionsFilter}
          onClearDomainFilter={onClearDomainFilter}
          onToggleSaveCurrentSearch={onToggleSaveCurrentSearch}
          onResetAllFilters={onResetAllFilters}
        />
      )}

      {/* Non-Post Tab Structured Filter / Inline Operator Notice */}
      {showPostOnlyFiltersNotice && (
        <div
          data-testid="search-post-only-filters-notice"
          className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-info-border bg-info-bg px-3.5 py-2.5 text-xs text-ink-secondary"
        >
          <span className="inline-flex items-center gap-1.5">
            <Info className="h-3.5 w-3.5 shrink-0 text-accent-text" />
            高级动态筛选及内联运算符（作者、内容类型、提及、域名、排除词、时间或语言）仅作用于「动态」分栏，当前分栏按关键词匹配。
          </span>
          <button
            type="button"
            onClick={handleSelectPostsTab}
            className="inline-flex shrink-0 items-center gap-1 font-semibold text-accent-text hover:underline"
          >
            前往动态分栏
            <ArrowRight className="h-3 w-3" />
          </button>
        </div>
      )}

      {/* Empty Prompt when no search criteria */}
      {!hasAnyCriteria ? (
        <div
          data-testid="search-empty-prompt"
          className="rounded-2xl border border-line-subtle bg-surface px-6 py-14 text-center shadow-card"
        >
          <Search className="mx-auto h-9 w-9 text-ink-muted" />
          <p className="mt-3 text-sm font-semibold text-ink-primary">
            输入关键词探索全站内容
          </p>
          <p className="mt-1 text-xs text-ink-muted">
            一次搜索即可同时发现动态、创作者、话题标签、公开列表与关注包
          </p>
        </div>
      ) : loading ? (
        <div data-testid="search-loading-state" className="space-y-3">
          {[1, 2, 3].map((idx) => (
            <div
              key={idx}
              className="rounded-2xl border border-line-subtle bg-surface p-4 shadow-card"
            >
              <div className="flex items-center gap-3">
                <div className="h-9 w-9 animate-pulse rounded-full bg-surface-muted" />
                <div className="flex-1 space-y-2">
                  <div className="h-3.5 w-36 animate-pulse rounded bg-surface-muted" />
                  <div className="h-3 w-56 animate-pulse rounded bg-surface-muted" />
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : error ? (
        <Banner
          variant="danger"
          data-testid="search-error-state"
          className="flex flex-col items-center justify-center rounded-2xl bg-surface px-6 py-12 text-center shadow-card"
        >
          <p className="text-sm font-medium text-danger-fg">{error}</p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleRetrySearch}
            className="mt-3 rounded-full"
          >
            <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
            重试
          </Button>
        </Banner>
      ) : activeTab === 'all' ? (
        !allHasAnyHit ? (
          <div
            data-testid="search-no-results"
            className="rounded-2xl border border-line-subtle bg-surface px-6 py-14 text-center shadow-card"
          >
            <Search className="mx-auto h-9 w-9 text-ink-muted" />
            <p className="mt-3 text-sm font-semibold text-ink-primary">
              未找到与「{trimmedQuery || '当前筛选'}」匹配的内容
            </p>
            <p className="mt-1 text-xs text-ink-muted">
              试试更换更短的关键词，或清除部分动态筛选条件
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onResetAllFilters}
              className="mt-4 rounded-full"
            >
              清除筛选
            </Button>
          </div>
        ) : (
          <div className="space-y-5" data-testid="search-all-sections">
            {allData && allData.sections.users.items.length > 0 && (
              <section
                aria-label="匹配的用户"
                data-testid="search-section-users"
                className="space-y-2.5"
              >
                <SearchAllSectionHeader
                  icon={Users}
                  title="用户"
                  total={allData.sections.users.total}
                  hasMore={allData.sections.users.hasMore}
                  itemsCount={allData.sections.users.items.length}
                  viewAllTestId="search-section-view-all-users"
                  onViewAll={() => onSelectTab('users')}
                />
                <div className="space-y-2">
                  {allData.sections.users.items.map(renderUserCard)}
                </div>
              </section>
            )}

            {allData && allData.sections.topics.items.length > 0 && (
              <section
                aria-label="匹配的话题"
                data-testid="search-section-topics"
                className="space-y-2.5"
              >
                <SearchAllSectionHeader
                  icon={Hash}
                  title="话题"
                  total={allData.sections.topics.total}
                  hasMore={allData.sections.topics.hasMore}
                  itemsCount={allData.sections.topics.items.length}
                  viewAllTestId="search-section-view-all-topics"
                  onViewAll={() => onSelectTab('topics')}
                />
                <div className="space-y-2">
                  {allData.sections.topics.items.map(renderTopicCard)}
                </div>
              </section>
            )}

            {allData && allData.sections.lists.items.length > 0 && (
              <section
                aria-label="匹配的公开列表"
                data-testid="search-section-lists"
                className="space-y-2.5"
              >
                <SearchAllSectionHeader
                  icon={List}
                  title="公开列表"
                  total={allData.sections.lists.total}
                  hasMore={allData.sections.lists.hasMore}
                  itemsCount={allData.sections.lists.items.length}
                  viewAllTestId="search-section-view-all-lists"
                  onViewAll={() => onSelectTab('lists')}
                />
                <div className="space-y-2">
                  {allData.sections.lists.items.map(renderListCard)}
                </div>
              </section>
            )}

            {allData && allData.sections.starter_packs.items.length > 0 && (
              <section
                aria-label="匹配的关注包"
                data-testid="search-section-starter-packs"
                className="space-y-2.5"
              >
                <SearchAllSectionHeader
                  icon={Package}
                  title="关注包"
                  total={allData.sections.starter_packs.total}
                  hasMore={allData.sections.starter_packs.hasMore}
                  itemsCount={allData.sections.starter_packs.items.length}
                  viewAllTestId="search-section-view-all-starter_packs"
                  onViewAll={() => onSelectTab('starter_packs')}
                />
                <div className="space-y-2">
                  {allData.sections.starter_packs.items.map(
                    renderStarterPackCard,
                  )}
                </div>
              </section>
            )}

            {allData &&
              (allData.sections.posts.items.length > 0 ||
                allPostsSectionError) && (
                <SearchAllPostsSection
                  section={allData.sections.posts}
                  currentUserId={currentUserId}
                  preferredLanguages={resolvedPreferredLanguages}
                  currentUserPinnedCount={resolvedPinnedCount}
                  hiddenPostIds={hiddenPostIds}
                  pendingHidePostIds={pendingHidePostIds}
                  onSelectPostsTab={handleSelectPostsTab}
                  onRetrySearch={handleRetrySearch}
                  onOpenPost={onOpenPost}
                  onOpenUserProfile={onOpenUserProfile}
                  onOpenTopic={onOpenTopic}
                  onSelectTag={handleSelectPostTag}
                  onReplyPost={onReplyPost}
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
                  onRequireAuth={onRequireAuth}
                  onToast={onToast}
                  authorAndSafetyProps={authorAndSafetyProps}
                />
              )}
          </div>
        )
      ) : singleItems.length === 0 ? (
        <div
          data-testid="search-tab-empty"
          className="rounded-2xl border border-line-subtle bg-surface px-6 py-14 text-center shadow-card"
        >
          <Search className="mx-auto h-9 w-9 text-ink-muted" />
          <p className="mt-3 text-sm font-semibold text-ink-primary">
            当前分栏暂无匹配结果
          </p>
          <p className="mt-1 text-xs text-ink-muted">
            可切换至「全部」或其他分栏查看相关创作者、话题与资源
          </p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleSelectAllTab}
            className="mt-4 rounded-full"
          >
            查看全部分栏
          </Button>
        </div>
      ) : (
        <div className="space-y-3" data-testid={`search-list-${activeTab}`}>
          <div className="space-y-2.5">
            {activeTab === 'posts' &&
              (singleItems as PostItem[]).map((post) => (
                <PostCard
                  key={post.id}
                  post={post}
                  currentUserId={currentUserId}
                  preferredLanguages={resolvedPreferredLanguages}
                  currentUserPinnedCount={resolvedPinnedCount}
                  isHidden={hiddenPostIds?.has(post.id) ?? false}
                  hidePending={pendingHidePostIds?.has(post.id) ?? false}
                  onOpen={onOpenPost}
                  onReplyPost={onReplyPost}
                  onToggleLike={handleToggleLike}
                  onToggleBookmark={handleToggleBookmark}
                  onManageBookmarkCollections={
                    currentUserId && post.bookmarkedByMe
                      ? onManageBookmarkCollections
                      : undefined
                  }
                  onToggleRepost={handleToggleRepost}
                  onQuotePost={onQuotePost}
                  onDetachQuote={onDetachQuote}
                  onRestoreQuote={onRestoreQuote}
                  onShareViaDm={onShareViaDm}
                  onPostShared={handlePostShared}
                  onPollUpdated={handlePollUpdated}
                  onOpenAuthor={onOpenUserProfile}
                  onSelectTag={handleSelectPostTag}
                  onRequireAuth={onRequireAuth}
                  onToast={onToast}
                  {...authorAndSafetyProps}
                />
              ))}
            {activeTab === 'users' &&
              (singleItems as UnifiedSearchUserItem[]).map(renderUserCard)}
            {activeTab === 'topics' &&
              (singleItems as UnifiedSearchTopicItem[]).map(renderTopicCard)}
            {activeTab === 'lists' &&
              (singleItems as UserListItem[]).map(renderListCard)}
            {activeTab === 'starter_packs' &&
              (singleItems as UserStarterPackItem[]).map(renderStarterPackCard)}
          </div>

          {singleHasMore && (
            <div className="flex justify-center pt-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={loadingMore}
                data-testid="search-load-more-button"
                onClick={handleLoadMoreClick}
                className="rounded-full px-6"
              >
                {loadingMore ? (
                  <>
                    <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                    正在加载...
                  </>
                ) : (
                  '加载更多'
                )}
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
});
