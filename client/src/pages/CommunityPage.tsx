import { FEED_PAGE_SIZE } from '@shared/feed';
import { hasNonIndexableFeedFilterState } from '@shared/feed-seo-filters';
import {
  getHomePinnedTabTargetKey,
  type HomePinnedTabType,
} from '@shared/home-pinned-tabs';
import type { PostLanguageCode } from '@shared/languages';
import {
  formatPinnedQuotaFullMessage,
  isPinnedQuotaFull,
  MAX_PINNED_POSTS,
} from '@shared/pinned-posts';
import { isProfileLinkUrlItem } from '@shared/profile-links';
import type { ReadingMarker } from '@shared/reading-markers';
import {
  buildSavedSearchNormalizedKey,
  hasSearchCriteria,
  type SearchCriteria,
} from '@shared/saved-searches';
import {
  Bell,
  Bookmark,
  BookmarkCheck,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  Compass,
  Flame,
  Globe,
  Hash,
  Link2,
  List,
  Lock,
  LogIn,
  LogOut,
  MessageSquare,
  Pin,
  Plus,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Terminal,
  User as UserIcon,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import * as React from 'react';
import type { AccountSecurityTab } from '@/components/AccountSecurityDialog';
import type { AuthGateCardProps } from '@/components/AuthGateCard';
import { AvatarBadge } from '@/components/AvatarBadge';
import { CommunitySecondaryViews } from '@/components/CommunitySecondaryViews';
import type { CuratedListMetaUpdate } from '@/components/CuratedListDetailView';
import type { DiscoverCardsProps } from '@/components/DiscoverSidebar';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import type { StructuredFilterValues } from '@/components/FeedFilterTrigger';
import { FeedPostList } from '@/components/FeedPostList';
import {
  FeedSearchBox,
  type FeedSearchBoxProps,
} from '@/components/FeedSearchBox';
import { InlinePostComposerFacade } from '@/components/InlinePostComposerFacade';
import type { MuteTarget } from '@/components/MuteOptionsDialog';
import { SECURITY_NEW_DEVICE_ALERTS_UPDATED_EVENT } from '@/components/NewDeviceSecurityBanner';
import { ReadingMarkerJumpBanner } from '@/components/ReadingMarkerDivider';
import type { ReportTarget } from '@/components/ReportDialog';
import {
  DialogLoadingFallback,
  InlineComposerSkeleton,
  ViewFallback,
} from '@/components/ResilienceFallbacks';
import type { SafetyListsTab } from '@/components/SafetyListsDialog';
import { ThemeSwitcher } from '@/components/ThemeSwitcher';
import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import { PostCardSkeletonList } from '@/components/ui/skeletons';
import { useToast } from '@/components/ui/toast';
import { useFeedNewPostsPoller } from '@/hooks/useFeedNewPostsPoller';
import { useGlobalKeyboardShortcuts } from '@/hooks/useGlobalKeyboardShortcuts';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { useMenuKeyboard } from '@/hooks/useMenuKeyboard';
import { usePaginatedList } from '@/hooks/usePaginatedList';
import {
  applyOptimisticToggleInList,
  applyPostSyncToList,
  type PostSyncPatch,
  type PostSyncPinContext,
  type PostSyncState,
  patchPostInList,
  type ShareSyncState,
  usePostActions,
} from '@/hooks/usePostActions';
import { useTheme } from '@/hooks/useTheme';
import { useThreadMuteToggle } from '@/hooks/useThreadMuteToggle';
import { useTopicFollow } from '@/hooks/useTopicFollow';
import {
  isReduceMotionEnabled,
  syncActiveAccessibilityPreferencesUser,
} from '@/lib/accessibilityPreferences';
import {
  type AccountMenuActionId,
  getAccountMenuItemTestId,
  SHARED_ACCOUNT_MENU_ITEMS,
} from '@/lib/accountMenu';
import {
  dismissSiteAnnouncement,
  getSiteAnnouncements,
  type SiteAnnouncementItem,
} from '@/lib/announcementsApi';
import { ApiError, subscribeUnauthorized } from '@/lib/apiClient';
import type {
  AccountSummary,
  HomePinnedTabItem,
  PollSummary,
  PostItem,
  PublicUserProfile,
  QuotedPostSummary,
  RecommendedUserItem,
  SavedSearchItem,
  TrendingTopicItem,
  UnacknowledgedNewDeviceAlert,
  UserListItem,
  UserProfile,
} from '@/lib/apiTypes';
import {
  acknowledgeNewDeviceAlerts,
  me as fetchCurrentUser,
  listAccounts,
  listNewDeviceAlerts,
  logout,
  switchAccount,
} from '@/lib/authApi';
import { AUTH_PROMPT_CONTEXTS, type AuthPromptContext } from '@/lib/authPrompt';
import { forwardCommunityWheelEvent } from '@/lib/communityWheelForwarding';
import { syncActiveDisplayPreferencesUser } from '@/lib/displayPreferences';
import {
  deleteSavedSearch,
  detachQuote,
  getDiscoverTopics,
  getPostAnchorContext,
  getRecommendedUsers,
  listHomePinnedTabs,
  listPosts,
  listSavedSearches,
  listUserLists,
  type PostAnchorContextResponse,
  pinHomeTab,
  pinMyPost,
  reorderHomePinnedTabs,
  restoreQuote,
  saveSearch,
  unpinHomeTab,
  unpinHomeTabByTarget,
  unpinMyPost,
  unsubscribeUserList,
  updateUserList,
  updateUserListSubscription,
} from '@/lib/feedApi';
import {
  buildFallbackPinnedTabsFromLists,
  buildOptimisticMovedHomeTabs,
  computeHorizontalOverflowState,
  computeHorizontalScrollDelta,
  findActiveHomePinnedTab,
  findActiveSavedSearchId,
  findHomePinnedTabByTarget,
  type HorizontalOverflowState,
  isHomePinnedTabsFallbackState,
  isLocalFallbackHomePinnedTabId,
  removeHomePinnedTabByTarget,
  syncListsWithHomePinnedTabs,
} from '@/lib/homePinnedTabs';
import {
  type ComposerInitialHandoff,
  hasLocalInlineComposerDraft,
} from '@/lib/inlineComposerDraftCheck';
import {
  getReadingMarkers,
  sendReadingMarkersBeacon,
  updateReadingMarkers,
} from '@/lib/markersApi';
import { navigateToPath } from '@/lib/navigation';
import { getUnreadCount } from '@/lib/notificationsApi';
import { getPerfHook } from '@/lib/perfHook';
import { getAdminSessionCacheKey } from '@/lib/postDetailOrchestration';
import {
  shouldEnableTopicFollow,
  shouldInitHomeReadingMarker,
  shouldLoadUserLists,
} from '@/lib/postLoginInitGating';
import type { PostRedraftPayload } from '@/lib/postRedraft';
import {
  hasNewerItemsAboveMarker,
  mergeAnchorContextIntoFeed,
  READING_MARKER_SCROLL_UNLOCK_THRESHOLD_PX,
  ReadingMarkerIntersectionController,
  ReadingMarkerTracker,
  resolveReadingMarkerDivider,
} from '@/lib/readingMarkers';
import { realtimeClient } from '@/lib/realtime';
import {
  createDebouncedTask,
  resolveIncomingNotificationUnreadCount,
  shouldSyncNotificationUnread,
} from '@/lib/realtime-unread-sync';
import { resolveFeedFilterResetHandler } from '@/lib/requestSeqGuard';
import {
  type ActiveNav,
  buildCuratedListHref,
  buildFeedBrowserUrl,
  buildFeedHref,
  buildFeedNextPageHref,
  buildModerationListHref,
  buildPostHref,
  buildSearchBrowserUrl,
  buildStarterPackHref,
  buildStarterPacksIndexHref,
  buildTopicsIndexHref,
  buildUserRssHref,
  type FeedBrowserUrlOptions,
  type FeedSort,
  getBrowserUrlForView,
  handleClientNavigation,
  hasNonIndexableProfileSearch,
  parseRouteLocation,
  resolveCanonicalPath,
  resolveCommunityPageTitle,
  resolvePaginationLinks,
  resolveRobotsDirective,
  type SearchTab,
} from '@/lib/routes';
import { hidePost, unhidePost } from '@/lib/safetyApi';
import {
  applyThreadMuteStateToPosts,
  emitSafetySync,
  filterPostsExcludingRepostsByUser,
  filterPostsExcludingSafetyUser,
  isBulkSafetyImportAction,
  isFollowRepostPreferenceAction,
  isModerationListSafetyAction,
  isMutedWordSafetyAction,
  isPostHideSafetyAction,
  isThreadMuteSafetyAction,
  useSafetySync,
} from '@/lib/safetySync';
import { createSavedSearchesStore } from '@/lib/savedSearchesStore';
import { createSearchDraftStore } from '@/lib/searchDraftStore';
import {
  clearRecentSearches,
  type RecentSearchItem,
  readRecentSearches,
  recordRecentSearch,
  removeRecentSearch,
  subscribeRecentSearches,
} from '@/lib/searchHistoryStorage';
import { hasPostOperator } from '@/lib/searchStateMachine';
import {
  loadAuthGateCard,
  loadProfileView,
  loadSearchResultsView,
} from '@/lib/secondaryViewRegistry';
import {
  buildCommunitySeoRouteKey,
  buildDetailPostMeta,
  buildPostOembedHref,
  clearCommunitySeoHead,
  type DetailPostMeta,
  resolveCommunityOgType,
  resolveCommunitySeoDescription,
  resolveTopicRssDescriptor,
  syncSeoHead,
  USER_SEO_PAGE_SIZE,
} from '@/lib/seo-head';
import {
  addGuestDismissedAnnouncementId,
  filterVisibleAnnouncements,
  getGuestDismissedAnnouncementIds,
  startSiteAnnouncementsSync,
} from '@/lib/siteAnnouncementStorage';
import { setUserHoverCardViewer } from '@/lib/userHoverCardCache';
import { cn } from '@/lib/utils';

const EMPTY_PREFERRED_LANGUAGES: readonly PostLanguageCode[] = Object.freeze(
  [],
);

const FEED_SORT_LINKS: ReadonlyArray<{
  sort: Extract<FeedSort, 'latest' | 'hot'>;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { sort: 'latest', label: '最新', icon: Clock },
  { sort: 'hot', label: '最热', icon: Flame },
];

const DiscoverSidebar = React.lazy(() =>
  import('@/components/DiscoverSidebar').then((m) => ({
    default: m.DiscoverSidebar,
  })),
);
const MobileTopicsBar = React.lazy(() =>
  import('@/components/MobileTopicsBar').then((m) => ({
    default: m.MobileTopicsBar,
  })),
);
const TopicContextBanner = React.lazy(() =>
  import('@/components/TopicContextBanner').then((m) => ({
    default: m.TopicContextBanner,
  })),
);
const FollowingFeedFilterStatusBar = React.lazy(() =>
  import('@/components/FollowingFeedFilterStatusBar').then((m) => ({
    default: m.FollowingFeedFilterStatusBar,
  })),
);
const ActivePrivateListBanner = React.lazy(() =>
  import('@/components/ActivePrivateListBanner').then((m) => ({
    default: m.ActivePrivateListBanner,
  })),
);
const SiteAnnouncementBanner = React.lazy(() =>
  import('@/components/SiteAnnouncementBanner').then((m) => ({
    default: m.SiteAnnouncementBanner,
  })),
);
const NewDeviceSecurityBanner = React.lazy(() =>
  import('@/components/NewDeviceSecurityBanner').then((m) => ({
    default: m.NewDeviceSecurityBanner,
  })),
);
const HomePreferredLanguagesNotice = React.lazy(() =>
  import('@/components/HomePreferredLanguagesNotice').then((m) => ({
    default: m.HomePreferredLanguagesNotice,
  })),
);
const HomeFeedsMenuPanel = React.lazy(() =>
  import('@/components/HomeFeedsMenuPanel').then((m) => ({
    default: m.HomeFeedsMenuPanel,
  })),
);
const ActiveFeedFilterBar = React.lazy(() =>
  import('@/components/ActiveFeedFilterBar').then((m) => ({
    default: m.ActiveFeedFilterBar,
  })),
);
const FeedEmptyState = React.lazy(() =>
  import('@/components/FeedEmptyState').then((m) => ({
    default: m.FeedEmptyState,
  })),
);
const SearchResultsView = React.lazy(loadSearchResultsView);
const CommunityDialogsHost = React.lazy(() =>
  import('@/components/CommunityDialogsHost').then((m) => ({
    default: m.CommunityDialogsHost,
  })),
);
let postComposerModulePromise: Promise<
  typeof import('@/components/PostComposer')
> | null = null;

function loadPostComposerModule() {
  if (!postComposerModulePromise) {
    postComposerModulePromise = import('@/components/PostComposer').catch(
      (err) => {
        postComposerModulePromise = null;
        throw err;
      },
    );
  }
  return postComposerModulePromise;
}

const PostComposer = React.lazy(() =>
  loadPostComposerModule().then((m) => ({
    default: m.PostComposer,
  })),
);
const ProfileView = React.lazy(loadProfileView);
const NotFoundView = React.lazy(() =>
  import('@/components/NotFoundView').then((m) => ({
    default: m.NotFoundView,
  })),
);
const LazyAuthGateCard = React.lazy(loadAuthGateCard);
function AuthGateCard(props: AuthGateCardProps) {
  return (
    <React.Suspense fallback={<ViewFallback />}>
      <LazyAuthGateCard {...props} />
    </React.Suspense>
  );
}

export function CommunityPage() {
  getPerfHook()?.onCommunityPageRender?.();
  const initialRoute = React.useMemo(
    () => parseRouteLocation(window.location.pathname, window.location.search),
    [],
  );
  const { theme, resolvedTheme, setTheme } = useTheme();
  const { showToast } = useToast();
  const showErrorToast = React.useCallback(
    (msg: string) => showToast(msg, 'error'),
    [showToast],
  );

  const [user, setUser] = React.useState<UserProfile | null>(null);
  const [authLoaded, setAuthLoaded] = React.useState(false);
  const [siteAnnouncements, setSiteAnnouncements] = React.useState<
    SiteAnnouncementItem[]
  >([]);
  const [guestDismissedAnnouncementIds, setGuestDismissedAnnouncementIds] =
    React.useState<string[]>(() => getGuestDismissedAnnouncementIds());
  const [dismissingAnnouncementId, setDismissingAnnouncementId] =
    React.useState<string | null>(null);
  const [newDeviceAlerts, setNewDeviceAlerts] = React.useState<
    UnacknowledgedNewDeviceAlert[]
  >([]);
  const [acknowledgingNewDeviceAlerts, setAcknowledgingNewDeviceAlerts] =
    React.useState(false);

  const currentUserId = user?.id ?? null;

  const loadNewDeviceAlerts = React.useCallback(async () => {
    if (!userRef.current?.id) {
      setNewDeviceAlerts([]);
      return;
    }
    try {
      const res = await listNewDeviceAlerts();
      if (!userRef.current?.id) return;
      setNewDeviceAlerts(Array.isArray(res.alerts) ? res.alerts : []);
    } catch {
      // Non-blocking: security banner fetch failure must not disrupt feed
    }
  }, []);

  React.useEffect(() => {
    if (!currentUserId) {
      setNewDeviceAlerts([]);
      return;
    }
    void loadNewDeviceAlerts();
  }, [currentUserId, loadNewDeviceAlerts]);

  React.useEffect(() => {
    const handleUpdated = () => {
      void loadNewDeviceAlerts();
    };
    window.addEventListener(
      SECURITY_NEW_DEVICE_ALERTS_UPDATED_EVENT,
      handleUpdated,
    );
    return () => {
      window.removeEventListener(
        SECURITY_NEW_DEVICE_ALERTS_UPDATED_EVENT,
        handleUpdated,
      );
    };
  }, [loadNewDeviceAlerts]);

  const handleAcknowledgeNewDeviceAlerts = React.useCallback(async () => {
    if (!user || acknowledgingNewDeviceAlerts) return;
    setAcknowledgingNewDeviceAlerts(true);
    try {
      await acknowledgeNewDeviceAlerts();
      setNewDeviceAlerts([]);
      showToast('已确认新设备登录为本人操作', 'success');
    } catch (err) {
      showToast(
        err instanceof ApiError ? err.message : '确认失败，请稍后重试',
        'error',
      );
    } finally {
      setAcknowledgingNewDeviceAlerts(false);
    }
  }, [acknowledgingNewDeviceAlerts, showToast, user]);
  React.useEffect(() => {
    if (!authLoaded) return;
    return startSiteAnnouncementsSync({
      authLoaded,
      currentUserId,
      getGuestDismissedIds: getGuestDismissedAnnouncementIds,
      onGuestDismissedIds: setGuestDismissedAnnouncementIds,
      fetchAnnouncements: getSiteAnnouncements,
      onAnnouncements: setSiteAnnouncements,
    });
  }, [authLoaded, currentUserId]);

  const visibleSiteAnnouncements = React.useMemo(
    () =>
      filterVisibleAnnouncements(siteAnnouncements, {
        isAuthenticated: Boolean(user),
        guestDismissedIds: guestDismissedAnnouncementIds,
      }),
    [guestDismissedAnnouncementIds, siteAnnouncements, user],
  );

  const handleDismissSiteAnnouncement = React.useCallback(
    async (announcementId: string) => {
      if (!announcementId) return;
      if (!user) {
        const nextIds = addGuestDismissedAnnouncementId(announcementId);
        setGuestDismissedAnnouncementIds(nextIds);
        return;
      }

      setDismissingAnnouncementId(announcementId);
      setSiteAnnouncements((prev) =>
        prev.map((item) =>
          item.id === announcementId ? { ...item, dismissed: true } : item,
        ),
      );

      try {
        await dismissSiteAnnouncement(announcementId);
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          const nextIds = addGuestDismissedAnnouncementId(announcementId);
          setGuestDismissedAnnouncementIds(nextIds);
        } else {
          setSiteAnnouncements((prev) =>
            prev.map((item) =>
              item.id === announcementId ? { ...item, dismissed: false } : item,
            ),
          );
          showErrorToast('关闭公告失败，请稍后重试');
        }
      } finally {
        setDismissingAnnouncementId((prev) =>
          prev === announcementId ? null : prev,
        );
      }
    },
    [showErrorToast, user],
  );
  const [myPinnedPostIds, setMyPinnedPostIds] = React.useState<string[]>([]);
  const myPinnedPostIdsRef = React.useRef<string[]>(myPinnedPostIds);
  myPinnedPostIdsRef.current = myPinnedPostIds;

  const syncMyPinnedPostIds = React.useCallback((nextIds: string[]) => {
    setMyPinnedPostIds((prev) => {
      if (
        prev.length === nextIds.length &&
        prev.every((id, idx) => id === nextIds[idx])
      ) {
        return prev;
      }
      return nextIds;
    });
    setUser((prev) => {
      if (!prev) return prev;
      const prevIds = prev.pinnedPostIds ?? [];
      if (
        prevIds.length === nextIds.length &&
        prevIds.every((id, idx) => id === nextIds[idx])
      ) {
        return prev;
      }
      return { ...prev, pinnedPostIds: nextIds };
    });
  }, []);

  React.useEffect(() => {
    if (!user) {
      setMyPinnedPostIds([]);
      return;
    }
    if (Array.isArray(user.pinnedPostIds)) {
      const nextIds = user.pinnedPostIds;
      setMyPinnedPostIds((prev) =>
        prev.length === nextIds.length &&
        prev.every((id, idx) => id === nextIds[idx])
          ? prev
          : nextIds,
      );
    }
  }, [user]);
  const [inlineComposerActivated, setInlineComposerActivated] =
    React.useState(false);
  const [inlineComposerAutoFocus, setInlineComposerAutoFocus] =
    React.useState(false);
  const [inlineComposerHandoff, setInlineComposerHandoff] =
    React.useState<ComposerInitialHandoff | null>(null);
  const [inlineDraftCheckVersion, setInlineDraftCheckVersion] =
    React.useState(0);
  const prevInlineComposerUserIdRef = React.useRef<string | null>(null);
  const [accounts, setAccounts] = React.useState<AccountSummary[]>([]);
  const [accountsLoading, setAccountsLoading] = React.useState(false);
  const [accountsError, setAccountsError] = React.useState<string | null>(null);
  const [authRevision, setAuthRevision] = React.useState(0);
  const [isAdmin, setIsAdmin] = React.useState(false);
  const adminCheckKeyRef = React.useRef<string | null>(null);
  const lastLoadedDiscoverTopicsKeyRef = React.useRef<number | null>(null);
  const lastLoadedDiscoverUsersKeyRef = React.useRef<number | null>(null);
  const discoverUsersRequestIdRef = React.useRef(0);
  const isDesktopShellViewport = useMediaQuery('(min-width: 768px)');
  const isDesktopDiscoverViewport = useMediaQuery('(min-width: 1024px)');
  const [editingPost, setEditingPost] = React.useState<PostItem | null>(null);
  const [deletingPost, setDeletingPost] = React.useState<PostItem | null>(null);
  const [redraftingPost, setRedraftingPost] = React.useState<PostItem | null>(
    null,
  );
  const [composeRedraftPayload, setComposeRedraftPayload] =
    React.useState<PostRedraftPayload | null>(null);
  const [historyPostId, setHistoryPostId] = React.useState<string | null>(null);
  const [siteName, setSiteName] = React.useState('dev社区');

  const [activeNav, setActiveNav] = React.useState<ActiveNav>(
    initialRoute.view,
  );
  const [notFoundPath, setNotFoundPath] = React.useState(
    () => `${window.location.pathname}${window.location.search}`,
  );
  const [viewingUserId, setViewingUserId] = React.useState<string | null>(
    initialRoute.profileUserId,
  );
  const [viewingModerationListId, setViewingModerationListId] = React.useState<
    string | null
  >(initialRoute.moderationListId);
  const [viewingStarterPackId, setViewingStarterPackId] = React.useState<
    string | null
  >(initialRoute.starterPackId);
  const [viewingCuratedListId, setViewingCuratedListId] = React.useState<
    string | null
  >(initialRoute.curatedListId);
  const [messagePeerId, setMessagePeerId] = React.useState<string | null>(null);
  const [hasActiveMessagePeer, setHasActiveMessagePeer] = React.useState(false);
  const [messagesUnread, setMessagesUnread] = React.useState(0);
  const [notificationsUnread, setNotificationsUnread] = React.useState(0);
  const [profileRefreshKey, setProfileRefreshKey] = React.useState(0);
  const [bookmarksRefreshKey, setBookmarksRefreshKey] = React.useState(0);
  const [curatedListRefreshKey, setCuratedListRefreshKey] = React.useState(0);
  const [discoverRefreshKey, setDiscoverRefreshKey] = React.useState(0);

  const searchDraftStore = React.useMemo(
    () => createSearchDraftStore(initialRoute.query),
    [initialRoute.query],
  );
  const savedSearchesStore = React.useMemo(
    () => createSavedSearchesStore(),
    [],
  );
  const [activeQuery, setActiveQuery] = React.useState(initialRoute.query);
  const [searchTab, setSearchTab] = React.useState<SearchTab>(
    initialRoute.searchTab,
  );
  const [authorFilter, setAuthorFilter] = React.useState(initialRoute.author);
  const [sinceFilter, setSinceFilter] = React.useState(initialRoute.since);
  const [untilFilter, setUntilFilter] = React.useState(initialRoute.until);
  const [langFilter, setLangFilter] = React.useState(initialRoute.lang);
  const [hasFilter, setHasFilter] = React.useState(initialRoute.has);
  const [excludeFilter, setExcludeFilter] = React.useState(
    initialRoute.exclude,
  );
  const [mentionsFilter, setMentionsFilter] = React.useState(
    initialRoute.mentions,
  );
  const [domainFilter, setDomainFilter] = React.useState(initialRoute.domain);
  const [activeTag, setActiveTag] = React.useState(initialRoute.activeTag);
  const [activeListId, setActiveListId] = React.useState(initialRoute.listId);
  const [sort, setSort] = React.useState<FeedSort>(initialRoute.sort);
  const [page, setPage] = React.useState(initialRoute.page);
  const [topicsPage, setTopicsPage] = React.useState(
    initialRoute.view === 'topics' ? initialRoute.page : 1,
  );
  const [starterPacksPage, setStarterPacksPage] = React.useState(
    initialRoute.view === 'starter_packs' ? initialRoute.page : 1,
  );
  const [profilePage, setProfilePage] = React.useState(
    initialRoute.view === 'profile' ? initialRoute.page : 1,
  );
  const [profileHasFilterQuery, setProfileHasFilterQuery] = React.useState(
    () =>
      initialRoute.view === 'profile' &&
      hasNonIndexableProfileSearch(window.location.search),
  );

  const [userLists, setUserLists] = React.useState<UserListItem[]>([]);
  const [subscribedLists, setSubscribedLists] = React.useState<UserListItem[]>(
    [],
  );
  const [userListsLoading, setUserListsLoading] = React.useState(false);
  const [listMenuOpen, setListMenuOpen] = React.useState(false);
  const [listsManagerOpen, setListsManagerOpen] = React.useState(false);
  const [listsManagerInitialId, setListsManagerInitialId] = React.useState<
    string | null
  >(null);
  const [addToListTarget, setAddToListTarget] = React.useState<{
    id: string;
    nickname: string;
  } | null>(null);
  const [bookmarkCollectionTarget, setBookmarkCollectionTarget] =
    React.useState<{
      postId: string;
      postPreview: string;
    } | null>(null);
  const listMenuRef = React.useRef<HTMLDivElement | null>(null);
  const listMenuPanelRef = React.useRef<HTMLDivElement | null>(null);
  const listMenuTriggerRef = React.useRef<HTMLButtonElement | null>(null);

  const [discoverTopics, setDiscoverTopics] = React.useState<
    TrendingTopicItem[]
  >([]);
  const [discoverTopicsLoading, setDiscoverTopicsLoading] =
    React.useState(true);
  const [discoverTopicsError, setDiscoverTopicsError] = React.useState<
    string | null
  >(null);
  const [discoverUsers, setDiscoverUsers] = React.useState<
    RecommendedUserItem[]
  >([]);
  const [discoverUsersLoading, setDiscoverUsersLoading] = React.useState(true);
  const [discoverUsersError, setDiscoverUsersError] = React.useState<
    string | null
  >(null);

  const [authOpen, setAuthOpen] = React.useState(false);
  const [authMode, setAuthMode] = React.useState<'login' | 'add'>('login');
  const [authPromptContext, setAuthPromptContext] =
    React.useState<AuthPromptContext | null>(null);
  const [pendingAction, setPendingAction] = React.useState<(() => void) | null>(
    null,
  );
  const [composeOpen, setComposeOpen] = React.useState(false);
  const [profileOpen, setProfileOpen] = React.useState(false);
  const [detailPostId, setDetailPostId] = React.useState<string | null>(
    initialRoute.detailPostId,
  );
  const [detailCommentId, setDetailCommentId] = React.useState<string | null>(
    initialRoute.detailCommentId,
  );
  const [detailInitialEditMode, setDetailInitialEditMode] =
    React.useState(false);
  const [detailInitialFocusReply, setDetailInitialFocusReply] =
    React.useState(false);
  const [detailInitialOpenHistory, setDetailInitialOpenHistory] =
    React.useState(initialRoute.detailOpenHistory);
  const [focusedPostId, setFocusedPostId] = React.useState<string | null>(null);
  const [shortcutsHelpOpen, setShortcutsHelpOpen] = React.useState(false);
  const [globalSearchOpen, setGlobalSearchOpen] = React.useState(false);
  const [globalSearchRestoreFocusTarget, setGlobalSearchRestoreFocusTarget] =
    React.useState<HTMLElement | null>(null);
  const desktopSearchInputRef = React.useRef<HTMLInputElement | null>(null);
  const mobileSearchInputRef = React.useRef<HTMLInputElement | null>(null);
  const [detailPostMeta, setDetailPostMeta] =
    React.useState<DetailPostMeta | null>(null);
  const [viewingProfileMeta, setViewingProfileMeta] = React.useState<{
    userId: string;
    nickname: string | null;
    bio?: string;
    followersCount?: number;
    notFound: boolean;
    isPrivate?: boolean;
    noindex?: boolean;
    restrictedForLoggedOut?: boolean;
    links?: PublicUserProfile['links'];
    postsCount?: number;
  } | null>(null);
  const [viewingStarterPackMeta, setViewingStarterPackMeta] = React.useState<{
    packId: string;
    title?: string;
    description?: string;
    creatorNickname?: string;
    creatorIsPrivate?: boolean;
    creatorNoindex?: boolean;
    membersCount?: number;
    notFound?: boolean;
    restrictedForLoggedOut?: boolean;
  } | null>(null);
  const [viewingCuratedListMeta, setViewingCuratedListMeta] =
    React.useState<CuratedListMetaUpdate | null>(null);
  const [topicsPaginationMeta, setTopicsPaginationMeta] = React.useState<{
    page: number;
    totalPages: number;
    isOutOfRange: boolean;
  } | null>(null);
  const [starterPacksPaginationMeta, setStarterPacksPaginationMeta] =
    React.useState<{
      page: number;
      totalPages: number;
      total?: number;
      isOutOfRange: boolean;
    } | null>(null);
  const [returnRoute, setReturnRoute] = React.useState<{
    view: Exclude<ActiveNav, 'post'>;
    profileUserId: string | null;
  }>({ view: 'feed', profileUserId: null });
  const returnRouteRef = React.useRef<{
    view: Exclude<ActiveNav, 'post'>;
    profileUserId: string | null;
  }>({ view: 'feed', profileUserId: null });
  const feedLoadedKeyRef = React.useRef<string | null>(null);
  const leftMarginRef = React.useRef<HTMLDivElement | null>(null);
  const rightMarginRef = React.useRef<HTMLDivElement | null>(null);
  const leftAsideRef = React.useRef<HTMLElement | null>(null);
  const rightSidebarRef = React.useRef<HTMLDivElement | null>(null);
  const mainRef = React.useRef<HTMLElement | null>(null);
  const scrollSnapshotRef = React.useRef<{
    view: Exclude<ActiveNav, 'post'>;
    profileUserId: string | null;
    mainTop: number;
    windowY: number;
  } | null>(null);
  const pendingScrollRestoreRef = React.useRef<{
    mainTop: number;
    windowY: number;
  } | null>(null);
  const [accountMenuOpen, setAccountMenuOpen] = React.useState(false);
  const [mobileAccountOpen, setMobileAccountOpen] = React.useState(false);
  const [safetyListsOpen, setSafetyListsOpen] = React.useState(false);
  const [safetyListsTab, setSafetyListsTab] =
    React.useState<SafetyListsTab>('blocks');
  const [accountSecurityOpen, setAccountSecurityOpen] = React.useState(false);
  const [accountSecurityTab, setAccountSecurityTab] =
    React.useState<AccountSecurityTab>('sessions');
  const [dataExportOpen, setDataExportOpen] = React.useState(false);
  const [discoverDrawerOpen, setDiscoverDrawerOpen] = React.useState(false);
  const [onboardingOpen, setOnboardingOpen] = React.useState(false);
  const [onboardingInitialStep, setOnboardingInitialStep] = React.useState<
    1 | 2 | 3
  >(1);
  const [onboardingEntrySource, setOnboardingEntrySource] = React.useState<
    'signup' | 'discover'
  >('signup');
  const [switchingAccountId, setSwitchingAccountId] = React.useState<
    string | null
  >(null);
  const [shareDmPost, setShareDmPost] = React.useState<PostItem | null>(null);
  const [replyingPost, setReplyingPost] = React.useState<PostItem | null>(null);
  const [quotingPost, setQuotingPost] = React.useState<PostItem | null>(null);
  const [feedReportTarget, setFeedReportTarget] =
    React.useState<ReportTarget | null>(null);
  const [feedMuteTarget, setFeedMuteTarget] = React.useState<MuteTarget | null>(
    null,
  );
  const [feedBlockTarget, setFeedBlockTarget] = React.useState<{
    userId: string;
    nickname: string;
  } | null>(null);
  const [hiddenPostIds, setHiddenPostIds] = React.useState<Set<string>>(
    () => new Set(),
  );
  const [pendingHidePostIds, setPendingHidePostIds] = React.useState<
    Set<string>
  >(() => new Set());
  const hiddenPostIdsRef = React.useRef<Set<string>>(hiddenPostIds);
  hiddenPostIdsRef.current = hiddenPostIds;
  const [shareSync, setShareSync] = React.useState<ShareSyncState | null>(null);
  const [postSync, setPostSync] = React.useState<PostSyncState | null>(null);
  const [deletedPostSync, setDeletedPostSync] = React.useState<{
    postId: string;
    seq: number;
  } | null>(null);
  const accountMenuRef = React.useRef<HTMLDivElement | null>(null);
  const accountMenuListRef = React.useRef<HTMLDivElement | null>(null);
  const accountMenuTriggerRef = React.useRef<HTMLButtonElement | null>(null);
  const userRef = React.useRef<UserProfile | null>(user);
  userRef.current = user;
  const activeNavRef = React.useRef<ActiveNav>(activeNav);
  activeNavRef.current = activeNav;
  const activeTagRef = React.useRef<string>(activeTag);
  activeTagRef.current = activeTag;

  const hasLocalInlineDraft = React.useMemo(() => {
    void inlineDraftCheckVersion;
    return hasLocalInlineComposerDraft(user?.id);
  }, [user?.id, inlineDraftCheckVersion]);

  const shouldMountInlineComposer =
    inlineComposerActivated || Boolean(activeTag) || hasLocalInlineDraft;

  React.useEffect(() => {
    const nextUserId = user?.id ?? null;
    if (prevInlineComposerUserIdRef.current !== nextUserId) {
      prevInlineComposerUserIdRef.current = nextUserId;
      setInlineComposerActivated(false);
      setInlineComposerAutoFocus(false);
      setInlineComposerHandoff(null);
    }
  }, [user?.id]);

  React.useEffect(() => {
    if (!user?.id || shouldMountInlineComposer) return;
    const handleStorageSync = () => {
      setInlineDraftCheckVersion((v) => v + 1);
    };
    window.addEventListener('storage', handleStorageSync);
    return () => {
      window.removeEventListener('storage', handleStorageSync);
    };
  }, [user?.id, shouldMountInlineComposer]);

  const handlePreloadInlineComposer = React.useCallback(() => {
    void loadPostComposerModule();
  }, []);

  const handleActivateInlineComposer = React.useCallback(
    (handoff?: ComposerInitialHandoff) => {
      void loadPostComposerModule();
      if (handoff) {
        setInlineComposerHandoff(handoff);
      }
      setInlineComposerAutoFocus(true);
      setInlineComposerActivated(true);
    },
    [],
  );

  const handleInlineComposerHandoffConsumed = React.useCallback(() => {
    setInlineComposerHandoff(null);
  }, []);
  const viewingUserIdRef = React.useRef<string | null>(viewingUserId);
  viewingUserIdRef.current = viewingUserId;
  const sortRef = React.useRef<FeedSort>(sort);
  sortRef.current = sort;
  const activeListIdRef = React.useRef<string>(activeListId);
  activeListIdRef.current = activeListId;
  const activeQueryRef = React.useRef<string>(activeQuery);
  activeQueryRef.current = activeQuery;
  const searchTabRef = React.useRef<SearchTab>(searchTab);
  searchTabRef.current = searchTab;
  const authorFilterRef = React.useRef<string>(authorFilter);
  authorFilterRef.current = authorFilter;
  const sinceFilterRef = React.useRef<string>(sinceFilter);
  sinceFilterRef.current = sinceFilter;
  const untilFilterRef = React.useRef<string>(untilFilter);
  untilFilterRef.current = untilFilter;
  const langFilterRef = React.useRef<string>(langFilter);
  langFilterRef.current = langFilter;
  const hasFilterRef = React.useRef<string>(hasFilter);
  hasFilterRef.current = hasFilter;
  const excludeFilterRef = React.useRef<string>(excludeFilter);
  excludeFilterRef.current = excludeFilter;
  const mentionsFilterRef = React.useRef<string>(mentionsFilter);
  mentionsFilterRef.current = mentionsFilter;
  const domainFilterRef = React.useRef<string>(domainFilter);
  domainFilterRef.current = domainFilter;

  const emitPostSync = React.useCallback(
    (postId: string, patch: PostSyncPatch, pinContext?: PostSyncPinContext) => {
      setPostSync((prev) => ({
        postId,
        patch,
        pinContext,
        seq: (prev?.seq ?? 0) + 1,
      }));
    },
    [],
  );

  const syncUrl = React.useCallback((url: string) => {
    const current = `${window.location.pathname}${window.location.search}`;
    if (current !== url) {
      window.history.pushState(null, '', url);
    }
  }, []);

  const normalizeProfileId = React.useCallback((profileId: string | null) => {
    if (profileId === 'me') {
      return userRef.current?.id ?? 'me';
    }
    return profileId;
  }, []);

  const clearScrollSnapshot = React.useCallback(() => {
    scrollSnapshotRef.current = null;
    pendingScrollRestoreRef.current = null;
  }, []);

  const resetScrollPositionAndSnapshot = React.useCallback(() => {
    clearScrollSnapshot();
    if (mainRef.current) {
      mainRef.current.scrollTo({ top: 0 });
    }
    window.scrollTo({ top: 0 });
  }, [clearScrollSnapshot]);

  React.useEffect(() => {
    const onPopState = () => {
      const parsed = parseRouteLocation(
        window.location.pathname,
        window.location.search,
      );
      const prevNav = activeNavRef.current;
      const prevProfileId = viewingUserIdRef.current;

      if (prevNav !== 'post' && parsed.view === 'post' && parsed.detailPostId) {
        const nextReturn = {
          view: prevNav,
          profileUserId: prevProfileId,
        };
        returnRouteRef.current = nextReturn;
        setReturnRoute(nextReturn);
        scrollSnapshotRef.current = {
          view: prevNav,
          profileUserId: prevProfileId,
          mainTop: mainRef.current?.scrollTop ?? 0,
          windowY: window.scrollY ?? 0,
        };
        pendingScrollRestoreRef.current = null;
        if (mainRef.current) {
          mainRef.current.scrollTo({ top: 0 });
        }
        window.scrollTo({ top: 0 });
      } else if (prevNav === 'post' && parsed.view !== 'post') {
        const snapshot = scrollSnapshotRef.current;
        if (
          snapshot &&
          snapshot.view === parsed.view &&
          (parsed.view !== 'profile' ||
            normalizeProfileId(snapshot.profileUserId) ===
              normalizeProfileId(parsed.profileUserId))
        ) {
          pendingScrollRestoreRef.current = {
            mainTop: snapshot.mainTop,
            windowY: snapshot.windowY,
          };
          scrollSnapshotRef.current = null;
        } else {
          pendingScrollRestoreRef.current = null;
        }
      } else {
        clearScrollSnapshot();
      }

      setGlobalSearchOpen(false);
      setActiveNav(parsed.view);
      setViewingUserId(parsed.profileUserId);
      setViewingModerationListId(parsed.moderationListId);
      setViewingStarterPackId(parsed.starterPackId);
      setViewingCuratedListId(parsed.curatedListId);
      setDetailPostId(parsed.detailPostId);
      setDetailCommentId(parsed.detailCommentId);
      setDetailInitialOpenHistory(parsed.detailOpenHistory);
      if (parsed.view === 'feed' && !parsed.detailPostId) {
        searchDraftStore.setDraft(parsed.query);
        setActiveQuery(parsed.query);
        setAuthorFilter(parsed.author);
        setSinceFilter(parsed.since);
        setUntilFilter(parsed.until);
        setLangFilter(parsed.lang);
        setHasFilter(parsed.has);
        setExcludeFilter(parsed.exclude);
        setMentionsFilter(parsed.mentions);
        setDomainFilter(parsed.domain);
        setActiveTag(parsed.activeTag);
        setActiveListId(parsed.listId);
        setSort(parsed.sort);
        setPage(parsed.page);
      } else if (parsed.view === 'search') {
        searchDraftStore.setDraft(parsed.query);
        setActiveQuery(parsed.query);
        setSearchTab(parsed.searchTab);
        setAuthorFilter(parsed.author);
        setSinceFilter(parsed.since);
        setUntilFilter(parsed.until);
        setLangFilter(parsed.lang);
        setHasFilter(parsed.has);
        setExcludeFilter(parsed.exclude);
        setMentionsFilter(parsed.mentions);
        setDomainFilter(parsed.domain);
        setActiveTag('');
        setActiveListId('');
        setSort(parsed.sort);
        setPage(parsed.page);
      } else if (parsed.view === 'topics') {
        setTopicsPage(parsed.page);
      } else if (parsed.view === 'starter_packs') {
        setStarterPacksPage(parsed.page);
      } else if (parsed.view === 'profile') {
        setProfilePage(parsed.page);
        setProfileHasFilterQuery(
          hasNonIndexableProfileSearch(window.location.search),
        );
      } else if (parsed.view === 'not_found') {
        setNotFoundPath(`${window.location.pathname}${window.location.search}`);
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [clearScrollSnapshot, normalizeProfileId, searchDraftStore]);

  React.useEffect(() => {
    if (activeNav === 'post' || detailPostId) return;
    const pending = pendingScrollRestoreRef.current;
    if (!pending) return;
    pendingScrollRestoreRef.current = null;
    const rafId = window.requestAnimationFrame(() => {
      if (mainRef.current) {
        mainRef.current.scrollTop = pending.mainTop;
      }
      window.scrollTo({ top: pending.windowY });
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [activeNav, detailPostId]);

  const loadDiscoverTopics = React.useCallback(async () => {
    setDiscoverTopicsLoading(true);
    setDiscoverTopicsError(null);
    try {
      const res = await getDiscoverTopics(8);
      setDiscoverTopics(res.topics);
    } catch (err) {
      setDiscoverTopicsError(
        err instanceof ApiError ? err.message : '加载热门话题失败',
      );
    } finally {
      setDiscoverTopicsLoading(false);
    }
  }, []);

  const loadDiscoverUsers = React.useCallback(async () => {
    const requestId = ++discoverUsersRequestIdRef.current;
    setDiscoverUsersLoading(true);
    setDiscoverUsersError(null);
    try {
      const res = await getRecommendedUsers(5);
      if (discoverUsersRequestIdRef.current !== requestId) return;
      setDiscoverUsers(res.users);
    } catch (err) {
      if (discoverUsersRequestIdRef.current !== requestId) return;
      setDiscoverUsersError(
        err instanceof ApiError ? err.message : '加载推荐关注失败',
      );
    } finally {
      if (discoverUsersRequestIdRef.current === requestId) {
        setDiscoverUsersLoading(false);
      }
    }
  }, []);

  const isDiscoverVisible =
    activeNav === 'feed' || activeNav === 'search' || discoverDrawerOpen;
  const isDiscoverUsersVisible =
    (isDesktopDiscoverViewport &&
      (activeNav === 'feed' || activeNav === 'search')) ||
    discoverDrawerOpen;

  React.useEffect(() => {
    if (!isDiscoverVisible) return;
    if (lastLoadedDiscoverTopicsKeyRef.current === discoverRefreshKey) return;
    lastLoadedDiscoverTopicsKeyRef.current = discoverRefreshKey;
    void loadDiscoverTopics();
  }, [isDiscoverVisible, loadDiscoverTopics, discoverRefreshKey]);

  React.useEffect(() => {
    if (!isDiscoverUsersVisible) return;
    if (lastLoadedDiscoverUsersKeyRef.current === discoverRefreshKey) return;
    lastLoadedDiscoverUsersKeyRef.current = discoverRefreshKey;
    void loadDiscoverUsers();
  }, [isDiscoverUsersVisible, loadDiscoverUsers, discoverRefreshKey]);

  const adminSessionKey = getAdminSessionCacheKey(user?.id, authRevision);

  React.useEffect(() => {
    if (!adminSessionKey) {
      adminCheckKeyRef.current = null;
      setIsAdmin(false);
      return;
    }
    if (activeNav !== 'post') return;
    if (adminCheckKeyRef.current === adminSessionKey) return;

    let cancelled = false;
    import('@/lib/adminApi')
      .then(({ adminMe }) => adminMe())
      .then((res) => {
        if (cancelled) return;
        adminCheckKeyRef.current = adminSessionKey;
        setIsAdmin(Boolean(res.authenticated));
      })
      .catch(() => {
        if (cancelled) return;
        adminCheckKeyRef.current = adminSessionKey;
        setIsAdmin(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeNav, adminSessionKey]);

  const closeAccountMenu = React.useCallback(() => {
    setAccountMenuOpen(false);
  }, []);

  const closeListMenu = React.useCallback(() => {
    setListMenuOpen(false);
  }, []);

  const { handleMenuKeyDown: handleAccountMenuKeyDown } = useMenuKeyboard({
    open: accountMenuOpen,
    onClose: closeAccountMenu,
    containerRef: accountMenuRef,
    menuRef: accountMenuListRef,
    triggerRef: accountMenuTriggerRef,
  });

  const { handleMenuKeyDown: handleListMenuKeyDown } = useMenuKeyboard({
    open: listMenuOpen,
    onClose: closeListMenu,
    containerRef: listMenuRef,
    menuRef: listMenuPanelRef,
    triggerRef: listMenuTriggerRef,
  });

  const unreadSummarySeqRef = React.useRef(0);
  const userHydrationSeqRef = React.useRef(0);
  const accountsLoadedUserIdRef = React.useRef<string | null>(null);
  const accountsInFlightUserIdRef = React.useRef<string | null>(null);
  const accountsReqSeqRef = React.useRef(0);
  const userListsLoadedUserIdRef = React.useRef<string | null>(null);
  const userListsInFlightUserIdRef = React.useRef<string | null>(null);
  const userListsReqSeqRef = React.useRef(0);
  const homePinnedTabsLoadedUserIdRef = React.useRef<string | null>(null);
  const homePinnedTabsInFlightUserIdRef = React.useRef<string | null>(null);
  const homePinnedTabsReqSeqRef = React.useRef(0);
  const savedSearchesLoadedUserIdRef = React.useRef<string | null>(null);
  const savedSearchesInFlightUserIdRef = React.useRef<string | null>(null);
  const savedSearchesReqSeqRef = React.useRef(0);

  const [homePinnedTabs, setHomePinnedTabs] = React.useState<
    HomePinnedTabItem[]
  >([]);
  const [homePinnedTabsLoaded, setHomePinnedTabsLoaded] = React.useState(false);
  const [homePinnedTabsLoading, setHomePinnedTabsLoading] =
    React.useState(false);
  const [homePinnedTabsError, setHomePinnedTabsError] = React.useState<
    string | null
  >(null);
  const [pinningHomeTabKey, setPinningHomeTabKey] = React.useState<
    string | null
  >(null);
  const [reorderingHomeTabs, setReorderingHomeTabs] = React.useState(false);
  const homePinnedTabsRef = React.useRef<HomePinnedTabItem[]>(homePinnedTabs);
  homePinnedTabsRef.current = homePinnedTabs;
  const activeHomePinnedTabIdRef = React.useRef<string | null>(null);

  const loadHomePinnedTabs = React.useCallback(async () => {
    const targetUserId = userRef.current?.id ?? null;
    if (!targetUserId) {
      homePinnedTabsLoadedUserIdRef.current = null;
      homePinnedTabsInFlightUserIdRef.current = null;
      setHomePinnedTabs([]);
      setHomePinnedTabsLoaded(false);
      setHomePinnedTabsLoading(false);
      setHomePinnedTabsError(null);
      return;
    }
    const hydrationSeq = userHydrationSeqRef.current;
    const reqSeq = ++homePinnedTabsReqSeqRef.current;
    homePinnedTabsInFlightUserIdRef.current = targetUserId;
    setHomePinnedTabsLoading(true);
    setHomePinnedTabsError(null);
    try {
      const res = await listHomePinnedTabs();
      if (
        hydrationSeq !== userHydrationSeqRef.current ||
        reqSeq !== homePinnedTabsReqSeqRef.current ||
        userRef.current?.id !== targetUserId
      ) {
        return;
      }
      const prevActiveId = activeHomePinnedTabIdRef.current;
      homePinnedTabsLoadedUserIdRef.current = targetUserId;
      setHomePinnedTabs(res.tabs);
      setHomePinnedTabsLoaded(true);
      setHomePinnedTabsError(null);
      setUserLists((prev) => syncListsWithHomePinnedTabs(prev, res.tabs));
      setSubscribedLists((prev) =>
        syncListsWithHomePinnedTabs(prev, res.tabs, { isSubscription: true }),
      );
      if (
        prevActiveId &&
        !res.tabs.some((tab) => tab.id === prevActiveId) &&
        activeListIdRef.current
      ) {
        const stillExistsInLists = res.tabs.some(
          (tab) =>
            tab.targetType === 'list' &&
            tab.targetId === activeListIdRef.current,
        );
        if (!stillExistsInLists) {
          setActiveListId('');
          showToast('该置顶信息流已失效，已返回默认动态流', 'info');
        }
      }
    } catch (err) {
      if (
        hydrationSeq !== userHydrationSeqRef.current ||
        reqSeq !== homePinnedTabsReqSeqRef.current ||
        userRef.current?.id !== targetUserId
      ) {
        return;
      }
      setHomePinnedTabsError(
        err instanceof ApiError
          ? err.message
          : '无法同步首页置顶标签，请稍后重试。',
      );
    } finally {
      if (reqSeq === homePinnedTabsReqSeqRef.current) {
        homePinnedTabsInFlightUserIdRef.current = null;
        setHomePinnedTabsLoading(false);
      }
    }
  }, [showToast]);

  React.useEffect(() => {
    const uid = user?.id ?? null;
    if (!uid) return;
    if (activeNav !== 'feed' && !activeListId && !activeTag && !listMenuOpen) {
      return;
    }
    if (
      homePinnedTabsLoadedUserIdRef.current === uid ||
      homePinnedTabsInFlightUserIdRef.current === uid
    ) {
      return;
    }
    void loadHomePinnedTabs();
  }, [
    user?.id,
    activeNav,
    activeListId,
    activeTag,
    listMenuOpen,
    loadHomePinnedTabs,
  ]);

  const loadUserLists = React.useCallback(async () => {
    const targetUserId = userRef.current?.id ?? null;
    if (!targetUserId) {
      userListsLoadedUserIdRef.current = null;
      userListsInFlightUserIdRef.current = null;
      setUserLists([]);
      setSubscribedLists([]);
      setUserListsLoading(false);
      return;
    }
    const hydrationSeq = userHydrationSeqRef.current;
    const reqSeq = ++userListsReqSeqRef.current;
    userListsInFlightUserIdRef.current = targetUserId;
    setUserListsLoading(true);
    try {
      const res = await listUserLists();
      if (
        hydrationSeq !== userHydrationSeqRef.current ||
        reqSeq !== userListsReqSeqRef.current ||
        userRef.current?.id !== targetUserId
      ) {
        return;
      }
      userListsLoadedUserIdRef.current = targetUserId;
      setUserLists(res.lists);
      setSubscribedLists(res.subscribedLists ?? []);
    } catch {
      // Ignore transient list fetch errors
    } finally {
      if (reqSeq === userListsReqSeqRef.current) {
        userListsInFlightUserIdRef.current = null;
        setUserListsLoading(false);
      }
    }
  }, []);

  React.useEffect(() => {
    const uid = user?.id ?? null;
    if (!uid) return;
    const needsUserLists = shouldLoadUserLists({
      activeNav,
      sort,
      activeListId,
      listMenuOpen,
      listsManagerOpen,
    });
    if (!needsUserLists) return;
    if (
      userListsLoadedUserIdRef.current === uid ||
      userListsInFlightUserIdRef.current === uid
    ) {
      return;
    }
    void loadUserLists();
  }, [
    user?.id,
    activeNav,
    sort,
    activeListId,
    listMenuOpen,
    listsManagerOpen,
    loadUserLists,
  ]);

  const activeList = React.useMemo(
    () =>
      userLists.find((item) => item.id === activeListId) ??
      subscribedLists.find((item) => item.id === activeListId) ??
      null,
    [userLists, subscribedLists, activeListId],
  );

  const effectiveHomePinnedTabs = React.useMemo(() => {
    if (homePinnedTabsLoaded || homePinnedTabs.length > 0) {
      return homePinnedTabs;
    }
    return buildFallbackPinnedTabsFromLists(userLists, subscribedLists);
  }, [homePinnedTabsLoaded, homePinnedTabs, userLists, subscribedLists]);

  const isHomePinnedTabsFallback = React.useMemo(
    () =>
      isHomePinnedTabsFallbackState({
        loaded: homePinnedTabsLoaded,
        tabs: effectiveHomePinnedTabs,
      }),
    [homePinnedTabsLoaded, effectiveHomePinnedTabs],
  );

  const activeExclusiveListsCount = React.useMemo(
    () =>
      userLists.filter((item) => item.isExclusive && item.membersCount > 0)
        .length,
    [userLists],
  );

  const [pinningListId, setPinningListId] = React.useState<string | null>(null);
  const pinnedTabRefs = React.useRef<Record<string, HTMLButtonElement | null>>(
    {},
  );
  const feedNavTabsRef = React.useRef<HTMLElement | null>(null);
  const [feedTabsOverflow, setFeedTabsOverflow] =
    React.useState<HorizontalOverflowState>({
      canScrollLeft: false,
      canScrollRight: false,
    });

  const updateFeedTabsOverflow = React.useCallback(() => {
    const navEl = feedNavTabsRef.current;
    if (!navEl) return;
    const next = computeHorizontalOverflowState({
      scrollLeft: navEl.scrollLeft,
      scrollWidth: navEl.scrollWidth,
      clientWidth: navEl.clientWidth,
    });
    setFeedTabsOverflow((prev) =>
      prev.canScrollLeft === next.canScrollLeft &&
      prev.canScrollRight === next.canScrollRight
        ? prev
        : next,
    );
  }, []);

  const handleScrollFeedNavTabs = React.useCallback((direction: -1 | 1) => {
    const navEl = feedNavTabsRef.current;
    if (!navEl) return;
    navEl.scrollBy({
      left: computeHorizontalScrollDelta(navEl.clientWidth, direction),
      behavior: isReduceMotionEnabled() ? 'auto' : 'smooth',
    });
  }, []);

  React.useEffect(() => {
    const navEl = feedNavTabsRef.current;
    if (!navEl) return;
    const handleScroll = () => updateFeedTabsOverflow();
    navEl.addEventListener('scroll', handleScroll, { passive: true });
    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(() => {
        updateFeedTabsOverflow();
      });
      resizeObserver.observe(navEl);
    }
    window.addEventListener('resize', handleScroll);
    const rafId = window.requestAnimationFrame(() => {
      updateFeedTabsOverflow();
    });
    updateFeedTabsOverflow();
    return () => {
      window.cancelAnimationFrame(rafId);
      navEl.removeEventListener('scroll', handleScroll);
      window.removeEventListener('resize', handleScroll);
      resizeObserver?.disconnect();
    };
  }, [updateFeedTabsOverflow]);

  React.useEffect(() => {
    if (activeNav !== 'feed') return;
    if (effectiveHomePinnedTabs.length === 0) {
      updateFeedTabsOverflow();
      return;
    }
    const rafId = window.requestAnimationFrame(() => {
      updateFeedTabsOverflow();
    });
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [activeNav, effectiveHomePinnedTabs, updateFeedTabsOverflow]);

  const handleTogglePinList = React.useCallback(
    async (item: UserListItem) => {
      if (pinningListId) return;
      const isOwned =
        item.isOwner !== false &&
        (!userRef.current || item.ownerId === userRef.current.id);
      const currentlyPinned = isOwned
        ? item.isPinned
        : Boolean(item.subscription?.isPinned ?? item.isPinned);
      setPinningListId(item.id);
      try {
        if (isOwned) {
          const res = await updateUserList(item.id, {
            isPinned: !currentlyPinned,
          });
          setUserLists((prev) =>
            prev
              .map((entry) => (entry.id === item.id ? res.list : entry))
              .sort((a, b) => {
                if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
                if (a.isPinned && b.isPinned && a.pinOrder !== b.pinOrder) {
                  return a.pinOrder - b.pinOrder;
                }
                if (a.updatedAt !== b.updatedAt) {
                  return a.updatedAt > b.updatedAt ? -1 : 1;
                }
                return a.createdAt > b.createdAt ? -1 : 1;
              }),
          );
          showToast(
            res.list.isPinned
              ? `已将「${res.list.name}」固定到首页顶栏`
              : `已取消固定「${res.list.name}」`,
          );
          void loadHomePinnedTabs();
        } else {
          const res = await updateUserListSubscription(item.id, {
            isPinned: !currentlyPinned,
          });
          setSubscribedLists((prev) =>
            prev.map((entry) =>
              entry.id === item.id
                ? {
                    ...entry,
                    isPinned: res.subscription.isPinned,
                    pinOrder: res.subscription.pinOrder,
                    subscription: res.subscription,
                  }
                : entry,
            ),
          );
          showToast(
            res.subscription.isPinned
              ? `已将「${item.name}」固定到首页顶栏`
              : `已取消固定「${item.name}」`,
          );
          void loadHomePinnedTabs();
        }
      } catch (err) {
        showToast(
          err instanceof ApiError ? err.message : '更新列表固定状态失败',
          'error',
        );
      } finally {
        setPinningListId(null);
      }
    },
    [pinningListId, showToast, loadHomePinnedTabs],
  );

  const loadUnreadSummary = React.useCallback(
    async (loggedInUser: UserProfile | null) => {
      const seq = ++unreadSummarySeqRef.current;
      if (!loggedInUser) {
        setMessagesUnread(0);
        setNotificationsUnread(0);
        return;
      }
      try {
        const res = await getUnreadCount();
        if (seq !== unreadSummarySeqRef.current) return;
        setNotificationsUnread(res.notificationsUnread);
        setMessagesUnread(res.messagesUnread);
      } catch {
        // Ignore transient initialization failures
      }
    },
    [],
  );

  const hydrateAuthenticatedUserData = React.useCallback(
    async (loggedInUser: UserProfile | null, existingSeq?: number) => {
      const seq = existingSeq ?? ++userHydrationSeqRef.current;
      const unreadSeq = ++unreadSummarySeqRef.current;
      if (!loggedInUser) {
        accountsReqSeqRef.current += 1;
        accountsLoadedUserIdRef.current = null;
        accountsInFlightUserIdRef.current = null;
        userListsLoadedUserIdRef.current = null;
        userListsInFlightUserIdRef.current = null;
        homePinnedTabsLoadedUserIdRef.current = null;
        homePinnedTabsInFlightUserIdRef.current = null;
        savedSearchesLoadedUserIdRef.current = null;
        savedSearchesInFlightUserIdRef.current = null;
        setAccounts([]);
        setAccountsLoading(false);
        setAccountsError(null);
        setMessagesUnread(0);
        setNotificationsUnread(0);
        setUserLists([]);
        setSubscribedLists([]);
        setUserListsLoading(false);
        setHomePinnedTabs([]);
        setHomePinnedTabsLoaded(false);
        setHomePinnedTabsLoading(false);
        setHomePinnedTabsError(null);
        savedSearchesStore.reset();
        return;
      }
      try {
        const unreadRes = await getUnreadCount();
        if (
          seq !== userHydrationSeqRef.current ||
          unreadSeq !== unreadSummarySeqRef.current
        ) {
          return;
        }
        setNotificationsUnread(unreadRes.notificationsUnread);
        setMessagesUnread(unreadRes.messagesUnread);
      } catch {
        // Ignore transient unread summary failures
      }
    },
    [savedSearchesStore],
  );

  const refreshAccounts = React.useCallback(async () => {
    const targetUserId = userRef.current?.id ?? null;
    if (!targetUserId) {
      accountsReqSeqRef.current += 1;
      accountsLoadedUserIdRef.current = null;
      accountsInFlightUserIdRef.current = null;
      setAccounts([]);
      setAccountsLoading(false);
      setAccountsError(null);
      return;
    }
    const hydrationSeq = userHydrationSeqRef.current;
    const reqSeq = ++accountsReqSeqRef.current;
    accountsInFlightUserIdRef.current = targetUserId;
    setAccountsLoading(true);
    setAccountsError(null);
    try {
      const res = await listAccounts();
      if (
        hydrationSeq !== userHydrationSeqRef.current ||
        reqSeq !== accountsReqSeqRef.current ||
        userRef.current?.id !== targetUserId
      ) {
        return;
      }
      accountsLoadedUserIdRef.current = targetUserId;
      setAccounts(res.accounts);
      setAccountsError(null);
    } catch (err) {
      if (
        hydrationSeq !== userHydrationSeqRef.current ||
        reqSeq !== accountsReqSeqRef.current ||
        userRef.current?.id !== targetUserId
      ) {
        return;
      }
      accountsLoadedUserIdRef.current = null;
      setAccountsError(
        err instanceof ApiError && err.message
          ? err.message
          : '加载已登录账号失败，请重试',
      );
    } finally {
      if (reqSeq === accountsReqSeqRef.current) {
        accountsInFlightUserIdRef.current = null;
        setAccountsLoading(false);
      }
    }
  }, []);

  React.useEffect(() => {
    const uid = user?.id ?? null;
    if (!uid) return;
    if (
      accountsLoadedUserIdRef.current === uid ||
      accountsInFlightUserIdRef.current === uid
    ) {
      return;
    }
    void refreshAccounts();
  }, [user?.id, refreshAccounts]);

  React.useEffect(() => {
    const uid = user?.id ?? null;
    if (!uid) return;
    if (!accountMenuOpen && !mobileAccountOpen) return;
    if (
      accountsLoadedUserIdRef.current === uid ||
      accountsInFlightUserIdRef.current === uid
    ) {
      return;
    }
    void refreshAccounts();
  }, [accountMenuOpen, mobileAccountOpen, user?.id, refreshAccounts]);

  const loadUser = React.useCallback(async () => {
    const seq = ++userHydrationSeqRef.current;
    unreadSummarySeqRef.current += 1;
    try {
      const me = await fetchCurrentUser();
      if (seq !== userHydrationSeqRef.current) return;
      const loadedUser = me.authenticated ? me.user : null;
      const previousUserId = userRef.current?.id ?? null;
      userRef.current = loadedUser;
      setUserHoverCardViewer(loadedUser?.id ?? null);
      syncActiveDisplayPreferencesUser(loadedUser);
      syncActiveAccessibilityPreferencesUser(loadedUser);
      accountsReqSeqRef.current += 1;
      accountsLoadedUserIdRef.current = null;
      accountsInFlightUserIdRef.current = null;
      setAccountsLoading(false);
      setAccountsError(null);
      if (!loadedUser || loadedUser.id !== previousUserId) {
        setAccounts([]);
      }
      if (!loadedUser || loadedUser.id !== previousUserId) {
        userListsLoadedUserIdRef.current = null;
        userListsInFlightUserIdRef.current = null;
        homePinnedTabsLoadedUserIdRef.current = null;
        homePinnedTabsInFlightUserIdRef.current = null;
        savedSearchesLoadedUserIdRef.current = null;
        savedSearchesInFlightUserIdRef.current = null;
        if (loadedUser) {
          setUserLists([]);
          setSubscribedLists([]);
          setHomePinnedTabs([]);
          setHomePinnedTabsLoaded(false);
          setHomePinnedTabsLoading(false);
          setHomePinnedTabsError(null);
          savedSearchesStore.reset();
        }
      }
      setUser(loadedUser);
      setAuthLoaded(true);
      void hydrateAuthenticatedUserData(loadedUser, seq);
    } catch {
      if (seq !== userHydrationSeqRef.current) return;
      userRef.current = null;
      accountsReqSeqRef.current += 1;
      accountsLoadedUserIdRef.current = null;
      accountsInFlightUserIdRef.current = null;
      userListsLoadedUserIdRef.current = null;
      userListsInFlightUserIdRef.current = null;
      homePinnedTabsLoadedUserIdRef.current = null;
      homePinnedTabsInFlightUserIdRef.current = null;
      savedSearchesLoadedUserIdRef.current = null;
      savedSearchesInFlightUserIdRef.current = null;
      setUserHoverCardViewer(null);
      syncActiveDisplayPreferencesUser(null);
      syncActiveAccessibilityPreferencesUser(null);
      setUser(null);
      setAccounts([]);
      setAccountsLoading(false);
      setAccountsError(null);
      setMessagesUnread(0);
      setNotificationsUnread(0);
      setUserLists([]);
      setSubscribedLists([]);
      setUserListsLoading(false);
      setHomePinnedTabs([]);
      setHomePinnedTabsLoaded(false);
      setHomePinnedTabsLoading(false);
      setHomePinnedTabsError(null);
      savedSearchesStore.reset();
      setAuthLoaded(true);
    }
  }, [hydrateAuthenticatedUserData, savedSearchesStore]);

  const {
    items: posts,
    total,
    baseOffset,
    hasMore,
    hasLoaded,
    loading,
    loadingMore,
    error,
    errorStatus,
    loadMoreError,
    loadInitial: loadInitialPosts,
    refreshSilent: refreshPostsSilent,
    loadMore: loadMorePosts,
    reset: resetPosts,
    setItems: setPosts,
    setHasMore: setPostsHasMore,
    prependItem: prependPost,
    removeItem: removePost,
  } = usePaginatedList<PostItem>({
    pageSize: FEED_PAGE_SIZE,
    initialLoading: initialRoute.view === 'feed',
    getId: (post) => post.id,
    defaultErrorMessage: '加载社区内容失败，请稍后重试',
    fetchPage: async (offset, limit) => {
      const res = await listPosts({
        q: activeQuery || undefined,
        tag: activeTag || undefined,
        author: authorFilter || undefined,
        since: sinceFilter || undefined,
        until: untilFilter || undefined,
        lang: langFilter || undefined,
        has: hasFilter || undefined,
        exclude: excludeFilter || undefined,
        mentions: mentionsFilter || undefined,
        domain: domainFilter || undefined,
        listId: activeListId || undefined,
        sort: activeListId ? 'latest' : sort,
        limit,
        offset,
      });
      if (res.siteName) {
        setSiteName(res.siteName);
      }
      return {
        items: res.posts,
        total: res.total,
        hasMore: res.hasMore,
      };
    },
  });

  const authRequiredFeedKey =
    sort === 'following' || activeListId
      ? authLoaded
        ? (user?.id ?? 'guest')
        : 'loading'
      : '';

  const currentFeedKey = `${sort}|${activeListId}|${activeQuery}|${authorFilter}|${sinceFilter}|${untilFilter}|${langFilter}|${hasFilter}|${excludeFilter}|${mentionsFilter}|${domainFilter}|${activeTag}|${page}|${authRevision}|${authRequiredFeedKey}`;

  const loadPosts = React.useCallback(async () => {
    if (sort === 'following' || activeListId) {
      if (authRequiredFeedKey === 'loading') return;
      if (authRequiredFeedKey === 'guest') {
        feedLoadedKeyRef.current = currentFeedKey;
        resetPosts();
        return;
      }
    }
    feedLoadedKeyRef.current = currentFeedKey;
    const initialOffset = (page - 1) * FEED_PAGE_SIZE;
    await loadInitialPosts(undefined, initialOffset);
  }, [
    sort,
    activeListId,
    authRequiredFeedKey,
    page,
    currentFeedKey,
    resetPosts,
    loadInitialPosts,
  ]);

  const scrollFeedToTopSmooth = React.useCallback(() => {
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const behavior: ScrollBehavior = prefersReducedMotion ? 'auto' : 'smooth';
    if (mainRef.current && mainRef.current.scrollTop > 0) {
      mainRef.current.scrollTo({ top: 0, behavior });
    }
    if (typeof window !== 'undefined' && window.scrollY > 0) {
      window.scrollTo({ top: 0, behavior });
    }
  }, []);

  const handleSilentRefreshFeed = React.useCallback(async () => {
    return refreshPostsSilent(undefined, { preserveTail: true });
  }, [refreshPostsSilent]);

  const handleNewPostsRefreshError = React.useCallback(() => {
    showErrorToast('加载新动态失败，请检查网络后重试');
  }, [showErrorToast]);

  const {
    pendingNewCount,
    pendingHasMore,
    loadingNewPosts,
    applyNewPosts: handleApplyNewPosts,
    dismissNewPosts: handleDismissNewPosts,
    syncBaseline: syncNewPostsBaseline,
  } = useFeedNewPostsPoller({
    currentFeedKey,
    activeNav,
    loading,
    hasLoaded,
    sort,
    activeListId,
    activeTag,
    langFilter,
    page,
    activeQuery,
    authorFilter,
    untilFilter,
    hasFilter,
    excludeFilter,
    mentionsFilter,
    domainFilter,
    authLoaded,
    isAuthenticated: Boolean(user),
    posts,
    onRefreshFeed: handleSilentRefreshFeed,
    onRefreshError: handleNewPostsRefreshError,
    onScrollToTop: scrollFeedToTopSmooth,
  });

  const [homeMarkerSnapshot, setHomeMarkerSnapshot] =
    React.useState<ReadingMarker | null>(null);
  const [homeMarkerLoaded, setHomeMarkerLoaded] = React.useState(false);
  const [homeMarkerArmed, setHomeMarkerArmed] = React.useState(false);
  const [homeMarkerBannerDismissed, setHomeMarkerBannerDismissed] =
    React.useState(false);
  const [homeAnchorContext, setHomeAnchorContext] =
    React.useState<PostAnchorContextResponse | null>(null);
  const [homeAnchorLoading, setHomeAnchorLoading] = React.useState(false);
  const [homeAnchorLoadingNewer, setHomeAnchorLoadingNewer] =
    React.useState(false);
  const [homeAnchorLoadingOlder, setHomeAnchorLoadingOlder] =
    React.useState(false);
  const [homeAnchorLoadMoreError, setHomeAnchorLoadMoreError] = React.useState<
    string | null
  >(null);
  const homeMarkerTrackerRef = React.useRef<ReadingMarkerTracker | null>(null);
  const homeMarkerInitializedUserIdRef = React.useRef<string | null>(null);
  const homeMarkerInitSeqRef = React.useRef(0);
  const homeMarkerTeardownRef = React.useRef<(() => void) | null>(null);
  const homeAnchorProgrammaticJumpRef = React.useRef(false);
  const homeAnchorJumpTimerRef = React.useRef<ReturnType<
    typeof setTimeout
  > | null>(null);
  const pendingAnchorViewportRef = React.useRef<{
    postId: string;
    top: number;
  } | null>(null);
  const homeAnchorContextRef = React.useRef(homeAnchorContext);
  homeAnchorContextRef.current = homeAnchorContext;
  const postsForAnchorRef = React.useRef(posts);
  postsForAnchorRef.current = posts;
  const hasMoreForAnchorRef = React.useRef(hasMore);
  hasMoreForAnchorRef.current = hasMore;

  const isHomeReadingMarkerActive =
    Boolean(user) &&
    activeNav === 'feed' &&
    !activeListId &&
    !activeTag &&
    !activeQuery &&
    !authorFilter &&
    !sinceFilter &&
    !untilFilter &&
    !langFilter &&
    !hasFilter &&
    !excludeFilter &&
    !mentionsFilter &&
    !domainFilter &&
    sort === 'latest' &&
    page === 1;

  const armHomeMarkerTracker = React.useCallback(
    (options?: { observeTopPost?: boolean }) => {
      const tracker = homeMarkerTrackerRef.current;
      if (tracker) {
        tracker.arm();
        if (options?.observeTopPost) {
          const topPost = postsForAnchorRef.current[0];
          if (topPost) {
            tracker.observe({
              lastReadId: topPost.id,
              lastReadAt: topPost.createdAt,
            });
          }
        }
      }
      setHomeMarkerArmed(true);
    },
    [],
  );

  // Reset anchor context when switching feed view/sort/filters/account
  React.useEffect(() => {
    void currentFeedKey;
    setHomeAnchorContext(null);
    setHomeAnchorLoadMoreError(null);
  }, [currentFeedKey]);

  // Preserve viewport scroll anchor when prepending newer anchor posts or merging back into regular feed
  const observedHomePosts = homeAnchorContext ? homeAnchorContext.posts : posts;
  React.useLayoutEffect(() => {
    const anchor = pendingAnchorViewportRef.current;
    if (!anchor || observedHomePosts.length === 0) return;
    pendingAnchorViewportRef.current = null;
    const container = mainRef.current ?? document;
    const targetEl = container.querySelector(
      `[data-post-id="${CSS.escape(anchor.postId)}"]`,
    );
    if (targetEl instanceof HTMLElement) {
      const nextTop = targetEl.getBoundingClientRect().top;
      const delta = nextTop - anchor.top;
      if (Math.abs(delta) > 1) {
        window.scrollBy({ top: delta, behavior: 'auto' });
      }
    }
  }, [observedHomePosts]);

  const teardownHomeMarkerTracker = React.useCallback(
    (options?: { flushWithBeacon?: boolean }) => {
      homeMarkerInitSeqRef.current += 1;
      homeMarkerInitializedUserIdRef.current = null;
      if (homeAnchorJumpTimerRef.current !== null) {
        clearTimeout(homeAnchorJumpTimerRef.current);
        homeAnchorJumpTimerRef.current = null;
      }
      const teardown = homeMarkerTeardownRef.current;
      homeMarkerTeardownRef.current = null;
      if (teardown) {
        teardown();
      } else {
        homeMarkerTrackerRef.current?.dispose(
          options?.flushWithBeacon ? { flushWithBeacon: true } : undefined,
        );
        homeMarkerTrackerRef.current = null;
      }
    },
    [],
  );

  // Reset and dispose home reading marker tracker on logout, account switch, or unmount
  React.useEffect(() => {
    const userId = user?.id ?? null;
    setHomeMarkerSnapshot(null);
    setHomeMarkerLoaded(false);
    setHomeMarkerArmed(false);
    setHomeMarkerBannerDismissed(false);
    setHomeAnchorContext(null);
    setHomeAnchorLoadMoreError(null);

    if (!userId) {
      teardownHomeMarkerTracker({ flushWithBeacon: false });
      return;
    }

    return () => {
      teardownHomeMarkerTracker({ flushWithBeacon: true });
    };
  }, [user?.id, teardownHomeMarkerTracker]);

  // Initialize tracker and fetch server home marker only when authenticated and entering home feed
  React.useEffect(() => {
    const userId = user?.id ?? null;
    if (!shouldInitHomeReadingMarker({ userId, activeNav })) {
      return;
    }
    if (homeMarkerInitializedUserIdRef.current === userId) {
      return;
    }

    const seq = ++homeMarkerInitSeqRef.current;
    homeMarkerInitializedUserIdRef.current = userId;

    const tracker = new ReadingMarkerTracker({
      timeline: 'home',
      initiallyArmed: false,
      sendUpdate: updateReadingMarkers,
      sendBeacon: sendReadingMarkersBeacon,
    });
    homeMarkerTrackerRef.current = tracker;

    void getReadingMarkers(['home'])
      .then((markers) => {
        if (
          homeMarkerInitSeqRef.current !== seq ||
          userRef.current?.id !== userId
        ) {
          return;
        }
        const serverHome = markers.home ?? null;
        if (serverHome) {
          tracker.seedFromServer(serverHome);
          setHomeMarkerSnapshot(serverHome);
        }
      })
      .catch(() => {
        // Silent graceful degradation to normal top load
      })
      .finally(() => {
        if (
          homeMarkerInitSeqRef.current === seq &&
          userRef.current?.id === userId
        ) {
          setHomeMarkerLoaded(true);
        }
      });

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        void tracker.flush({ useBeacon: true });
      }
    };
    const handlePageHide = () => {
      void tracker.flush({ useBeacon: true });
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('pagehide', handlePageHide);

    homeMarkerTeardownRef.current = () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('pagehide', handlePageHide);
      tracker.dispose({ flushWithBeacon: true });
      if (homeMarkerTrackerRef.current === tracker) {
        homeMarkerTrackerRef.current = null;
      }
    };
  }, [user?.id, activeNav]);

  // Interaction gating: auto-arm only when there are no newer items above the server marker;
  // otherwise stay locked until the user scrolls past threshold or explicitly interacts with the banner.
  React.useEffect(() => {
    if (
      !isHomeReadingMarkerActive ||
      !homeMarkerLoaded ||
      homeMarkerArmed ||
      loading ||
      posts.length === 0 ||
      homeAnchorContext !== null
    ) {
      return;
    }

    const hasUnreadAbove = hasNewerItemsAboveMarker(
      homeMarkerSnapshot,
      posts[0],
      {
        getId: (p) => p.id,
        getCreatedAt: (p) => p.createdAt,
      },
    );
    if (!hasUnreadAbove) {
      armHomeMarkerTracker();
      return;
    }

    const handleScrollUnlock = () => {
      if (homeAnchorProgrammaticJumpRef.current) return;
      if (window.scrollY >= READING_MARKER_SCROLL_UNLOCK_THRESHOLD_PX) {
        armHomeMarkerTracker();
      }
    };

    window.addEventListener('scroll', handleScrollUnlock, { passive: true });
    return () => {
      window.removeEventListener('scroll', handleScrollUnlock);
    };
  }, [
    isHomeReadingMarkerActive,
    homeMarkerLoaded,
    homeMarkerArmed,
    loading,
    posts,
    homeMarkerSnapshot,
    homeAnchorContext,
    armHomeMarkerTracker,
  ]);

  const homePostByIdRef = React.useRef<Map<string, PostItem>>(new Map());
  const observedHomePostsRef = React.useRef<PostItem[]>(observedHomePosts);
  observedHomePostsRef.current = observedHomePosts;
  const homeReadingObserverRef =
    React.useRef<ReadingMarkerIntersectionController<PostItem> | null>(null);
  const isHomeAnchorContext = homeAnchorContext !== null;

  // Observe visible posts on home timeline (both regular feed and anchor context once armed)
  // Lifecycle only resets on activation, arming, loading, or anchor-context transitions.
  React.useEffect(() => {
    void isHomeAnchorContext;
    if (
      !isHomeReadingMarkerActive ||
      !homeMarkerArmed ||
      loading ||
      typeof IntersectionObserver === 'undefined'
    ) {
      return;
    }

    const latestPosts = observedHomePostsRef.current;
    const nextPostById = new Map<string, PostItem>();
    for (const post of latestPosts) {
      nextPostById.set(post.id, post);
    }
    homePostByIdRef.current = nextPostById;

    const controller = new ReadingMarkerIntersectionController<PostItem>({
      itemIdAttribute: 'data-post-id',
      getTracker: () => homeMarkerTrackerRef.current,
      getItemById: (id) => homePostByIdRef.current.get(id),
    });
    homeReadingObserverRef.current = controller;
    controller.connect(mainRef.current, latestPosts);

    return () => {
      controller.disconnect();
      if (homeReadingObserverRef.current === controller) {
        homeReadingObserverRef.current = null;
      }
    };
  }, [
    isHomeReadingMarkerActive,
    homeMarkerArmed,
    loading,
    isHomeAnchorContext,
  ]);

  // Incrementally sync observed DOM nodes without rebuilding the observer on single-post updates
  React.useEffect(() => {
    const nextPostById = new Map<string, PostItem>();
    for (const post of observedHomePosts) {
      nextPostById.set(post.id, post);
    }
    homePostByIdRef.current = nextPostById;
    homeReadingObserverRef.current?.sync(mainRef.current, observedHomePosts);
  }, [observedHomePosts]);

  const homeMarkerResolution = React.useMemo(() => {
    if (!isHomeReadingMarkerActive || homeAnchorContext) {
      return null;
    }
    return resolveReadingMarkerDivider(posts, homeMarkerSnapshot, {
      getId: (p) => p.id,
      getCreatedAt: (p) => p.createdAt,
      hasMore,
    });
  }, [
    isHomeReadingMarkerActive,
    homeAnchorContext,
    posts,
    homeMarkerSnapshot,
    hasMore,
  ]);

  const scrollToHomeReadingAnchor = React.useCallback(
    (targetPostId: string): boolean => {
      const prefersReducedMotion =
        typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const behavior: ScrollBehavior = prefersReducedMotion ? 'auto' : 'smooth';
      const dividerEl = document.querySelector(
        '[data-testid="home-reading-marker-divider"]',
      );
      if (dividerEl instanceof HTMLElement) {
        dividerEl.scrollIntoView({ behavior, block: 'center' });
        return prefersReducedMotion;
      }
      const postEl = document.querySelector(
        `[data-post-id="${CSS.escape(targetPostId)}"]`,
      );
      if (postEl instanceof HTMLElement) {
        postEl.scrollIntoView({ behavior, block: 'center' });
      }
      return prefersReducedMotion;
    },
    [],
  );

  const scheduleArmAfterJump = React.useCallback(
    (prefersReducedMotion: boolean) => {
      if (homeAnchorJumpTimerRef.current !== null) {
        clearTimeout(homeAnchorJumpTimerRef.current);
      }
      homeAnchorJumpTimerRef.current = setTimeout(
        () => {
          homeAnchorJumpTimerRef.current = null;
          homeAnchorProgrammaticJumpRef.current = false;
          armHomeMarkerTracker();
        },
        prefersReducedMotion ? 50 : 450,
      );
    },
    [armHomeMarkerTracker],
  );

  const captureHomeAnchorViewport = React.useCallback(() => {
    const container = mainRef.current ?? document;
    const nodes = container.querySelectorAll('[data-post-id]');
    for (const node of nodes) {
      if (!(node instanceof HTMLElement)) continue;
      const rect = node.getBoundingClientRect();
      if (rect.bottom > 0) {
        const postId = node.getAttribute('data-post-id');
        if (postId) {
          pendingAnchorViewportRef.current = { postId, top: rect.top };
          return;
        }
      }
    }
    const firstNode = nodes[0];
    if (firstNode instanceof HTMLElement) {
      const postId = firstNode.getAttribute('data-post-id');
      if (postId) {
        pendingAnchorViewportRef.current = {
          postId,
          top: firstNode.getBoundingClientRect().top,
        };
      }
    }
  }, []);

  const handleJumpToHomeMarker = React.useCallback(async () => {
    if (!homeMarkerSnapshot) return;

    if (homeMarkerResolution && !homeMarkerResolution.offPage) {
      homeAnchorProgrammaticJumpRef.current = true;
      const reduced = scrollToHomeReadingAnchor(
        homeMarkerResolution.targetItemId,
      );
      scheduleArmAfterJump(reduced);
      return;
    }

    setHomeAnchorLoading(true);
    setHomeAnchorLoadMoreError(null);
    try {
      const ctx = await getPostAnchorContext({
        anchorId: homeMarkerSnapshot.last_read_id,
        anchorAt: homeMarkerSnapshot.last_read_at,
        sort: 'latest',
      });
      if (ctx.posts.length > 0 && ctx.resolvedAnchorId) {
        homeAnchorProgrammaticJumpRef.current = true;
        setHomeAnchorContext(ctx);
        requestAnimationFrame(() => {
          const reduced = scrollToHomeReadingAnchor(
            ctx.resolvedAnchorId as string,
          );
          scheduleArmAfterJump(reduced);
        });
        if (!ctx.anchorFound && ctx.fallbackByTimestamp) {
          showToast('上次阅读的动态已删除，已定位至最接近时间点');
        }
      } else {
        setHomeMarkerBannerDismissed(true);
        armHomeMarkerTracker({ observeTopPost: true });
        scrollFeedToTopSmooth();
        showToast('上次阅读的动态已不可见，已为你展示最新动态');
      }
    } catch {
      showErrorToast('定位上次阅读位置失败，请稍后重试');
    } finally {
      setHomeAnchorLoading(false);
    }
  }, [
    homeMarkerSnapshot,
    homeMarkerResolution,
    scrollToHomeReadingAnchor,
    scheduleArmAfterJump,
    armHomeMarkerTracker,
    showToast,
    showErrorToast,
    scrollFeedToTopSmooth,
  ]);

  const handleLoadNewerAnchorPosts = React.useCallback(async () => {
    const current = homeAnchorContextRef.current;
    if (
      !current?.hasNewer ||
      current.posts.length === 0 ||
      homeAnchorLoadingNewer
    ) {
      return;
    }
    const topPost = current.posts[0];
    setHomeAnchorLoadingNewer(true);
    try {
      const res = await getPostAnchorContext({
        sort: 'latest',
        direction: 'newer',
        cursorId: topPost.id,
        cursorAt: topPost.createdAt,
        limit: FEED_PAGE_SIZE,
      });
      const latestCtx = homeAnchorContextRef.current;
      if (!latestCtx) return;

      const existingIds = new Set(latestCtx.posts.map((p) => p.id));
      const uniqueNewer = res.posts.filter((p) => !existingIds.has(p.id));
      const nextAnchorPosts = [...uniqueNewer, ...latestCtx.posts];

      captureHomeAnchorViewport();
      if (!res.hasNewer) {
        const merged = mergeAnchorContextIntoFeed(
          nextAnchorPosts,
          postsForAnchorRef.current,
          {
            getId: (p) => p.id,
            getCreatedAt: (p) => p.createdAt,
          },
        );
        setPosts(merged);
        setPostsHasMore(latestCtx.hasOlder || hasMoreForAnchorRef.current);
        setHomeAnchorContext(null);
        setHomeAnchorLoadMoreError(null);
      } else {
        const nextRemaining = res.remainingNewerCount ?? res.newerCount;
        setHomeAnchorContext({
          ...latestCtx,
          posts: nextAnchorPosts,
          hasNewer: res.hasNewer,
          remainingNewerCount: nextRemaining,
        });
      }
    } catch {
      showErrorToast('加载上方更新失败，请稍后重试');
    } finally {
      setHomeAnchorLoadingNewer(false);
    }
  }, [
    homeAnchorLoadingNewer,
    captureHomeAnchorViewport,
    setPosts,
    setPostsHasMore,
    showErrorToast,
  ]);

  const handleLoadOlderAnchorPosts = React.useCallback(async () => {
    const current = homeAnchorContextRef.current;
    if (
      !current?.hasOlder ||
      current.posts.length === 0 ||
      homeAnchorLoadingOlder
    ) {
      return;
    }
    const bottomPost = current.posts[current.posts.length - 1];
    setHomeAnchorLoadingOlder(true);
    setHomeAnchorLoadMoreError(null);
    try {
      const res = await getPostAnchorContext({
        sort: 'latest',
        direction: 'older',
        cursorId: bottomPost.id,
        cursorAt: bottomPost.createdAt,
        limit: FEED_PAGE_SIZE,
      });
      const latestCtx = homeAnchorContextRef.current;
      if (!latestCtx) return;

      const existingIds = new Set(latestCtx.posts.map((p) => p.id));
      const uniqueOlder = res.posts.filter((p) => !existingIds.has(p.id));
      setHomeAnchorContext({
        ...latestCtx,
        posts: [...latestCtx.posts, ...uniqueOlder],
        hasOlder: res.hasOlder,
      });
    } catch {
      setHomeAnchorLoadMoreError('加载更早动态失败，请重试');
    } finally {
      setHomeAnchorLoadingOlder(false);
    }
  }, [homeAnchorLoadingOlder]);

  const handleDismissHomeMarkerBanner = React.useCallback(() => {
    setHomeMarkerBannerDismissed(true);
    armHomeMarkerTracker();
  }, [armHomeMarkerTracker]);

  const handleStartFromLatestHome = React.useCallback(() => {
    setHomeMarkerBannerDismissed(true);
    armHomeMarkerTracker({ observeTopPost: true });
    scrollFeedToTopSmooth();
  }, [armHomeMarkerTracker, scrollFeedToTopSmooth]);

  const handleReturnFromHomeAnchorContext = React.useCallback(() => {
    setHomeAnchorContext(null);
    setHomeAnchorLoadMoreError(null);
    setHomeMarkerBannerDismissed(true);
    armHomeMarkerTracker({ observeTopPost: true });
    scrollFeedToTopSmooth();
  }, [armHomeMarkerTracker, scrollFeedToTopSmooth]);

  React.useEffect(() => {
    setDetailPostMeta((prev) =>
      prev && prev.postId === detailPostId ? prev : null,
    );
  }, [detailPostId]);

  React.useEffect(() => {
    setViewingProfileMeta((prev) =>
      prev && prev.userId === viewingUserId ? prev : null,
    );
  }, [viewingUserId]);

  React.useEffect(() => {
    loadUser();
  }, [loadUser]);

  React.useEffect(() => {
    if (activeNav !== 'feed') return;
    if (feedLoadedKeyRef.current === currentFeedKey) return;
    void loadPosts();
  }, [activeNav, currentFeedKey, loadPosts]);

  React.useEffect(() => {
    void currentFeedKey;
    void user?.id;
    setHiddenPostIds((prev) => (prev.size > 0 ? new Set() : prev));
  }, [currentFeedKey, user?.id]);

  useSafetySync((event) => {
    if (isPostHideSafetyAction(event.action) && event.postId) {
      const targetPostId = event.postId;
      if (event.action === 'post_hide') {
        setHiddenPostIds((prev) => {
          if (prev.has(targetPostId)) return prev;
          const next = new Set(prev);
          next.add(targetPostId);
          return next;
        });
        feedLoadedKeyRef.current = null;
        setDiscoverRefreshKey((k) => k + 1);
      } else {
        const wasCollapsedInCurrentFeed =
          hiddenPostIdsRef.current.has(targetPostId);
        if (wasCollapsedInCurrentFeed) {
          setHiddenPostIds((prev) => {
            if (!prev.has(targetPostId)) return prev;
            const next = new Set(prev);
            next.delete(targetPostId);
            return next;
          });
        }
        const existsInCurrentPosts = postsRef.current.some(
          (p) => p.id === targetPostId,
        );
        if (!existsInCurrentPosts) {
          feedLoadedKeyRef.current = null;
          setDiscoverRefreshKey((k) => k + 1);
          if (activeNavRef.current === 'feed') {
            void loadPosts();
          }
        }
      }
      return;
    }

    if (isThreadMuteSafetyAction(event.action) && event.rootPostId) {
      const nextMuted = event.action === 'thread_mute';
      const targetRootId = event.rootPostId;
      setPosts((prev) =>
        applyThreadMuteStateToPosts(prev, targetRootId, nextMuted),
      );
      if (typeof event.unreadCount === 'number') {
        setNotificationsUnread(event.unreadCount);
      } else if (user) {
        void loadUnreadSummary(user);
      }
      return;
    }

    if (
      isMutedWordSafetyAction(event.action) ||
      isModerationListSafetyAction(event.action) ||
      isBulkSafetyImportAction(event.action)
    ) {
      feedLoadedKeyRef.current = null;
      setBookmarksRefreshKey((k) => k + 1);
      setDiscoverRefreshKey((k) => k + 1);
      setProfileRefreshKey((k) => k + 1);
      if (activeNavRef.current === 'feed') {
        void loadPosts();
      }
      if (user) {
        void loadUnreadSummary(user);
      }
      return;
    }

    if (isFollowRepostPreferenceAction(event.action)) {
      if (!activeListId && sort === 'following') {
        if (event.action === 'follow_hide_reposts') {
          setPosts((prev) =>
            filterPostsExcludingRepostsByUser(prev, event.userId),
          );
        }
        feedLoadedKeyRef.current = null;
        if (activeNavRef.current === 'feed') {
          void loadPosts();
        }
      }
      return;
    }

    if (event.action === 'block' || event.action === 'mute') {
      setPosts((prev) => filterPostsExcludingSafetyUser(prev, event.userId));
      setBookmarksRefreshKey((k) => k + 1);
      setDiscoverRefreshKey((k) => k + 1);
      return;
    }

    feedLoadedKeyRef.current = null;
    setBookmarksRefreshKey((k) => k + 1);
    setDiscoverRefreshKey((k) => k + 1);
    setProfileRefreshKey((k) => k + 1);
    if (activeNavRef.current === 'feed') {
      void loadPosts();
    }
  });

  const postsRef = React.useRef<PostItem[]>(posts);
  postsRef.current = posts;
  const initialSeoRouteKeyRef = React.useRef<string | null>(null);
  const hasNavigatedFromInitialSeoRouteRef = React.useRef(false);

  React.useEffect(() => {
    const matchedStarterPackMeta =
      activeNav === 'starter_pack' &&
      viewingStarterPackId &&
      viewingStarterPackMeta?.packId === viewingStarterPackId
        ? viewingStarterPackMeta
        : null;
    const matchedCuratedListMeta =
      activeNav === 'curated_list' &&
      viewingCuratedListId &&
      viewingCuratedListMeta?.listId === viewingCuratedListId
        ? viewingCuratedListMeta
        : null;
    const matchedPostMeta =
      activeNav === 'post' &&
      detailPostId &&
      detailPostMeta?.postId === detailPostId
        ? detailPostMeta
        : null;
    const cachedPost =
      activeNav === 'post' && detailPostId && !matchedPostMeta
        ? postsRef.current.find((p) => p.id === detailPostId)
        : undefined;
    const cachedPostMeta = cachedPost
      ? buildDetailPostMeta(cachedPost, { postId: cachedPost.id })
      : null;
    const targetProfileId =
      viewingUserId === 'me' ? (user?.id ?? 'me') : viewingUserId;
    const matchedProfileMeta =
      activeNav === 'profile' &&
      targetProfileId &&
      viewingProfileMeta?.userId === targetProfileId
        ? viewingProfileMeta
        : null;
    const matchedTopicsPagination =
      activeNav === 'topics' && topicsPaginationMeta?.page === topicsPage
        ? topicsPaginationMeta
        : null;
    const matchedStarterPacksPagination =
      activeNav === 'starter_packs' &&
      starterPacksPaginationMeta?.page === starterPacksPage
        ? starterPacksPaginationMeta
        : null;

    const nextTitle = resolveCommunityPageTitle({
      activeNav,
      siteName,
      activeTag,
      activeQuery,
      sort,
      page,
      topicsPage,
      starterPacksPage,
      profilePage,
      detailPostMeta: matchedPostMeta,
      fallbackPostTitle: cachedPostMeta?.title ?? null,
      viewingProfileMeta: matchedProfileMeta,
      fallbackProfileNickname:
        user &&
        (!viewingUserId || viewingUserId === 'me' || viewingUserId === user.id)
          ? user.nickname
          : null,
      starterPackMeta: matchedStarterPackMeta,
      curatedListMeta: matchedCuratedListMeta,
    });

    if (nextTitle && document.title !== nextTitle) {
      document.title = nextTitle;
    }

    const origin = window.location.origin;
    const hasNonIndexableFeedFilter = hasNonIndexableFeedFilterState(
      {
        listId: activeListId,
        query: activeQuery,
        author: authorFilter,
        since: sinceFilter,
        until: untilFilter,
        lang: langFilter,
        has: hasFilter,
        exclude: excludeFilter,
        mentions: mentionsFilter,
        domain: domainFilter,
        sort,
      },
      { includeHotSort: true },
    );
    const isFeedPaginationReady =
      activeNav === 'feed' &&
      hasLoaded &&
      !loading &&
      !error &&
      feedLoadedKeyRef.current === currentFeedKey;
    const feedTotalPages = isFeedPaginationReady
      ? Math.max(1, Math.ceil(total / FEED_PAGE_SIZE))
      : undefined;
    const profileTotalPages =
      activeNav === 'profile' &&
      matchedProfileMeta &&
      typeof matchedProfileMeta.postsCount === 'number'
        ? Math.max(
            1,
            Math.ceil(matchedProfileMeta.postsCount / USER_SEO_PAGE_SIZE),
          )
        : undefined;
    const isSelfProfileView = Boolean(
      activeNav === 'profile' &&
        (!viewingUserId ||
          viewingUserId === 'me' ||
          (user?.id && viewingUserId === user.id)),
    );
    const isCanonicalPending =
      (activeNav === 'feed' &&
        !detailPostId &&
        page > 1 &&
        !hasNonIndexableFeedFilter &&
        !isFeedPaginationReady) ||
      (activeNav === 'topics' && topicsPage > 1 && !matchedTopicsPagination) ||
      (activeNav === 'starter_packs' &&
        starterPacksPage > 1 &&
        !matchedStarterPacksPagination) ||
      (activeNav === 'post' &&
        Boolean(detailPostId) &&
        !matchedPostMeta &&
        !cachedPost) ||
      (activeNav === 'profile' &&
        !isSelfProfileView &&
        Boolean(viewingUserId) &&
        !matchedProfileMeta) ||
      (activeNav === 'starter_pack' &&
        Boolean(viewingStarterPackId) &&
        !matchedStarterPackMeta) ||
      (activeNav === 'curated_list' &&
        Boolean(viewingCuratedListId) &&
        !matchedCuratedListMeta);

    const totalPagesForCanonical =
      activeNav === 'topics'
        ? matchedTopicsPagination?.totalPages
        : activeNav === 'starter_packs'
          ? matchedStarterPacksPagination?.totalPages
          : activeNav === 'profile'
            ? profileTotalPages
            : activeNav === 'feed'
              ? feedTotalPages
              : undefined;
    const isOutOfRangeForCanonical =
      activeNav === 'topics'
        ? matchedTopicsPagination?.isOutOfRange
        : activeNav === 'starter_packs'
          ? matchedStarterPacksPagination?.isOutOfRange
          : undefined;

    const seoRouteOptions = {
      activeNav,
      detailPostId,
      detailPostNotFound: Boolean(matchedPostMeta?.notFound),
      detailPostRestrictedForLoggedOut: Boolean(
        matchedPostMeta?.restrictedForLoggedOut,
      ),
      viewingUserId,
      profileNotFound: Boolean(matchedProfileMeta?.notFound),
      profileIsPrivate: Boolean(matchedProfileMeta?.isPrivate),
      profileNoindex: Boolean(matchedProfileMeta?.noindex),
      profileRestrictedForLoggedOut: Boolean(
        matchedProfileMeta?.restrictedForLoggedOut,
      ),
      profileHasFilterQuery:
        activeNav === 'profile' ? profileHasFilterQuery : false,
      starterPackId: viewingStarterPackId,
      starterPackNotFound: Boolean(matchedStarterPackMeta?.notFound),
      starterPackRestrictedForLoggedOut: Boolean(
        matchedStarterPackMeta?.restrictedForLoggedOut,
      ),
      curatedListId: viewingCuratedListId,
      curatedListNotFound: Boolean(matchedCuratedListMeta?.notFound),
      curatedListRestrictedForLoggedOut: Boolean(
        matchedCuratedListMeta?.restrictedForLoggedOut,
      ),
      curatedListVisibility: matchedCuratedListMeta?.visibility,
      currentUserId: user?.id,
      activeTag,
      listId: activeListId,
      query: activeQuery,
      author: authorFilter,
      since: sinceFilter,
      until: untilFilter,
      lang: langFilter,
      has: hasFilter,
      exclude: excludeFilter,
      mentions: mentionsFilter,
      domain: domainFilter,
      sort,
      page:
        activeNav === 'topics'
          ? topicsPage
          : activeNav === 'starter_packs'
            ? starterPacksPage
            : activeNav === 'profile'
              ? profilePage
              : page,
      totalPages: totalPagesForCanonical,
      isOutOfRange: isOutOfRangeForCanonical,
    };
    const canonicalPath = resolveCanonicalPath(seoRouteOptions);
    const canonicalHref = isCanonicalPending
      ? undefined
      : canonicalPath === null
        ? null
        : `${origin}${canonicalPath}`;

    const trimmedTag = activeTag.trim();
    const isPaginationPending =
      (activeNav === 'feed' &&
        !detailPostId &&
        !hasNonIndexableFeedFilter &&
        !isFeedPaginationReady) ||
      (activeNav === 'topics' && !matchedTopicsPagination) ||
      (activeNav === 'starter_packs' && !matchedStarterPacksPagination) ||
      (activeNav === 'profile' &&
        !isSelfProfileView &&
        Boolean(viewingUserId) &&
        !matchedProfileMeta);
    const paginationLinks = isPaginationPending
      ? null
      : resolvePaginationLinks(seoRouteOptions);
    const prevHref = isPaginationPending
      ? undefined
      : paginationLinks?.prevPath
        ? `${origin}${paginationLinks.prevPath}`
        : null;
    const nextHref = isPaginationPending
      ? undefined
      : paginationLinks?.nextPath
        ? `${origin}${paginationLinks.nextPath}`
        : null;

    const isRobotsPending =
      isCanonicalPending ||
      (activeNav === 'feed' &&
        !detailPostId &&
        !hasNonIndexableFeedFilter &&
        Boolean(trimmedTag) &&
        !isFeedPaginationReady) ||
      (activeNav === 'starter_packs' && !matchedStarterPacksPagination);
    const robots = isRobotsPending
      ? undefined
      : resolveRobotsDirective({
          ...seoRouteOptions,
          detailPostVisibility:
            matchedPostMeta?.visibility ?? cachedPost?.visibility,
          detailPostAuthorNoindex:
            matchedPostMeta?.authorNoindex ??
            Boolean(cachedPost?.author?.noindex),
          detailPostHasContentProtection:
            matchedPostMeta?.hasContentProtection ??
            cachedPostMeta?.hasContentProtection ??
            false,
          profilePostsCount: matchedProfileMeta?.postsCount,
          totalItems:
            activeNav === 'feed'
              ? isFeedPaginationReady
                ? total
                : undefined
              : activeNav === 'starter_packs'
                ? matchedStarterPacksPagination?.total
                : undefined,
          starterPackMembersCount: matchedStarterPackMeta?.membersCount,
          starterPackCreatorIsPrivate: Boolean(
            matchedStarterPackMeta?.creatorIsPrivate,
          ),
          starterPackCreatorNoindex: Boolean(
            matchedStarterPackMeta?.creatorNoindex,
          ),
          curatedListMembersCount: matchedCuratedListMeta?.membersCount,
          curatedListCreatorIsPrivate: Boolean(
            matchedCuratedListMeta?.creatorIsPrivate,
          ),
          curatedListCreatorNoindex: Boolean(
            matchedCuratedListMeta?.creatorNoindex,
          ),
        });

    const topicRss = resolveTopicRssDescriptor({
      activeNav,
      detailPostId,
      activeTag: trimmedTag,
      origin,
      siteName,
      isFeedPaginationReady,
      total,
      hasNonIndexableFeedFilter,
    });

    let userRss: { href: string; title: string } | null | undefined = null;
    let relMeUrls: string[] | null | undefined = null;
    if (activeNav === 'profile' && viewingUserId && viewingUserId !== 'me') {
      if (!matchedProfileMeta) {
        userRss = undefined;
        relMeUrls = undefined;
      } else if (
        !matchedProfileMeta.notFound &&
        !matchedProfileMeta.isPrivate &&
        !matchedProfileMeta.restrictedForLoggedOut &&
        matchedProfileMeta.nickname
      ) {
        if (!matchedProfileMeta.noindex) {
          userRss = {
            href: `${origin}${buildUserRssHref(matchedProfileMeta.userId)}`,
            title: `${matchedProfileMeta.nickname}的动态 - ${siteName} RSS`,
          };
        }
        relMeUrls = (matchedProfileMeta.links ?? [])
          .filter((link) => isProfileLinkUrlItem(link))
          .map((link) => link.url);
      }
    }

    let oembed: { href: string; title: string } | null | undefined = null;
    if (activeNav === 'post' && detailPostId) {
      if (!matchedPostMeta && !cachedPost) {
        oembed = undefined;
      } else if (
        !matchedPostMeta?.notFound &&
        !matchedPostMeta?.restrictedForLoggedOut
      ) {
        const postVisibility =
          matchedPostMeta?.visibility ?? cachedPost?.visibility ?? 'public';
        if (postVisibility === 'public') {
          const postCanonicalUrl = `${origin}${buildPostHref(detailPostId)}`;
          oembed = {
            href: buildPostOembedHref(origin, postCanonicalUrl),
            title: nextTitle ?? document.title,
          };
        }
      }
    }

    const currentSeoRouteKey = buildCommunitySeoRouteKey({
      activeNav,
      detailPostId,
      viewingUserId,
      viewingStarterPackId,
      viewingCuratedListId,
      activeTag,
      activeListId,
      activeQuery,
      authorFilter,
      sinceFilter,
      untilFilter,
      langFilter,
      hasFilter,
      excludeFilter,
      mentionsFilter,
      domainFilter,
      sort,
      page,
      topicsPage,
      starterPacksPage,
      profilePage,
      profileHasFilterQuery,
    });
    if (initialSeoRouteKeyRef.current === null) {
      initialSeoRouteKeyRef.current = currentSeoRouteKey;
    } else if (initialSeoRouteKeyRef.current !== currentSeoRouteKey) {
      hasNavigatedFromInitialSeoRouteRef.current = true;
    }

    const description = resolveCommunitySeoDescription({
      activeNav,
      siteName,
      activeTag,
      detailPostMeta: matchedPostMeta,
      fallbackPostContent: cachedPostMeta?.description ?? null,
      fallbackPostProtection: cachedPost ?? null,
      viewingProfileMeta: matchedProfileMeta,
      fallbackProfileNickname:
        user &&
        (!viewingUserId || viewingUserId === 'me' || viewingUserId === user.id)
          ? user.nickname
          : null,
      fallbackProfileBio:
        user &&
        (!viewingUserId || viewingUserId === 'me' || viewingUserId === user.id)
          ? user.bio
          : null,
      starterPackMeta: matchedStarterPackMeta,
      curatedListMeta: matchedCuratedListMeta,
    });

    const hasNavigatedFromInitialRoute =
      hasNavigatedFromInitialSeoRouteRef.current;
    const staleMediaMetaAction: null | undefined = hasNavigatedFromInitialRoute
      ? null
      : undefined;

    let ogType: string | null | undefined;
    let ogTitle: string | null | undefined;
    let ogDescription: string | null | undefined;
    let ogUrl: string | null | undefined;
    let ogImage: string | null | undefined;
    let ogImageWidth: string | null | undefined;
    let ogImageHeight: string | null | undefined;
    let ogImageAlt: string | null | undefined;
    let articlePublishedTime: string | null | undefined;
    let articleModifiedTime: string | null | undefined;
    let twitterCard: string | null | undefined;
    let twitterTitle: string | null | undefined;
    let twitterDescription: string | null | undefined;
    let twitterImage: string | null | undefined;
    let twitterImageAlt: string | null | undefined;

    if (canonicalHref === undefined) {
      ogType = undefined;
      ogTitle = undefined;
      ogDescription = undefined;
      ogUrl = undefined;
      ogImage = staleMediaMetaAction;
      ogImageWidth = staleMediaMetaAction;
      ogImageHeight = staleMediaMetaAction;
      ogImageAlt = staleMediaMetaAction;
      articlePublishedTime = staleMediaMetaAction;
      articleModifiedTime = staleMediaMetaAction;
      twitterCard = undefined;
      twitterTitle = undefined;
      twitterDescription = undefined;
      twitterImage = staleMediaMetaAction;
      twitterImageAlt = staleMediaMetaAction;
    } else if (canonicalHref === null) {
      ogType = null;
      ogTitle = null;
      ogDescription = null;
      ogUrl = null;
      ogImage = null;
      ogImageWidth = null;
      ogImageHeight = null;
      ogImageAlt = null;
      articlePublishedTime = null;
      articleModifiedTime = null;
      twitterCard = null;
      twitterTitle = null;
      twitterDescription = null;
      twitterImage = null;
      twitterImageAlt = null;
    } else {
      ogType = resolveCommunityOgType(activeNav);
      ogUrl = canonicalHref;
      ogTitle = nextTitle ?? undefined;
      ogDescription = description;
      ogImage = staleMediaMetaAction;
      ogImageWidth = staleMediaMetaAction;
      ogImageHeight = staleMediaMetaAction;
      ogImageAlt = staleMediaMetaAction;
      articlePublishedTime = staleMediaMetaAction;
      articleModifiedTime = staleMediaMetaAction;
      twitterCard = hasNavigatedFromInitialRoute ? 'summary' : undefined;
      twitterTitle = ogTitle;
      twitterDescription = ogDescription;
      twitterImage = staleMediaMetaAction;
      twitterImageAlt = staleMediaMetaAction;
    }

    syncSeoHead({
      robots,
      description,
      ogType,
      ogTitle,
      ogDescription,
      ogUrl,
      ogImage,
      ogImageWidth,
      ogImageHeight,
      ogImageAlt,
      articlePublishedTime,
      articleModifiedTime,
      twitterCard,
      twitterTitle,
      twitterDescription,
      twitterImage,
      twitterImageAlt,
      canonicalHref,
      prevHref,
      nextHref,
      topicRss,
      userRss,
      oembed,
      relMeUrls,
      clearJsonLd: hasNavigatedFromInitialRoute,
    });
  }, [
    siteName,
    activeNav,
    activeTag,
    activeListId,
    activeQuery,
    authorFilter,
    sinceFilter,
    untilFilter,
    langFilter,
    hasFilter,
    excludeFilter,
    mentionsFilter,
    domainFilter,
    sort,
    page,
    topicsPage,
    starterPacksPage,
    profilePage,
    profileHasFilterQuery,
    detailPostId,
    detailPostMeta,
    viewingProfileMeta,
    viewingStarterPackMeta,
    viewingCuratedListMeta,
    topicsPaginationMeta,
    starterPacksPaginationMeta,
    viewingUserId,
    viewingStarterPackId,
    viewingCuratedListId,
    user,
    total,
    hasLoaded,
    loading,
    error,
    currentFeedKey,
  ]);

  React.useEffect(() => () => clearCommunitySeoHead(), []);

  React.useEffect(() => {
    if (!user?.id) {
      realtimeClient.disconnect();
      return;
    }
    realtimeClient.disconnect();
    realtimeClient.connect();
    const debouncedUnreadSync = createDebouncedTask(() => {
      void loadUnreadSummary(userRef.current);
    });
    const unsubscribe = realtimeClient.subscribe((event) => {
      if (event.type === 'notification:new') {
        setNotificationsUnread((prev) =>
          resolveIncomingNotificationUnreadCount(prev, event),
        );
        if (shouldSyncNotificationUnread(event)) {
          debouncedUnreadSync.schedule();
        }
        const incomingType = (
          event.notification as { type?: unknown } | null | undefined
        )?.type;
        if (incomingType === 'security_new_device_login') {
          void loadNewDeviceAlerts();
        }
      } else if (
        event.type === 'notification:read' ||
        event.type === 'notification:unread' ||
        event.type === 'notification:deleted'
      ) {
        debouncedUnreadSync.cancel();
        setNotificationsUnread(event.unreadCount);
      } else if (
        event.type === 'dm:new' ||
        event.type === 'dm:read' ||
        event.type === 'dm:unread' ||
        event.type === 'dm:read_all' ||
        event.type === 'dm:recalled' ||
        event.type === 'dm:state_updated'
      ) {
        setMessagesUnread(event.totalUnread);
      } else if (event.type === 'connected' && event.reconnected) {
        debouncedUnreadSync.cancel();
        void loadUnreadSummary(userRef.current);
      }
    });
    return () => {
      debouncedUnreadSync.cancel();
      unsubscribe();
      realtimeClient.disconnect();
    };
  }, [user?.id, loadUnreadSummary, loadNewDeviceAlerts]);

  React.useEffect(() => {
    return () => {
      realtimeClient.disconnect();
    };
  }, []);

  React.useEffect(() => {
    return subscribeUnauthorized('community', () => {
      userHydrationSeqRef.current += 1;
      unreadSummarySeqRef.current += 1;
      userRef.current = null;
      accountsReqSeqRef.current += 1;
      accountsLoadedUserIdRef.current = null;
      accountsInFlightUserIdRef.current = null;
      userListsLoadedUserIdRef.current = null;
      userListsInFlightUserIdRef.current = null;
      homePinnedTabsLoadedUserIdRef.current = null;
      homePinnedTabsInFlightUserIdRef.current = null;
      savedSearchesLoadedUserIdRef.current = null;
      savedSearchesInFlightUserIdRef.current = null;
      realtimeClient.disconnect();
      setUserHoverCardViewer(null);
      syncActiveDisplayPreferencesUser(null);
      syncActiveAccessibilityPreferencesUser(null);
      setUser(null);
      setAccounts([]);
      setAccountsLoading(false);
      setAccountsError(null);
      setAuthRevision((r) => r + 1);
      setMessagesUnread(0);
      setNotificationsUnread(0);
      setUserLists([]);
      setSubscribedLists([]);
      setUserListsLoading(false);
      setHomePinnedTabs([]);
      setHomePinnedTabsLoaded(false);
      setHomePinnedTabsLoading(false);
      setHomePinnedTabsError(null);
      savedSearchesStore.reset();
      showToast('登录状态已过期，请重新登录');
      setPendingAction(null);
      setAuthPromptContext(null);
      setAuthMode('login');
      setAuthOpen(true);
    });
  }, [savedSearchesStore, showToast]);

  const clearAuthPromptState = React.useCallback(() => {
    setPendingAction(null);
    setAuthPromptContext(null);
  }, []);

  const requireAuthThen = React.useCallback(
    (action?: () => void, context?: AuthPromptContext) => {
      setPendingAction(action ? () => action : null);
      setAuthPromptContext(context ?? null);
      setAuthMode('login');
      setAuthOpen(true);
    },
    [],
  );

  const shouldLoadFollowedTopics = shouldEnableTopicFollow({
    activeNav,
    activeTag,
    listMenuOpen,
    discoverDrawerOpen,
  });

  const {
    followedTopics,
    followedTopicsLoading,
    followedTopicsError,
    isTopicFollowed,
    isTopicFollowPending,
    reloadFollowedTopics,
    toggleTopicFollow,
  } = useTopicFollow({
    currentUser: user,
    enabled: shouldLoadFollowedTopics,
    onRequireAuth: requireAuthThen,
    onToast: showToast,
    onChanged: (changedTag, following) => {
      setDiscoverTopics((prev) =>
        prev.map((t) =>
          t.tag.toLowerCase() === changedTag.toLowerCase()
            ? { ...t, isFollowing: following }
            : t,
        ),
      );
      if (!following) {
        setHomePinnedTabs((prev) =>
          removeHomePinnedTabByTarget(prev, 'topic', changedTag),
        );
      }
      if (activeNavRef.current === 'feed' && sort === 'following') {
        feedLoadedKeyRef.current = null;
        void loadPosts();
      }
    },
  });

  const openPostDetail = React.useCallback(
    (
      postId: string,
      options?: {
        editMode?: boolean;
        commentId?: string | null;
        focusReply?: boolean;
        openHistory?: boolean;
      },
    ) => {
      if (activeNavRef.current !== 'post') {
        const nextReturn = {
          view: activeNavRef.current,
          profileUserId: viewingUserIdRef.current,
        };
        returnRouteRef.current = nextReturn;
        setReturnRoute(nextReturn);
        scrollSnapshotRef.current = {
          view: nextReturn.view,
          profileUserId: nextReturn.profileUserId,
          mainTop: mainRef.current?.scrollTop ?? 0,
          windowY: window.scrollY ?? 0,
        };
      }
      const normalizedCommentId = options?.commentId?.trim() || null;
      const openHistory = Boolean(options?.openHistory);
      pendingScrollRestoreRef.current = null;
      setDetailInitialEditMode(Boolean(options?.editMode));
      setDetailInitialFocusReply(Boolean(options?.focusReply));
      setDetailInitialOpenHistory(openHistory);
      setDetailPostId(postId);
      setDetailCommentId(normalizedCommentId);
      setActiveNav('post');
      setAccountMenuOpen(false);
      syncUrl(
        buildPostHref(postId, {
          commentId: normalizedCommentId,
          history: openHistory,
        }),
      );
      if (!normalizedCommentId) {
        if (mainRef.current) {
          mainRef.current.scrollTo({ top: 0 });
        }
        window.scrollTo({ top: 0 });
      }
    },
    [syncUrl],
  );

  const closePostDetail = () => {
    const target = returnRouteRef.current;
    const snapshot = scrollSnapshotRef.current;
    if (
      snapshot &&
      snapshot.view === target.view &&
      (target.view !== 'profile' ||
        normalizeProfileId(snapshot.profileUserId) ===
          normalizeProfileId(target.profileUserId))
    ) {
      pendingScrollRestoreRef.current = {
        mainTop: snapshot.mainTop,
        windowY: snapshot.windowY,
      };
      scrollSnapshotRef.current = null;
    } else {
      pendingScrollRestoreRef.current = null;
    }
    setDetailPostId(null);
    setDetailCommentId(null);
    setDetailInitialOpenHistory(false);
    setActiveNav(target.view);
    setViewingUserId(target.profileUserId);
    if (window.location.pathname.startsWith('/posts/')) {
      syncUrl(
        getBrowserUrlForView(target.view, target.profileUserId, user?.id, {
          tag: activeTag,
          listId: activeListId,
          sort,
          query: activeQuery,
          author: authorFilter,
          since: sinceFilter,
          until: untilFilter,
          lang: langFilter,
          has: hasFilter,
          exclude: excludeFilter,
          mentions: mentionsFilter,
          domain: domainFilter,
          page:
            target.view === 'topics'
              ? topicsPage
              : target.view === 'starter_packs'
                ? starterPacksPage
                : target.view === 'profile'
                  ? profilePage
                  : page,
        }),
      );
    }
  };

  const goFeed = (options?: { resetFilters?: boolean }) => {
    setDetailPostId(null);
    setActiveNav('feed');
    setViewingUserId(null);
    setAccountMenuOpen(false);
    if (options?.resetFilters) {
      searchDraftStore.setDraft('');
      setActiveQuery('');
      setAuthorFilter('');
      setSinceFilter('');
      setUntilFilter('');
      setLangFilter('');
      setHasFilter('');
      setExcludeFilter('');
      setMentionsFilter('');
      setDomainFilter('');
      setActiveTag('');
      setActiveListId('');
      setSort('latest');
      setPage(1);
      resetScrollPositionAndSnapshot();
      syncUrl('/');
      return;
    }
    clearScrollSnapshot();
    syncUrl(
      buildFeedBrowserUrl({
        tag: activeTag,
        listId: activeListIdRef.current,
        sort,
        query: activeQuery,
        author: authorFilter,
        since: sinceFilter,
        until: untilFilter,
        lang: langFilter,
        has: hasFilter,
        exclude: excludeFilter,
        mentions: mentionsFilter,
        domain: domainFilter,
        page,
      }),
    );
  };

  const goFeedRef = React.useRef(goFeed);
  goFeedRef.current = goFeed;
  const handleGoFeed = React.useCallback(() => {
    goFeedRef.current();
  }, []);
  const handleNotFoundGoHome = React.useCallback(() => {
    goFeedRef.current({ resetFilters: true });
  }, []);
  const handleNotFoundGoBack = React.useCallback(() => {
    if (window.history.length > 1) {
      window.history.back();
      return;
    }
    goFeedRef.current({ resetFilters: true });
  }, []);

  const syncFeedBrowserUrlWithOverrides = React.useCallback(
    (overrides: FeedBrowserUrlOptions = {}) => {
      syncUrl(
        buildFeedBrowserUrl({
          tag: 'tag' in overrides ? overrides.tag : activeTagRef.current,
          listId:
            'listId' in overrides ? overrides.listId : activeListIdRef.current,
          sort: 'sort' in overrides ? overrides.sort : sortRef.current,
          query:
            'query' in overrides ? overrides.query : activeQueryRef.current,
          author:
            'author' in overrides ? overrides.author : authorFilterRef.current,
          since:
            'since' in overrides ? overrides.since : sinceFilterRef.current,
          until:
            'until' in overrides ? overrides.until : untilFilterRef.current,
          lang: 'lang' in overrides ? overrides.lang : langFilterRef.current,
          has: 'has' in overrides ? overrides.has : hasFilterRef.current,
          exclude:
            'exclude' in overrides
              ? overrides.exclude
              : excludeFilterRef.current,
          mentions:
            'mentions' in overrides
              ? overrides.mentions
              : mentionsFilterRef.current,
          domain:
            'domain' in overrides ? overrides.domain : domainFilterRef.current,
          page: overrides.page,
        }),
      );
    },
    [syncUrl],
  );

  const navigateToFeedWithReset = React.useCallback(
    (options?: {
      switchToFeed?: boolean;
      closeListMenu?: boolean;
      urlOverrides?: FeedBrowserUrlOptions;
      skipUrlSync?: boolean;
    }) => {
      setPage(1);
      if (options?.switchToFeed) {
        setActiveNav('feed');
        setViewingUserId(null);
        setDetailPostId(null);
        setAccountMenuOpen(false);
      }
      if (options?.closeListMenu) {
        setListMenuOpen(false);
      }
      resetScrollPositionAndSnapshot();
      if (!options?.skipUrlSync) {
        syncFeedBrowserUrlWithOverrides(options?.urlOverrides);
      }
    },
    [resetScrollPositionAndSnapshot, syncFeedBrowserUrlWithOverrides],
  );

  const selectUserList = React.useCallback(
    (listId: string) => {
      setActiveListId(listId);
      navigateToFeedWithReset({
        switchToFeed: true,
        closeListMenu: true,
        urlOverrides: { listId, sort: undefined },
      });
    },
    [navigateToFeedWithReset],
  );

  const clearActiveList = React.useCallback(() => {
    setActiveListId('');
    navigateToFeedWithReset({
      closeListMenu: true,
      urlOverrides: { listId: '' },
    });
  }, [navigateToFeedWithReset]);

  const handleUnsubscribeList = React.useCallback(
    async (listId: string) => {
      try {
        await unsubscribeUserList(listId);
        setSubscribedLists((prev) => prev.filter((item) => item.id !== listId));
        setHomePinnedTabs((prev) =>
          removeHomePinnedTabByTarget(prev, 'list', listId),
        );
        if (activeListIdRef.current === listId) {
          clearActiveList();
        }
        showToast('已取消订阅该列表');
      } catch (err) {
        showToast(
          err instanceof ApiError ? err.message : '取消订阅失败',
          'error',
        );
      }
    },
    [clearActiveList, showToast],
  );

  const selectTopicTag = React.useCallback(
    (nextTag: string) => {
      setActiveTag(nextTag);
      navigateToFeedWithReset({
        switchToFeed: true,
        urlOverrides: { tag: nextTag },
      });
    },
    [navigateToFeedWithReset],
  );

  const handleToggleTopicTag = React.useCallback(
    (tag: string) => {
      setActiveTag((prevTag) => {
        const nextTag = prevTag === tag ? '' : tag;
        syncFeedBrowserUrlWithOverrides({ tag: nextTag });
        return nextTag;
      });
      navigateToFeedWithReset({
        switchToFeed: true,
        skipUrlSync: true,
      });
    },
    [navigateToFeedWithReset, syncFeedBrowserUrlWithOverrides],
  );

  const goStarterPacksIndex = React.useCallback(
    (targetPage = 1) => {
      const safePage =
        Number.isInteger(targetPage) && targetPage >= 1 ? targetPage : 1;
      setStarterPacksPage(safePage);
      setDetailPostId(null);
      setActiveNav('starter_packs');
      setViewingUserId(null);
      setAccountMenuOpen(false);
      setDiscoverDrawerOpen(false);
      syncUrl(buildStarterPacksIndexHref(safePage));
      mainRef.current?.scrollTo({ top: 0 });
      window.scrollTo({ top: 0 });
    },
    [syncUrl],
  );

  const openStarterPacksEntry = React.useCallback(
    () => goStarterPacksIndex(1),
    [goStarterPacksIndex],
  );

  const changeFeedSort = (
    nextSort: FeedSort,
    options?: { resetFilters?: boolean },
  ) => {
    setActiveListId('');
    setSort(nextSort);
    if (options?.resetFilters) {
      searchDraftStore.setDraft('');
      setActiveQuery('');
      setAuthorFilter('');
      setSinceFilter('');
      setUntilFilter('');
      setLangFilter('');
      setHasFilter('');
      setExcludeFilter('');
      setMentionsFilter('');
      setDomainFilter('');
      setActiveTag('');
      navigateToFeedWithReset({
        switchToFeed: true,
        closeListMenu: true,
        urlOverrides: {
          tag: '',
          listId: '',
          sort: nextSort,
          query: '',
          author: '',
          since: '',
          until: '',
          lang: '',
          has: '',
          exclude: '',
          mentions: '',
          domain: '',
        },
      });
      return;
    }
    navigateToFeedWithReset({
      switchToFeed: true,
      closeListMenu: true,
      urlOverrides: { listId: '', sort: nextSort },
    });
  };

  const resetAllFilters = () => {
    searchDraftStore.setDraft('');
    setActiveQuery('');
    setAuthorFilter('');
    setSinceFilter('');
    setUntilFilter('');
    setLangFilter('');
    setHasFilter('');
    setExcludeFilter('');
    setMentionsFilter('');
    setDomainFilter('');
    setActiveTag('');
    setActiveListId('');
    navigateToFeedWithReset({
      urlOverrides: {
        tag: '',
        listId: '',
        query: '',
        author: '',
        since: '',
        until: '',
        lang: '',
        has: '',
        exclude: '',
        mentions: '',
        domain: '',
      },
    });
  };

  const clearFeedFiltersPreserveList = () => {
    searchDraftStore.setDraft('');
    setActiveQuery('');
    setAuthorFilter('');
    setSinceFilter('');
    setUntilFilter('');
    setLangFilter('');
    setHasFilter('');
    setExcludeFilter('');
    setMentionsFilter('');
    setDomainFilter('');
    setActiveTag('');
    setPage(1);
    resetScrollPositionAndSnapshot();
    syncUrl(
      buildFeedBrowserUrl({
        listId: activeListIdRef.current,
        sort,
      }),
    );
  };

  const resetFeedFiltersForCurrentContext = resolveFeedFilterResetHandler(
    activeListId,
    {
      clearFeedFiltersPreserveList,
      resetAllFilters,
    },
  );

  const navigateTopView = React.useCallback(
    (nav: ActiveNav, url: string) => {
      setDetailPostId(null);
      setActiveNav(nav);
      setViewingUserId(null);
      setAccountMenuOpen(false);
      setDiscoverDrawerOpen(false);
      syncUrl(url);
      mainRef.current?.scrollTo({ top: 0 });
      window.scrollTo({ top: 0 });
    },
    [syncUrl],
  );

  const goModerationList = React.useCallback(
    (listId: string) => {
      setViewingModerationListId(listId);
      navigateTopView('moderation_list', buildModerationListHref(listId));
    },
    [navigateTopView],
  );

  const goStarterPack = React.useCallback(
    (packId: string) => {
      setViewingStarterPackMeta(null);
      setViewingStarterPackId(packId);
      navigateTopView('starter_pack', buildStarterPackHref(packId));
    },
    [navigateTopView],
  );

  const goCuratedList = React.useCallback(
    (listId: string) => {
      setViewingCuratedListMeta(null);
      setViewingCuratedListId(listId);
      navigateTopView('curated_list', buildCuratedListHref(listId));
    },
    [navigateTopView],
  );

  const goTopicsIndex = React.useCallback(
    (targetPage = 1) => {
      const safePage =
        Number.isInteger(targetPage) && targetPage >= 1 ? targetPage : 1;
      setTopicsPage(safePage);
      navigateTopView('topics', buildTopicsIndexHref(safePage));
    },
    [navigateTopView],
  );

  const goBookmarks = React.useCallback(() => {
    setDetailPostId(null);
    setActiveNav('bookmarks');
    setViewingUserId(null);
    setAccountMenuOpen(false);
    syncUrl('/bookmarks');
  }, [syncUrl]);

  const runOrRequireAuth = React.useCallback(
    (action: () => void) => {
      setAccountMenuOpen(false);
      if (!userRef.current) {
        requireAuthThen(action);
        return;
      }
      action();
    },
    [requireAuthThen],
  );

  const goNotifications = React.useCallback(() => {
    runOrRequireAuth(() => {
      setDetailPostId(null);
      setActiveNav('notifications');
      syncUrl('/notifications');
    });
  }, [runOrRequireAuth, syncUrl]);

  const goMessages = React.useCallback(
    (peerId?: string) => {
      runOrRequireAuth(() => {
        setDetailPostId(null);
        setActiveNav('messages');
        setMessagePeerId(peerId ?? null);
        syncUrl('/messages');
      });
    },
    [runOrRequireAuth, syncUrl],
  );

  const goMyProfile = React.useCallback(() => {
    setAccountMenuOpen(false);
    const enter = (uid: string) => {
      setDetailPostId(null);
      setActiveNav('profile');
      setViewingUserId(uid);
      setProfilePage(1);
      setProfileHasFilterQuery(false);
      syncUrl('/profile');
    };
    const currentUser = userRef.current;
    if (!currentUser) {
      requireAuthThen(() => enter('me'));
      return;
    }
    enter(currentUser.id);
  }, [requireAuthThen, syncUrl]);

  const goUserProfile = React.useCallback(
    (targetId: string) => {
      setDetailPostId(null);
      setAccountMenuOpen(false);
      setActiveNav('profile');
      setViewingUserId(targetId);
      setProfilePage(1);
      setProfileHasFilterQuery(false);
      const currentUser = userRef.current;
      syncUrl(
        currentUser && targetId === currentUser.id
          ? '/profile'
          : `/users/${encodeURIComponent(targetId)}`,
      );
    },
    [syncUrl],
  );

  const [recentSearches, setRecentSearches] = React.useState<
    RecentSearchItem[]
  >(() => readRecentSearches(null));
  const [saveSearchPending, setSaveSearchPending] = React.useState(false);
  const [deletingSavedSearchId, setDeletingSavedSearchId] = React.useState<
    string | null
  >(null);

  const loadSavedSearches = React.useCallback(async () => {
    const targetUserId = userRef.current?.id ?? null;
    if (!targetUserId) {
      savedSearchesLoadedUserIdRef.current = null;
      savedSearchesInFlightUserIdRef.current = null;
      savedSearchesStore.reset();
      return;
    }
    const hydrationSeq = userHydrationSeqRef.current;
    const reqSeq = ++savedSearchesReqSeqRef.current;
    savedSearchesInFlightUserIdRef.current = targetUserId;
    savedSearchesStore.setState({ loading: true, error: null });
    try {
      const data = await listSavedSearches();
      if (
        hydrationSeq !== userHydrationSeqRef.current ||
        reqSeq !== savedSearchesReqSeqRef.current ||
        userRef.current?.id !== targetUserId
      ) {
        return;
      }
      savedSearchesLoadedUserIdRef.current = targetUserId;
      savedSearchesStore.setState({
        items: data.savedSearches,
        loading: false,
        error: null,
      });
    } catch (err) {
      if (
        hydrationSeq !== userHydrationSeqRef.current ||
        reqSeq !== savedSearchesReqSeqRef.current ||
        userRef.current?.id !== targetUserId
      ) {
        return;
      }
      savedSearchesStore.setState({
        loading: false,
        error:
          err instanceof ApiError
            ? err.message
            : '加载已保存搜索失败，请稍后重试',
      });
    } finally {
      if (reqSeq === savedSearchesReqSeqRef.current) {
        savedSearchesInFlightUserIdRef.current = null;
      }
    }
  }, [savedSearchesStore]);

  const ensureSavedSearchesLoaded = React.useCallback(() => {
    const uid = userRef.current?.id ?? null;
    if (!uid) return;
    if (
      savedSearchesLoadedUserIdRef.current === uid ||
      savedSearchesInFlightUserIdRef.current === uid
    ) {
      return;
    }
    void loadSavedSearches();
  }, [loadSavedSearches]);

  React.useEffect(() => {
    const uid = user?.id ?? null;
    setRecentSearches(readRecentSearches(uid));
    return subscribeRecentSearches(uid, (items) => {
      setRecentSearches(items);
    });
  }, [user?.id]);

  const currentSearchCriteria = React.useMemo<SearchCriteria>(
    () => ({
      query: activeQuery,
      author: authorFilter,
      since: sinceFilter,
      until: untilFilter,
      lang: langFilter,
      has: hasFilter,
      exclude: excludeFilter,
      mentions: mentionsFilter,
      domain: domainFilter,
    }),
    [
      activeQuery,
      authorFilter,
      sinceFilter,
      untilFilter,
      langFilter,
      hasFilter,
      excludeFilter,
      mentionsFilter,
      domainFilter,
    ],
  );

  const hasCurrentSearchCriteria = React.useMemo(
    () => hasSearchCriteria(currentSearchCriteria),
    [currentSearchCriteria],
  );

  const currentSearchKey = React.useMemo(
    () => buildSavedSearchNormalizedKey(currentSearchCriteria),
    [currentSearchCriteria],
  );

  React.useEffect(() => {
    const uid = user?.id ?? null;
    if (!uid) return;
    const needsSavedSearches =
      activeNav === 'search' || hasCurrentSearchCriteria;
    if (!needsSavedSearches) return;
    ensureSavedSearchesLoaded();
  }, [
    user?.id,
    activeNav,
    hasCurrentSearchCriteria,
    ensureSavedSearchesLoaded,
  ]);

  const savedSearchesItems = React.useSyncExternalStore(
    savedSearchesStore.subscribe,
    () => savedSearchesStore.getSnapshot().items,
    () => [],
  );

  const activeHomePinnedTab = React.useMemo(
    () =>
      findActiveHomePinnedTab(effectiveHomePinnedTabs, {
        activeListId,
        activeTag,
        hasCurrentSearchCriteria,
        currentSearchKey,
      }),
    [
      effectiveHomePinnedTabs,
      activeListId,
      activeTag,
      hasCurrentSearchCriteria,
      currentSearchKey,
    ],
  );
  activeHomePinnedTabIdRef.current = activeHomePinnedTab?.id ?? null;

  React.useEffect(() => {
    if (!activeHomePinnedTab) return;
    const activeTabEl = pinnedTabRefs.current[activeHomePinnedTab.id];
    activeTabEl?.scrollIntoView({
      behavior: isReduceMotionEnabled() ? 'auto' : 'smooth',
      inline: 'nearest',
      block: 'nearest',
    });
    const rafId = window.requestAnimationFrame(() => {
      updateFeedTabsOverflow();
    });
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [activeHomePinnedTab, updateFeedTabsOverflow]);

  const syncFromHomePinnedTabsResponse = React.useCallback(
    (tabs: HomePinnedTabItem[]) => {
      setHomePinnedTabs(tabs);
      setHomePinnedTabsLoaded(true);
      setHomePinnedTabsError(null);
      setUserLists((prev) => syncListsWithHomePinnedTabs(prev, tabs));
      setSubscribedLists((prev) =>
        syncListsWithHomePinnedTabs(prev, tabs, { isSubscription: true }),
      );
    },
    [],
  );

  const applySavedSearchOnHomeFeed = React.useCallback(
    (item: SearchCriteria) => {
      const nextQuery = item.query.trim();
      const nextAuthor = item.author.trim();
      const nextSince = item.since.trim();
      const nextUntil = item.until.trim();
      const nextLang = item.lang.trim();
      const nextHas = (item.has ?? '').trim();
      const nextExclude = (item.exclude ?? '').trim();
      const nextMentions = (item.mentions ?? '').trim();
      const nextDomain = (item.domain ?? '').trim();

      setActiveListId('');
      setActiveTag('');
      searchDraftStore.setDraft(nextQuery);
      setActiveQuery(nextQuery);
      setAuthorFilter(nextAuthor);
      setSinceFilter(nextSince);
      setUntilFilter(nextUntil);
      setLangFilter(nextLang);
      setHasFilter(nextHas);
      setExcludeFilter(nextExclude);
      setMentionsFilter(nextMentions);
      setDomainFilter(nextDomain);
      navigateToFeedWithReset({
        switchToFeed: true,
        closeListMenu: true,
        urlOverrides: {
          listId: '',
          tag: '',
          query: nextQuery,
          author: nextAuthor,
          since: nextSince,
          until: nextUntil,
          lang: nextLang,
          has: nextHas,
          exclude: nextExclude,
          mentions: nextMentions,
          domain: nextDomain,
        },
      });
    },
    [navigateToFeedWithReset, searchDraftStore],
  );

  const selectHomePinnedTab = React.useCallback(
    (tab: HomePinnedTabItem) => {
      if (tab.targetType === 'list') {
        setActiveTag('');
        searchDraftStore.setDraft('');
        setActiveQuery('');
        setAuthorFilter('');
        setSinceFilter('');
        setUntilFilter('');
        setLangFilter('');
        setHasFilter('');
        setExcludeFilter('');
        setMentionsFilter('');
        setDomainFilter('');
        setActiveListId(tab.targetId);
        navigateToFeedWithReset({
          switchToFeed: true,
          closeListMenu: true,
          urlOverrides: {
            listId: tab.targetId,
            tag: '',
            query: '',
            author: '',
            since: '',
            until: '',
            lang: '',
            has: '',
            exclude: '',
            mentions: '',
            domain: '',
            sort: undefined,
          },
        });
        return;
      }
      if (tab.targetType === 'topic') {
        const nextTag = tab.topic?.tag ?? tab.targetId;
        setActiveListId('');
        searchDraftStore.setDraft('');
        setActiveQuery('');
        setAuthorFilter('');
        setSinceFilter('');
        setUntilFilter('');
        setLangFilter('');
        setHasFilter('');
        setExcludeFilter('');
        setMentionsFilter('');
        setDomainFilter('');
        setActiveTag(nextTag);
        navigateToFeedWithReset({
          switchToFeed: true,
          closeListMenu: true,
          urlOverrides: {
            listId: '',
            tag: nextTag,
            query: '',
            author: '',
            since: '',
            until: '',
            lang: '',
            has: '',
            exclude: '',
            mentions: '',
            domain: '',
          },
        });
        return;
      }
      if (tab.targetType === 'saved_search' && tab.savedSearch) {
        applySavedSearchOnHomeFeed(tab.savedSearch);
      }
    },
    [applySavedSearchOnHomeFeed, navigateToFeedWithReset, searchDraftStore],
  );

  const isTopicPinnedToHome = React.useCallback(
    (tag: string) =>
      Boolean(findHomePinnedTabByTarget(effectiveHomePinnedTabs, 'topic', tag)),
    [effectiveHomePinnedTabs],
  );

  const isTopicPinPending = React.useCallback(
    (tag: string) =>
      pinningHomeTabKey === getHomePinnedTabTargetKey('topic', tag),
    [pinningHomeTabKey],
  );

  const isSavedSearchPinnedToHome = React.useCallback(
    (id: string) =>
      Boolean(
        findHomePinnedTabByTarget(effectiveHomePinnedTabs, 'saved_search', id),
      ),
    [effectiveHomePinnedTabs],
  );

  const isSavedSearchPinPending = React.useCallback(
    (id: string) =>
      pinningHomeTabKey === getHomePinnedTabTargetKey('saved_search', id),
    [pinningHomeTabKey],
  );

  const handleTogglePinHomeTarget = React.useCallback(
    async (
      targetType: HomePinnedTabType,
      targetId: string,
      displayLabel: string,
    ) => {
      if (!userRef.current) {
        requireAuthThen();
        return;
      }
      const key = getHomePinnedTabTargetKey(targetType, targetId);
      if (pinningHomeTabKey) return;
      const existing = findHomePinnedTabByTarget(
        homePinnedTabsRef.current,
        targetType,
        targetId,
      );
      setPinningHomeTabKey(key);
      try {
        if (existing) {
          const res = await unpinHomeTabByTarget(targetType, targetId);
          syncFromHomePinnedTabsResponse(res.tabs);
          showToast(`已取消固定「${displayLabel}」`, 'info');
        } else {
          if (targetType === 'topic' && !isTopicFollowed(targetId)) {
            await toggleTopicFollow(targetId, { forceFollowing: true });
          }
          const res = await pinHomeTab({ targetType, targetId });
          syncFromHomePinnedTabsResponse(res.tabs);
          showToast(`已将「${displayLabel}」固定到首页顶栏`, 'success');
        }
      } catch (err) {
        showToast(
          err instanceof ApiError ? err.message : '更新首页置顶状态失败',
          'error',
        );
      } finally {
        setPinningHomeTabKey((prev) => (prev === key ? null : prev));
      }
    },
    [
      isTopicFollowed,
      pinningHomeTabKey,
      requireAuthThen,
      showToast,
      syncFromHomePinnedTabsResponse,
      toggleTopicFollow,
    ],
  );

  const handleTogglePinTopicToHome = React.useCallback(
    (tag: string) => {
      void handleTogglePinHomeTarget('topic', tag, `#${tag}`);
    },
    [handleTogglePinHomeTarget],
  );

  const handleTogglePinSavedSearchToHome = React.useCallback(
    (item: SavedSearchItem) => {
      const label = item.label || item.query || '已保存搜索';
      void handleTogglePinHomeTarget('saved_search', item.id, label);
    },
    [handleTogglePinHomeTarget],
  );

  const handleUnpinHomePinnedTab = React.useCallback(
    async (tab: HomePinnedTabItem) => {
      if (isLocalFallbackHomePinnedTabId(tab.id) || !homePinnedTabsLoaded) {
        return;
      }
      const key = getHomePinnedTabTargetKey(tab.targetType, tab.targetId);
      if (pinningHomeTabKey) return;
      setPinningHomeTabKey(key);
      try {
        const res = await unpinHomeTab(tab.id);
        syncFromHomePinnedTabsResponse(res.tabs);
        showToast(`已取消固定「${tab.label}」`, 'info');
      } catch (err) {
        showToast(
          err instanceof ApiError ? err.message : '取消固定失败',
          'error',
        );
      } finally {
        setPinningHomeTabKey((prev) => (prev === key ? null : prev));
      }
    },
    [
      homePinnedTabsLoaded,
      pinningHomeTabKey,
      showToast,
      syncFromHomePinnedTabsResponse,
    ],
  );

  const handleMoveHomePinnedTab = React.useCallback(
    async (tabId: string, delta: -1 | 1) => {
      if (
        reorderingHomeTabs ||
        isLocalFallbackHomePinnedTabId(tabId) ||
        !homePinnedTabsLoaded
      ) {
        return;
      }
      const prevTabs = homePinnedTabsRef.current;
      if (prevTabs.some((item) => isLocalFallbackHomePinnedTabId(item.id))) {
        return;
      }
      const nextTabs = buildOptimisticMovedHomeTabs(prevTabs, tabId, delta);
      if (
        nextTabs.length === prevTabs.length &&
        nextTabs.every((item, idx) => item.id === prevTabs[idx]?.id)
      ) {
        return;
      }
      setReorderingHomeTabs(true);
      setHomePinnedTabs(nextTabs);
      try {
        const res = await reorderHomePinnedTabs(nextTabs.map((t) => t.id));
        syncFromHomePinnedTabsResponse(res.tabs);
      } catch (err) {
        setHomePinnedTabs(prevTabs);
        showToast(
          err instanceof ApiError ? err.message : '调整置顶标签顺序失败',
          'error',
        );
      } finally {
        setReorderingHomeTabs(false);
      }
    },
    [
      homePinnedTabsLoaded,
      reorderingHomeTabs,
      showToast,
      syncFromHomePinnedTabsResponse,
    ],
  );

  const matchedSavedSearch = React.useSyncExternalStore(
    savedSearchesStore.subscribe,
    () =>
      hasCurrentSearchCriteria
        ? (savedSearchesStore
            .getSnapshot()
            .items.find((item) => item.normalizedKey === currentSearchKey) ??
          null)
        : null,
    () => null,
  );

  const activeSavedSearchId = React.useMemo(
    () =>
      findActiveSavedSearchId(savedSearchesItems, {
        activeListId,
        activeTag,
        hasCurrentSearchCriteria,
        currentSearchKey,
      }),
    [
      savedSearchesItems,
      activeListId,
      activeTag,
      hasCurrentSearchCriteria,
      currentSearchKey,
    ],
  );

  const saveSearchCriteria = React.useCallback(
    async (criteria: SearchCriteria) => {
      if (!hasSearchCriteria(criteria)) return;
      setSaveSearchPending(true);
      try {
        const res = await saveSearch(criteria);
        savedSearchesStore.setItems((prev) => [
          res.savedSearch,
          ...prev.filter((item) => item.id !== res.savedSearch.id),
        ]);
        showToast(
          res.alreadySaved ? '已更新该保存的搜索' : '已保存当前搜索',
          'success',
        );
      } catch (err) {
        showToast(
          err instanceof ApiError ? err.message : '保存搜索失败，请稍后重试',
          'error',
        );
      } finally {
        setSaveSearchPending(false);
      }
    },
    [savedSearchesStore, showToast],
  );

  const handleDeleteSavedSearch = React.useCallback(
    async (item: SavedSearchItem) => {
      setDeletingSavedSearchId(item.id);
      try {
        await deleteSavedSearch(item.id);
        savedSearchesStore.setItems((prev) =>
          prev.filter((s) => s.id !== item.id),
        );
        setHomePinnedTabs((prev) =>
          removeHomePinnedTabByTarget(prev, 'saved_search', item.id),
        );
        showToast('已取消保存该搜索', 'info');
      } catch (err) {
        showToast(
          err instanceof ApiError
            ? err.message
            : '删除已保存搜索失败，请稍后重试',
          'error',
        );
      } finally {
        setDeletingSavedSearchId((prev) => (prev === item.id ? null : prev));
      }
    },
    [savedSearchesStore, showToast],
  );

  const handleToggleSaveCurrentSearch = React.useCallback(() => {
    if (!hasSearchCriteria(currentSearchCriteria)) return;
    if (!user) {
      const snapshot = { ...currentSearchCriteria };
      requireAuthThen(() => {
        void saveSearchCriteria(snapshot);
      });
      return;
    }
    if (matchedSavedSearch) {
      void handleDeleteSavedSearch(matchedSavedSearch);
      return;
    }
    void saveSearchCriteria(currentSearchCriteria);
  }, [
    currentSearchCriteria,
    user,
    requireAuthThen,
    saveSearchCriteria,
    matchedSavedSearch,
    handleDeleteSavedSearch,
  ]);

  const navigateToSearchView = React.useCallback(
    (overrides?: {
      query?: string;
      tab?: SearchTab;
      author?: string;
      since?: string;
      until?: string;
      lang?: string;
      has?: string;
      exclude?: string;
      mentions?: string;
      domain?: string;
      sort?: FeedSort;
    }) => {
      const nextQuery =
        overrides && 'query' in overrides
          ? (overrides.query ?? '')
          : activeQueryRef.current;
      const nextTab = overrides?.tab ?? searchTabRef.current ?? 'all';
      const nextAuthor =
        overrides && 'author' in overrides
          ? (overrides.author ?? '')
          : authorFilterRef.current;
      const nextSince =
        overrides && 'since' in overrides
          ? (overrides.since ?? '')
          : sinceFilterRef.current;
      const nextUntil =
        overrides && 'until' in overrides
          ? (overrides.until ?? '')
          : untilFilterRef.current;
      const nextLang =
        overrides && 'lang' in overrides
          ? (overrides.lang ?? '')
          : langFilterRef.current;
      const nextHas =
        overrides && 'has' in overrides
          ? (overrides.has ?? '')
          : hasFilterRef.current;
      const nextExclude =
        overrides && 'exclude' in overrides
          ? (overrides.exclude ?? '')
          : excludeFilterRef.current;
      const nextMentions =
        overrides && 'mentions' in overrides
          ? (overrides.mentions ?? '')
          : mentionsFilterRef.current;
      const nextDomain =
        overrides && 'domain' in overrides
          ? (overrides.domain ?? '')
          : domainFilterRef.current;
      const nextSort = overrides?.sort ?? sortRef.current;

      setPage(1);
      setActiveNav('search');
      setSearchTab(nextTab);
      setViewingUserId(null);
      setDetailPostId(null);
      setAccountMenuOpen(false);
      setActiveTag('');
      setActiveListId('');
      resetScrollPositionAndSnapshot();
      syncUrl(
        buildSearchBrowserUrl({
          query: nextQuery,
          tab: nextTab,
          author: nextAuthor,
          since: nextSince,
          until: nextUntil,
          lang: nextLang,
          has: nextHas,
          exclude: nextExclude,
          mentions: nextMentions,
          domain: nextDomain,
          sort: nextSort,
        }),
      );
    },
    [resetScrollPositionAndSnapshot, syncUrl],
  );

  const handleSelectSearchTab = React.useCallback(
    (nextTab: SearchTab) => {
      navigateToSearchView({ tab: nextTab });
    },
    [navigateToSearchView],
  );

  const handleChangeSearchSort = React.useCallback(
    (nextSort: FeedSort) => {
      setSort(nextSort);
      navigateToSearchView({ sort: nextSort });
    },
    [navigateToSearchView],
  );

  const handleApplySearchSuggestion = React.useCallback(
    (item: SearchCriteria) => {
      const nextQuery = item.query.trim();
      const nextAuthor = item.author.trim();
      const nextSince = item.since.trim();
      const nextUntil = item.until.trim();
      const nextLang = item.lang.trim();
      const nextHas = (item.has ?? '').trim();
      const nextExclude = (item.exclude ?? '').trim();
      const nextMentions = (item.mentions ?? '').trim();
      const nextDomain = (item.domain ?? '').trim();

      setActiveTag('');
      searchDraftStore.setDraft(nextQuery);
      setActiveQuery(nextQuery);
      setAuthorFilter(nextAuthor);
      setSinceFilter(nextSince);
      setUntilFilter(nextUntil);
      setLangFilter(nextLang);
      setHasFilter(nextHas);
      setExcludeFilter(nextExclude);
      setMentionsFilter(nextMentions);
      setDomainFilter(nextDomain);

      const updated = recordRecentSearch(user?.id, {
        query: nextQuery,
        author: nextAuthor,
        since: nextSince,
        until: nextUntil,
        lang: nextLang,
        has: nextHas,
        exclude: nextExclude,
        mentions: nextMentions,
        domain: nextDomain,
      });
      setRecentSearches(updated);

      const hasPostSpecificCriteria = Boolean(
        nextAuthor ||
          nextSince ||
          nextUntil ||
          nextLang ||
          nextHas ||
          nextExclude ||
          nextMentions ||
          nextDomain ||
          /(?:^|\s)(?:-?(?:from|has|mentions|domain):|(?:since|until|lang|in):|-(?:#|"|\S))/i.test(
            nextQuery,
          ),
      );
      navigateToSearchView({
        query: nextQuery,
        tab: hasPostSpecificCriteria ? 'posts' : 'all',
        author: nextAuthor,
        since: nextSince,
        until: nextUntil,
        lang: nextLang,
        has: nextHas,
        exclude: nextExclude,
        mentions: nextMentions,
        domain: nextDomain,
      });
    },
    [user?.id, navigateToSearchView, searchDraftStore],
  );

  const handleRemoveRecentSearch = React.useCallback(
    (normalizedKey: string) => {
      setRecentSearches(removeRecentSearch(user?.id, normalizedKey));
    },
    [user?.id],
  );

  const handleClearRecentSearches = React.useCallback(() => {
    setRecentSearches(clearRecentSearches(user?.id));
  }, [user?.id]);

  const handleClearActiveQueryOnEmpty = React.useCallback(() => {
    if (!activeQueryRef.current) return;
    setActiveQuery('');
    if (activeNavRef.current === 'search') {
      navigateToSearchView({ query: '' });
      return;
    }
    navigateToFeedWithReset({
      skipUrlSync: activeNavRef.current !== 'feed',
      urlOverrides: { query: '' },
    });
  }, [navigateToFeedWithReset, navigateToSearchView]);

  const handleSearchSubmit = React.useCallback(
    (nextQuery: string) => {
      const trimmed = nextQuery.trim();
      setActiveQuery(trimmed);
      const hasStructured = Boolean(
        authorFilterRef.current ||
          sinceFilterRef.current ||
          untilFilterRef.current ||
          langFilterRef.current ||
          hasFilterRef.current ||
          excludeFilterRef.current ||
          mentionsFilterRef.current ||
          domainFilterRef.current,
      );
      if (trimmed || hasStructured) {
        setRecentSearches(
          recordRecentSearch(userRef.current?.id, {
            query: trimmed,
            author: authorFilterRef.current,
            since: sinceFilterRef.current,
            until: untilFilterRef.current,
            lang: langFilterRef.current,
            has: hasFilterRef.current,
            exclude: excludeFilterRef.current,
            mentions: mentionsFilterRef.current,
            domain: domainFilterRef.current,
          }),
        );
      }
      // Preserve scoped search when browsing a specific topic or custom list on feed
      if (
        activeNavRef.current === 'feed' &&
        (activeTagRef.current || activeListIdRef.current)
      ) {
        navigateToFeedWithReset({
          switchToFeed: true,
          urlOverrides: { query: trimmed },
        });
        return;
      }
      if (!trimmed && !hasStructured) {
        navigateToFeedWithReset({
          switchToFeed: true,
          urlOverrides: { query: '' },
        });
        return;
      }
      const queryHasPostOperator = hasPostOperator(trimmed);
      const targetTab: SearchTab =
        hasStructured || queryHasPostOperator
          ? 'posts'
          : activeNavRef.current === 'search'
            ? searchTabRef.current
            : 'all';
      navigateToSearchView({
        query: trimmed,
        tab: targetTab,
      });
    },
    [navigateToFeedWithReset, navigateToSearchView],
  );

  const handleClearSearch = React.useCallback(() => {
    searchDraftStore.setDraft('');
    setActiveQuery('');
    if (activeNavRef.current === 'search') {
      const hasStructured = Boolean(
        authorFilterRef.current ||
          sinceFilterRef.current ||
          untilFilterRef.current ||
          langFilterRef.current ||
          hasFilterRef.current ||
          excludeFilterRef.current ||
          mentionsFilterRef.current ||
          domainFilterRef.current,
      );
      if (hasStructured) {
        navigateToSearchView({ query: '' });
      } else {
        navigateToFeedWithReset({
          switchToFeed: true,
          urlOverrides: { query: '' },
        });
      }
      return;
    }
    navigateToFeedWithReset({ urlOverrides: { query: '' } });
  }, [navigateToFeedWithReset, navigateToSearchView, searchDraftStore]);

  const handleClearAuthorFilter = () => {
    setAuthorFilter('');
    if (activeNavRef.current === 'search') {
      navigateToSearchView({ author: '' });
      return;
    }
    navigateToFeedWithReset({ urlOverrides: { author: '' } });
  };

  const handleClearSinceFilter = () => {
    setSinceFilter('');
    if (activeNavRef.current === 'search') {
      navigateToSearchView({ since: '' });
      return;
    }
    navigateToFeedWithReset({ urlOverrides: { since: '' } });
  };

  const handleClearUntilFilter = () => {
    setUntilFilter('');
    if (activeNavRef.current === 'search') {
      navigateToSearchView({ until: '' });
      return;
    }
    navigateToFeedWithReset({ urlOverrides: { until: '' } });
  };

  const handleClearLangFilter = () => {
    setLangFilter('');
    if (activeNavRef.current === 'search') {
      navigateToSearchView({ lang: '' });
      return;
    }
    navigateToFeedWithReset({ urlOverrides: { lang: '' } });
  };

  const handleRemoveHasFilterItem = (value: string) => {
    const target = value.trim().toLowerCase();
    const nextTokens = hasFilterRef.current
      .split(',')
      .map((item) => item.trim().toLowerCase())
      .filter((item) => Boolean(item) && item !== target);
    const nextHas = nextTokens.join(',');
    setHasFilter(nextHas);
    if (activeNavRef.current === 'search') {
      navigateToSearchView({ has: nextHas });
      return;
    }
    navigateToFeedWithReset({ urlOverrides: { has: nextHas } });
  };

  const handleClearExcludeFilter = () => {
    setExcludeFilter('');
    if (activeNavRef.current === 'search') {
      navigateToSearchView({ exclude: '' });
      return;
    }
    navigateToFeedWithReset({ urlOverrides: { exclude: '' } });
  };

  const handleClearMentionsFilter = () => {
    setMentionsFilter('');
    if (activeNavRef.current === 'search') {
      navigateToSearchView({ mentions: '' });
      return;
    }
    navigateToFeedWithReset({ urlOverrides: { mentions: '' } });
  };

  const handleClearDomainFilter = () => {
    setDomainFilter('');
    if (activeNavRef.current === 'search') {
      navigateToSearchView({ domain: '' });
      return;
    }
    navigateToFeedWithReset({ urlOverrides: { domain: '' } });
  };

  const applyStructuredFilters = React.useCallback(
    ({
      author,
      since,
      until,
      lang,
      has = '',
      exclude = '',
      mentions = '',
      domain = '',
    }: StructuredFilterValues) => {
      const nextAuthor = author.trim();
      const nextSince = since.trim();
      const nextUntil = until.trim();
      const nextLang = lang.trim();
      const nextHas = has.trim();
      const nextExclude = exclude.trim();
      const nextMentions = mentions.trim();
      const nextDomain = domain.trim();
      setAuthorFilter(nextAuthor);
      setSinceFilter(nextSince);
      setUntilFilter(nextUntil);
      setLangFilter(nextLang);
      setHasFilter(nextHas);
      setExcludeFilter(nextExclude);
      setMentionsFilter(nextMentions);
      setDomainFilter(nextDomain);
      const currentQuery = activeQueryRef.current;
      if (
        currentQuery ||
        nextAuthor ||
        nextSince ||
        nextUntil ||
        nextLang ||
        nextHas ||
        nextExclude ||
        nextMentions ||
        nextDomain
      ) {
        setRecentSearches(
          recordRecentSearch(userRef.current?.id, {
            query: currentQuery,
            author: nextAuthor,
            since: nextSince,
            until: nextUntil,
            lang: nextLang,
            has: nextHas,
            exclude: nextExclude,
            mentions: nextMentions,
            domain: nextDomain,
          }),
        );
      }
      if (activeNavRef.current === 'search') {
        navigateToSearchView({
          tab: 'posts',
          author: nextAuthor,
          since: nextSince,
          until: nextUntil,
          lang: nextLang,
          has: nextHas,
          exclude: nextExclude,
          mentions: nextMentions,
          domain: nextDomain,
        });
        return;
      }
      navigateToFeedWithReset({
        switchToFeed: true,
        urlOverrides: {
          author: nextAuthor,
          since: nextSince,
          until: nextUntil,
          lang: nextLang,
          has: nextHas,
          exclude: nextExclude,
          mentions: nextMentions,
          domain: nextDomain,
        },
      });
    },
    [navigateToFeedWithReset, navigateToSearchView],
  );

  const hasNonTagFilters = Boolean(
    activeQuery ||
      authorFilter ||
      sinceFilter ||
      untilFilter ||
      langFilter ||
      hasFilter ||
      excludeFilter ||
      mentionsFilter ||
      domainFilter,
  );
  const hasActiveFilters = Boolean(activeTag || hasNonTagFilters);
  const activePreferredLanguages = user?.preferredLanguages?.length
    ? user.preferredLanguages
    : EMPTY_PREFERRED_LANGUAGES;
  const isPreferredLanguagesActiveOnHomeFeed = Boolean(
    user &&
      !activeListId &&
      !hasActiveFilters &&
      activePreferredLanguages.length > 0,
  );
  const handleViewAllLanguagesTemporarily = React.useCallback(() => {
    setLangFilter('all');
    navigateToFeedWithReset({
      switchToFeed: true,
      urlOverrides: { lang: 'all' },
    });
  }, [navigateToFeedWithReset]);
  const handleOpenLanguageSettings = React.useCallback(() => {
    navigateToPath('/settings/feed');
  }, []);

  const handleSelectTagFromAnyView = React.useCallback(
    (tag: string) => {
      if (activeNavRef.current !== 'feed') {
        selectTopicTag(tag);
        return;
      }
      const nextTag = activeTagRef.current === tag ? '' : tag;
      selectTopicTag(nextTag);
    },
    [selectTopicTag],
  );

  const handleOpenCompose = () => {
    if (!user) {
      requireAuthThen(() => setComposeOpen(true));
      return;
    }
    setComposeOpen(true);
  };

  const handlePostCreated = (newPost: PostItem) => {
    prependPost(newPost, true);
    syncNewPostsBaseline(newPost);
    if (newPost.quotedPost?.id) {
      const targetId = newPost.quotedPost.id;
      const existingInFeed = posts.find((p) => p.id === targetId);
      const baseCount =
        existingInFeed?.quotesCount ??
        (quotingPost?.id === targetId ? quotingPost.quotesCount : undefined) ??
        0;
      const nextQuotesCount = baseCount + 1;
      setPosts((prev) =>
        patchPostInList(prev, targetId, { quotesCount: nextQuotesCount }),
      );
      emitPostSync(targetId, { quotesCount: nextQuotesCount });
      showToast('已发布引用转发', 'success');
    }
    setQuotingPost(null);
    setProfileRefreshKey((k) => k + 1);
    setDiscoverRefreshKey((k) => k + 1);
  };

  const {
    handleToggleLike,
    handleToggleBookmark,
    handleToggleRepost,
    handlePostShared: handlePostSharedCount,
  } = usePostActions({
    currentUser: user,
    onRequireAuth: requireAuthThen,
    onActionError: showErrorToast,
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
      const patch = {
        likedByMe: res.liked,
        likesCount: res.likesCount,
      };
      setPosts((prev) => patchPostInList(prev, postId, patch));
      emitPostSync(postId, patch);
    },
    onBookmarkToggled: (postId, res) => {
      const patch = {
        bookmarkedByMe: res.bookmarked,
        bookmarksCount: res.bookmarksCount,
      };
      setPosts((prev) => patchPostInList(prev, postId, patch));
      emitPostSync(postId, patch);
    },
    onRepostToggled: (postId, res) => {
      const patch = {
        repostedByMe: res.reposted,
        repostsCount: res.repostsCount,
        quotesCount: res.quotesCount,
      };
      setPosts((prev) => patchPostInList(prev, postId, patch));
      emitPostSync(postId, patch);
      setProfileRefreshKey((k) => k + 1);
      showToast(res.reposted ? '已转发到主页' : '已取消转发');
    },
    onPostShared: (postId, sharesCount) => {
      setPosts((prev) => patchPostInList(prev, postId, { sharesCount }));
      setShareSync((prev) => ({
        postId,
        sharesCount,
        seq: (prev?.seq ?? 0) + 1,
      }));
      emitPostSync(postId, { sharesCount });
    },
  });

  React.useEffect(() => {
    setFocusedPostId((prev) => {
      if (!prev) return null;
      return posts.some((post) => post.id === prev) ? prev : null;
    });
  }, [posts]);

  const scrollFocusedPostIntoView = React.useCallback((postId: string) => {
    const escapedId =
      typeof CSS !== 'undefined' && typeof CSS.escape === 'function'
        ? CSS.escape(postId)
        : postId.replace(/["\\]/g, '\\$&');
    const el = document.querySelector<HTMLElement>(
      `[data-post-id="${escapedId}"]`,
    );
    if (!el) return;
    const prefersReducedMotion = isReduceMotionEnabled();
    el.scrollIntoView({
      block: 'nearest',
      behavior: prefersReducedMotion ? 'auto' : 'smooth',
    });
  }, []);

  const focusVisibleSearchInput = React.useCallback((): boolean => {
    const candidates = [
      desktopSearchInputRef.current,
      mobileSearchInputRef.current,
    ];
    for (const input of candidates) {
      if (input && input.offsetParent !== null) {
        input.focus();
        input.select();
        return true;
      }
    }
    return false;
  }, []);

  const openGlobalSearchModal = React.useCallback(() => {
    const activeEl =
      typeof document !== 'undefined' &&
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    setGlobalSearchRestoreFocusTarget(activeEl);
    setGlobalSearchOpen(true);
  }, []);

  const handleRequestReplyPost = React.useCallback(
    (post: PostItem) => {
      const currentUserId = userRef.current?.id ?? null;
      const isReplyRestricted = (() => {
        if (post.canReply === false) return true;
        if (post.canReply === true) return false;
        const policy = post.replyPolicy;
        if (!policy || policy === 'everyone') return false;
        if (currentUserId && currentUserId === post.author.id) return false;
        if (policy === 'mentioned') {
          return !(
            currentUserId &&
            post.mentions?.some((m) => m.userId === currentUserId)
          );
        }
        return true;
      })();

      if (isReplyRestricted) {
        openPostDetail(post.id);
        return;
      }
      if (!userRef.current) {
        requireAuthThen(() => {
          setReplyingPost(post);
        }, AUTH_PROMPT_CONTEXTS.comment);
        return;
      }
      setReplyingPost(post);
    },
    [openPostDetail, requireAuthThen],
  );

  const handleQuickReplyOptimisticStart = React.useCallback(
    (post: PostItem): number => {
      const currentPost = postsRef.current.find((p) => p.id === post.id);
      const previousCount = currentPost?.commentsCount ?? post.commentsCount;
      const nextCount = previousCount + 1;
      setPosts((prev) =>
        patchPostInList(prev, post.id, { commentsCount: nextCount }),
      );
      emitPostSync(post.id, { commentsCount: nextCount });
      return previousCount;
    },
    [emitPostSync, setPosts],
  );

  const handleQuickReplyOptimisticRollback = React.useCallback(
    (postId: string, previousCount: number) => {
      setPosts((prev) =>
        patchPostInList(prev, postId, { commentsCount: previousCount }),
      );
      emitPostSync(postId, { commentsCount: previousCount });
    },
    [emitPostSync, setPosts],
  );

  const handleQuickReplySucceeded = React.useCallback(
    (_post: PostItem) => {
      showToast('回复已发布');
    },
    [showToast],
  );

  useGlobalKeyboardShortcuts({
    isFeedActive: activeNav === 'feed',
    isPostDetailActive: activeNav === 'post' && Boolean(detailPostId),
    hasFocusedPost: Boolean(focusedPostId),
    onNavigateNext: () => {
      if (posts.length === 0) return;
      const currentIdx = focusedPostId
        ? posts.findIndex((p) => p.id === focusedPostId)
        : -1;
      const nextIdx =
        currentIdx < 0 ? 0 : Math.min(currentIdx + 1, posts.length - 1);
      const nextPost = posts[nextIdx];
      if (!nextPost) return;
      setFocusedPostId(nextPost.id);
      scrollFocusedPostIntoView(nextPost.id);
    },
    onNavigatePrev: () => {
      if (posts.length === 0 || !focusedPostId) return;
      const currentIdx = posts.findIndex((p) => p.id === focusedPostId);
      if (currentIdx <= 0) return;
      const prevPost = posts[currentIdx - 1];
      if (!prevPost) return;
      setFocusedPostId(prevPost.id);
      scrollFocusedPostIntoView(prevPost.id);
    },
    onOpenFocusedPost: () => {
      if (!focusedPostId) return;
      openPostDetail(focusedPostId);
    },
    onToggleLikeFocusedPost: () => {
      if (!focusedPostId) return;
      void handleToggleLike(focusedPostId);
    },
    onReplyFocusedPost: () => {
      if (!focusedPostId) return;
      const targetPost = posts.find((p) => p.id === focusedPostId);
      if (!targetPost) {
        openPostDetail(focusedPostId, { focusReply: true });
        return;
      }
      handleRequestReplyPost(targetPost);
    },
    onFocusDetailReply: () => {
      if (!user) {
        requireAuthThen(() => setDetailInitialFocusReply(true));
        return;
      }
      setDetailInitialFocusReply(true);
    },
    onOpenCompose: () => {
      setQuotingPost(null);
      handleOpenCompose();
    },
    onFocusSearch: () => {
      if (!focusVisibleSearchInput()) {
        openGlobalSearchModal();
      }
    },
    onToggleShortcutsHelp: () => {
      setShortcutsHelpOpen((prev) => !prev);
    },
  });

  const handleRequestQuotePost = React.useCallback(
    (post: PostItem) => {
      if (!userRef.current) {
        requireAuthThen(() => {
          setQuotingPost(post);
          setComposeOpen(true);
        });
        return;
      }
      setQuotingPost(post);
      setComposeOpen(true);
    },
    [requireAuthThen],
  );

  const handleRequestShareViaDm = React.useCallback(
    (post: PostItem) => {
      if (!userRef.current) {
        requireAuthThen(() => setShareDmPost(post));
        return;
      }
      setShareDmPost(post);
    },
    [requireAuthThen],
  );

  const handlePollUpdated = React.useCallback(
    (postId: string, updatedPoll: PollSummary) => {
      const patch: PostSyncPatch = {
        poll: updatedPoll,
      };
      setPosts((prev) => patchPostInList(prev, postId, patch));
      emitPostSync(postId, patch);
    },
    [setPosts, emitPostSync],
  );

  const handleProfilePinChanged = React.useCallback(
    (
      postId: string,
      pinned: boolean,
      authorId: string,
      pinnedPostIds?: string[],
    ) => {
      if (authorId === userRef.current?.id && Array.isArray(pinnedPostIds)) {
        syncMyPinnedPostIds(pinnedPostIds);
      }
      const patch: PostSyncPatch = { isPinned: pinned };
      const pinContext: PostSyncPinContext = {
        authorId,
        pinnedPostIds,
        pinnedPostId: pinnedPostIds
          ? (pinnedPostIds[0] ?? null)
          : pinned
            ? postId
            : null,
      };
      setPosts((prev) => applyPostSyncToList(prev, postId, patch, pinContext));
      emitPostSync(postId, patch, pinContext);
    },
    [setPosts, emitPostSync, syncMyPinnedPostIds],
  );

  const pinningPostRef = React.useRef(false);
  const handleTogglePin = React.useCallback(
    async (targetPost: PostItem) => {
      const activeUser = userRef.current;
      if (
        !activeUser ||
        activeUser.id !== targetPost.author.id ||
        pinningPostRef.current
      ) {
        return;
      }
      const nextPinned = !targetPost.isPinned;
      if (
        nextPinned &&
        isPinnedQuotaFull(myPinnedPostIdsRef.current.length, MAX_PINNED_POSTS)
      ) {
        showToast(formatPinnedQuotaFullMessage(MAX_PINNED_POSTS), 'error');
        return;
      }
      pinningPostRef.current = true;
      try {
        const res = nextPinned
          ? await pinMyPost(targetPost.id)
          : await unpinMyPost(targetPost.id);
        handleProfilePinChanged(
          targetPost.id,
          nextPinned,
          targetPost.author.id,
          res.pinnedPostIds,
        );
        showToast(nextPinned ? '已置顶到个人主页' : '已取消置顶');
      } catch (err) {
        showToast(
          err instanceof ApiError ? err.message : '置顶操作失败，请稍后重试',
          'error',
        );
      } finally {
        pinningPostRef.current = false;
      }
    },
    [handleProfilePinChanged, showToast],
  );

  const { toggleMuteThread: handleToggleMuteThread } = useThreadMuteToggle({
    currentUser: user,
    requireAuthThen,
    onToast: showToast,
    onSuccess: (res, nextMuted) => {
      setPosts((prev) =>
        applyThreadMuteStateToPosts(prev, res.rootPostId, nextMuted),
      );
      setNotificationsUnread(res.unreadCount);
    },
  });

  const handleHidePost = React.useCallback(
    async (post: PostItem) => {
      if (!userRef.current) {
        requireAuthThen(() => {
          void handleHidePost(post);
        }, AUTH_PROMPT_CONTEXTS.safetyAction);
        return;
      }
      if (userRef.current.id === post.author.id) {
        return;
      }
      setHiddenPostIds((prev) => {
        if (prev.has(post.id)) return prev;
        const next = new Set(prev);
        next.add(post.id);
        return next;
      });
      setPendingHidePostIds((prev) => {
        const next = new Set(prev);
        next.add(post.id);
        return next;
      });
      try {
        await hidePost(post.id);
        emitSafetySync({
          userId: '',
          action: 'post_hide',
          postId: post.id,
        });
      } catch (err) {
        setHiddenPostIds((prev) => {
          if (!prev.has(post.id)) return prev;
          const next = new Set(prev);
          next.delete(post.id);
          return next;
        });
        showToast(
          err instanceof ApiError ? err.message : '隐藏动态失败，请稍后重试',
          'error',
        );
      } finally {
        setPendingHidePostIds((prev) => {
          if (!prev.has(post.id)) return prev;
          const next = new Set(prev);
          next.delete(post.id);
          return next;
        });
      }
    },
    [requireAuthThen, showToast],
  );

  const handleUnhidePost = React.useCallback(
    async (post: PostItem) => {
      if (!userRef.current) {
        requireAuthThen(() => {
          void handleUnhidePost(post);
        }, AUTH_PROMPT_CONTEXTS.safetyAction);
        return;
      }
      setHiddenPostIds((prev) => {
        if (!prev.has(post.id)) return prev;
        const next = new Set(prev);
        next.delete(post.id);
        return next;
      });
      setPendingHidePostIds((prev) => {
        const next = new Set(prev);
        next.add(post.id);
        return next;
      });
      try {
        await unhidePost(post.id);
        emitSafetySync({
          userId: '',
          action: 'post_unhide',
          postId: post.id,
        });
      } catch (err) {
        setHiddenPostIds((prev) => {
          if (prev.has(post.id)) return prev;
          const next = new Set(prev);
          next.add(post.id);
          return next;
        });
        showToast(
          err instanceof ApiError ? err.message : '取消隐藏失败，请稍后重试',
          'error',
        );
      } finally {
        setPendingHidePostIds((prev) => {
          if (!prev.has(post.id)) return prev;
          const next = new Set(prev);
          next.delete(post.id);
          return next;
        });
      }
    },
    [requireAuthThen, showToast],
  );

  const handleMuteAuthor = React.useCallback(
    (author: PostItem['author']) => {
      const openMute = () =>
        setFeedMuteTarget({
          userId: author.id,
          nickname: author.nickname,
        });
      if (!userRef.current) {
        requireAuthThen(openMute);
        return;
      }
      openMute();
    },
    [requireAuthThen],
  );

  const handleAddAuthorToList = React.useCallback(
    (author: PostItem['author']) => {
      if (!userRef.current) return;
      setAddToListTarget({
        id: author.id,
        nickname: author.nickname,
      });
    },
    [],
  );

  const handleBlockAuthor = React.useCallback(
    (author: PostItem['author']) => {
      const openBlock = () => {
        setFeedBlockTarget({
          userId: author.id,
          nickname: author.nickname,
        });
      };
      if (!userRef.current) {
        requireAuthThen(openBlock);
        return;
      }
      openBlock();
    },
    [requireAuthThen],
  );

  const handleReportPost = React.useCallback(
    (targetPost: PostItem) => {
      const openReport = () =>
        setFeedReportTarget({
          targetType: 'post',
          targetId: targetPost.id,
          targetAuthorId: targetPost.author.id,
          targetAuthorNickname: targetPost.author.nickname,
          targetAuthorIsOfficial: targetPost.author.isOfficial,
          previewText: targetPost.content,
        });
      if (!userRef.current) {
        requireAuthThen(openReport);
        return;
      }
      openReport();
    },
    [requireAuthThen],
  );

  const handleEditPost = React.useCallback((targetPost: PostItem) => {
    setEditingPost(targetPost);
  }, []);

  const handleDeleteAndRedraftPost = React.useCallback(
    (targetPost: PostItem) => {
      setRedraftingPost(targetPost);
    },
    [],
  );

  const handleDeletePost = React.useCallback((targetPost: PostItem) => {
    setDeletingPost(targetPost);
  }, []);

  const handleViewHistory = React.useCallback((targetPost: PostItem) => {
    setHistoryPostId(targetPost.id);
  }, []);

  const handlePostBookmarkChanged = React.useCallback(
    (postId: string, bookmarked: boolean, bookmarksCount: number) => {
      const patch = {
        bookmarkedByMe: bookmarked,
        bookmarksCount,
      };
      setPosts((prev) => patchPostInList(prev, postId, patch));
      emitPostSync(postId, patch);
    },
    [setPosts, emitPostSync],
  );

  const handleManageBookmarkCollections = React.useCallback(
    (targetPost: PostItem, e?: React.MouseEvent) => {
      e?.stopPropagation();
      const openPicker = () => {
        setBookmarkCollectionTarget({
          postId: targetPost.id,
          postPreview: targetPost.content,
        });
      };
      if (!userRef.current) {
        requireAuthThen(openPicker);
        return;
      }
      openPicker();
    },
    [requireAuthThen],
  );

  const handleBookmarkCollectionMembershipChanged = React.useCallback(
    (
      postId: string,
      _collectionIds: string[],
      autoBookmarked?: boolean,
      bookmarksCount?: number,
    ) => {
      if (autoBookmarked && bookmarksCount !== undefined) {
        handlePostBookmarkChanged(postId, true, bookmarksCount);
      }
      setBookmarksRefreshKey((k) => k + 1);
    },
    [handlePostBookmarkChanged],
  );

  const handlePostLikeChanged = React.useCallback(
    (postId: string, liked: boolean, likesCount: number) => {
      const patch = {
        likedByMe: liked,
        likesCount,
      };
      setPosts((prev) => patchPostInList(prev, postId, patch));
      emitPostSync(postId, patch);
    },
    [setPosts, emitPostSync],
  );

  const handlePostRepostChanged = React.useCallback(
    (
      postId: string,
      reposted: boolean,
      repostsCount: number,
      quotesCount: number,
    ) => {
      const patch = {
        repostedByMe: reposted,
        repostsCount,
        quotesCount,
      };
      setPosts((prev) => patchPostInList(prev, postId, patch));
      emitPostSync(postId, patch);
      setProfileRefreshKey((k) => k + 1);
    },
    [setPosts, emitPostSync],
  );

  const syncUpdatedPost = React.useCallback(
    (
      updated: PostItem,
      options?: {
        includeEngagement?: boolean;
        pinChanged?: boolean;
        pinnedPostIds?: string[];
        refreshDiscover?: boolean;
        toastMessage?: string;
      },
    ) => {
      const pinContext: PostSyncPinContext | undefined = options?.pinChanged
        ? {
            authorId: updated.author.id,
            pinnedPostIds: options.pinnedPostIds,
            pinnedPostId: options.pinnedPostIds
              ? (options.pinnedPostIds[0] ?? null)
              : updated.isPinned
                ? updated.id
                : null,
          }
        : undefined;
      if (
        options?.pinChanged &&
        updated.author.id === userRef.current?.id &&
        Array.isArray(options.pinnedPostIds)
      ) {
        syncMyPinnedPostIds(options.pinnedPostIds);
      }
      setPosts((prev) => {
        const withUpdated = prev.map((p) =>
          p.id === updated.id ? updated : p,
        );
        return pinContext
          ? applyPostSyncToList(
              withUpdated,
              updated.id,
              { isPinned: updated.isPinned },
              pinContext,
            )
          : withUpdated;
      });
      const patch: PostSyncPatch = {
        content: updated.content,
        contentTruncated: updated.contentTruncated,
        primaryPreviewUrl: updated.primaryPreviewUrl,
        imageUrl: updated.images?.[0]?.url || updated.imageUrl || '',
        images: updated.images,
        tags: updated.tags,
        mentions: updated.mentions,
        contentWarning: updated.contentWarning,
        selfLabels: updated.selfLabels,
        isSensitive: updated.isSensitive,
        hideLinkPreview: updated.hideLinkPreview,
        poll: updated.poll,
        isPinned: updated.isPinned,
        replyPolicy: updated.replyPolicy,
        replyRules: updated.replyRules,
        quotePolicy: updated.quotePolicy,
        canQuote: updated.canQuote,
        quoteDisabledReason: updated.quoteDisabledReason,
        updatedAt: updated.updatedAt,
        editedAt: updated.editedAt,
      };
      if (options?.includeEngagement) {
        patch.viewsCount = updated.viewsCount;
        patch.likesCount = updated.likesCount;
        patch.likedByMe = updated.likedByMe;
        patch.bookmarksCount = updated.bookmarksCount;
        patch.bookmarkedByMe = updated.bookmarkedByMe;
        patch.commentsCount = updated.commentsCount;
        patch.sharesCount = updated.sharesCount;
        patch.repostsCount = updated.repostsCount;
        patch.quotesCount = updated.quotesCount;
        patch.repostedByMe = updated.repostedByMe;
        patch.feedbackTicket = updated.feedbackTicket;
      }
      emitPostSync(updated.id, patch, pinContext);
      if (options?.refreshDiscover) {
        setDiscoverRefreshKey((k) => k + 1);
      }
      if (options?.toastMessage) {
        showToast(options.toastMessage);
      }
    },
    [setPosts, emitPostSync, showToast, syncMyPinnedPostIds],
  );

  const restoringQuotesRef = React.useRef<Set<string>>(new Set());

  const handleRestoreQuote = React.useCallback(
    async (quotedPostId: string, quotingPostId: string) => {
      if (!user) {
        requireAuthThen();
        return;
      }
      const key = `${quotedPostId}:${quotingPostId}`;
      if (restoringQuotesRef.current.has(key)) {
        return;
      }
      restoringQuotesRef.current.add(key);
      try {
        const res = await restoreQuote(quotedPostId, quotingPostId);
        if (res.quotedPost) {
          setPosts((prev) =>
            patchPostInList(prev, quotingPostId, {
              quotedPost: res.quotedPost,
            }),
          );
          emitPostSync(quotingPostId, { quotedPost: res.quotedPost });
        }
        showToast('已恢复引用', 'success');
      } catch (err) {
        showToast(
          err instanceof ApiError ? err.message : '恢复引用失败，请稍后重试',
          'error',
        );
      } finally {
        restoringQuotesRef.current.delete(key);
      }
    },
    [user, requireAuthThen, setPosts, emitPostSync, showToast],
  );

  const handleDetachQuote = React.useCallback(
    async (quotedPostId: string, quotingPostId: string) => {
      if (!user) {
        requireAuthThen();
        return;
      }
      try {
        await detachQuote(quotedPostId, quotingPostId);
        const detachedSummary: QuotedPostSummary = {
          id: quotedPostId,
          unavailable: true,
          detached: true,
          canRestore: true,
          content: '',
          imageUrl: '',
          images: [],
          tags: [],
          author: null,
          createdAt: null,
          editedAt: null,
        };
        setPosts((prev) =>
          patchPostInList(prev, quotingPostId, { quotedPost: detachedSummary }),
        );
        emitPostSync(quotingPostId, { quotedPost: detachedSummary });
        showToast('已解除引用', {
          duration: 5000,
          action: {
            label: '撤销',
            onClick: () => handleRestoreQuote(quotedPostId, quotingPostId),
          },
        });
      } catch (err) {
        showToast(
          err instanceof ApiError ? err.message : '解除引用失败，请稍后重试',
          'error',
        );
      }
    },
    [
      user,
      requireAuthThen,
      setPosts,
      emitPostSync,
      showToast,
      handleRestoreQuote,
    ],
  );

  const handleQuoteDetachedChange = React.useCallback(
    (quotingPostId: string, quotedPost: QuotedPostSummary) => {
      setPosts((prev) => patchPostInList(prev, quotingPostId, { quotedPost }));
      emitPostSync(quotingPostId, { quotedPost });
    },
    [setPosts, emitPostSync],
  );

  const applyAccountTransition = (
    nextUser: UserProfile | null,
    nextAccounts?: AccountSummary[],
    previousUserId?: string,
  ) => {
    const seq = ++userHydrationSeqRef.current;
    userRef.current = nextUser;
    setUserHoverCardViewer(nextUser?.id ?? null);
    syncActiveDisplayPreferencesUser(nextUser);
    syncActiveAccessibilityPreferencesUser(nextUser);
    setUser(nextUser);
    accountsReqSeqRef.current += 1;
    setAccountsError(null);
    setAccountsLoading(false);
    if (!nextUser) {
      accountsLoadedUserIdRef.current = null;
      accountsInFlightUserIdRef.current = null;
      setAccounts([]);
    } else if (nextAccounts !== undefined) {
      accountsLoadedUserIdRef.current = nextUser.id;
      accountsInFlightUserIdRef.current = null;
      setAccounts(nextAccounts);
    } else {
      accountsLoadedUserIdRef.current = null;
      accountsInFlightUserIdRef.current = null;
      if (nextUser.id !== previousUserId) {
        setAccounts([]);
      }
      void refreshAccounts();
    }
    setMessagePeerId(null);
    if (nextUser?.id !== previousUserId) {
      userListsLoadedUserIdRef.current = null;
      userListsInFlightUserIdRef.current = null;
      homePinnedTabsLoadedUserIdRef.current = null;
      homePinnedTabsInFlightUserIdRef.current = null;
      savedSearchesLoadedUserIdRef.current = null;
      savedSearchesInFlightUserIdRef.current = null;
      setMessagesUnread(0);
      setNotificationsUnread(0);
      setUserLists([]);
      setSubscribedLists([]);
      setHomePinnedTabs([]);
      setHomePinnedTabsLoaded(false);
      setHomePinnedTabsLoading(false);
      setHomePinnedTabsError(null);
      savedSearchesStore.reset();
    }
    const shouldClearActiveList =
      !nextUser || (Boolean(previousUserId) && nextUser.id !== previousUserId);
    if (shouldClearActiveList) {
      setListMenuOpen(false);
      setListsManagerOpen(false);
      setListsManagerInitialId(null);
      setAddToListTarget(null);
      setBookmarkCollectionTarget(null);
      if (activeListIdRef.current) {
        activeListIdRef.current = '';
        setActiveListId('');
        setPage(1);
        resetScrollPositionAndSnapshot();
        if (activeNav === 'feed') {
          syncUrl(
            buildFeedBrowserUrl({
              tag: activeTag,
              sort,
              query: activeQuery,
              author: authorFilter,
              since: sinceFilter,
              until: untilFilter,
              lang: langFilter,
              has: hasFilter,
              exclude: excludeFilter,
              mentions: mentionsFilter,
              domain: domainFilter,
            }),
          );
        }
      }
    }
    void hydrateAuthenticatedUserData(nextUser, seq);
    setAuthRevision((r) => r + 1);
    setDiscoverRefreshKey((k) => k + 1);
    setProfileRefreshKey((k) => k + 1);
    setBookmarksRefreshKey((k) => k + 1);

    if (!nextUser) {
      if (
        activeNav === 'messages' ||
        activeNav === 'notifications' ||
        (activeNav === 'profile' &&
          (viewingUserId === 'me' || viewingUserId === previousUserId))
      ) {
        goFeed();
      }
    } else if (
      activeNav === 'profile' &&
      (viewingUserId === 'me' || viewingUserId === previousUserId)
    ) {
      setViewingUserId(nextUser.id);
      syncUrl('/profile');
    }
  };

  const handleSwitchAccount = async (targetUserId: string) => {
    setAccountMenuOpen(false);
    setMobileAccountOpen(false);
    if (!user || targetUserId === user.id) return;
    setSwitchingAccountId(targetUserId);
    const previousUserId = user.id;
    try {
      realtimeClient.disconnect();
      const res = await switchAccount(targetUserId);
      applyAccountTransition(res.user, res.accounts, previousUserId);
      showToast(`已切换至账号：${res.user.nickname}`, 'success');
    } catch (err) {
      showToast(
        err instanceof ApiError ? err.message : '切换账号失败',
        'error',
      );
      loadUser();
    } finally {
      setSwitchingAccountId(null);
    }
  };

  const handleLogout = async (options?: { userId?: string; all?: boolean }) => {
    setAccountMenuOpen(false);
    setMobileAccountOpen(false);
    const previousUserId = user?.id;
    realtimeClient.disconnect();
    // Unsubscribe current browser push endpoint before invalidating session
    // when logging out the active account (or all accounts) to avoid cross-account leakage.
    if (!options?.userId || options.userId === previousUserId || options.all) {
      try {
        const { cleanupPushSubscriptionOnLogout } = await import(
          '@/lib/webPush'
        );
        await cleanupPushSubscriptionOnLogout();
      } catch {
        // Best-effort cleanup; never block logout
      }
    }
    try {
      const res = await logout(options);
      applyAccountTransition(res.activeUser, res.accounts, previousUserId);
      if (res.activeUser) {
        showToast(`已切换至剩余账号：${res.activeUser.nickname}`);
      }
    } catch {
      applyAccountTransition(null, [], previousUserId);
    }
  };

  const resolvedProfileId =
    viewingUserId === 'me' ? (user?.id ?? null) : viewingUserId;

  const goMessagesRef = React.useRef(goMessages);
  goMessagesRef.current = goMessages;

  const handleOpenEditProfile = React.useCallback(() => {
    setProfileOpen(true);
  }, []);

  const handleOpenSafetyLists = React.useCallback(
    (tab: SafetyListsTab = 'blocks') => {
      setSafetyListsTab(tab);
      setSafetyListsOpen(true);
    },
    [],
  );

  const handleOpenAccountSecurity = React.useCallback(
    (tab: AccountSecurityTab = 'sessions') => {
      setAccountSecurityTab(tab);
      setAccountSecurityOpen(true);
    },
    [],
  );

  const handleOpenDataExport = React.useCallback(() => {
    setDataExportOpen(true);
  }, []);

  const handleProfileStartMessage = React.useCallback((peerId: string) => {
    goMessagesRef.current(peerId);
  }, []);

  const handleProfileUserListsChanged = React.useCallback(() => {
    void loadUserLists();
    if (activeListIdRef.current) {
      feedLoadedKeyRef.current = null;
    }
  }, [loadUserLists]);

  const handleProfileCurrentUserUpdated = React.useCallback(
    (updated: UserProfile) => {
      setUser(updated);
      setProfileRefreshKey((k) => k + 1);
      setAuthRevision((r) => r + 1);
    },
    [],
  );

  const handleProfileLoaded = React.useCallback(
    (loadedProfile: PublicUserProfile | null, loadErr: string | null) => {
      if (loadedProfile?.isSelf && Array.isArray(loadedProfile.pinnedPostIds)) {
        syncMyPinnedPostIds(loadedProfile.pinnedPostIds);
      }
      if (!resolvedProfileId) return;
      setViewingProfileMeta({
        userId: resolvedProfileId,
        nickname: loadedProfile?.nickname ?? null,
        bio: loadedProfile?.bio,
        followersCount: loadedProfile?.followersCount,
        notFound: Boolean(!loadedProfile && loadErr),
        isPrivate: Boolean(loadedProfile?.isPrivate),
        noindex: Boolean(
          loadedProfile?.noindex ||
            loadedProfile?.hideFromLoggedOut ||
            loadedProfile?.restrictedForLoggedOut,
        ),
        restrictedForLoggedOut: Boolean(loadedProfile?.restrictedForLoggedOut),
        links: loadedProfile?.links,
        postsCount: loadedProfile?.postsCount,
      });
    },
    [resolvedProfileId, syncMyPinnedPostIds],
  );

  const isFeedMounted =
    activeNav === 'feed' ||
    (activeNav === 'post' && returnRoute.view === 'feed');
  const isProfileMounted =
    activeNav === 'profile' ||
    (activeNav === 'post' && returnRoute.view === 'profile');
  const isBookmarksMounted =
    activeNav === 'bookmarks' ||
    (activeNav === 'post' && returnRoute.view === 'bookmarks');
  const isDiscoverSidebarMounted =
    isDesktopDiscoverViewport &&
    (activeNav === 'feed' ||
      activeNav === 'search' ||
      (activeNav === 'post' &&
        (returnRoute.view === 'feed' || returnRoute.view === 'search')));

  const nextPageHref = React.useMemo(
    () =>
      buildFeedNextPageHref({
        activeNav,
        activeTag,
        listId: activeListId,
        sort,
        query: activeQuery,
        author: authorFilter,
        since: sinceFilter,
        until: untilFilter,
        lang: langFilter,
        has: hasFilter,
        exclude: excludeFilter,
        mentions: mentionsFilter,
        domain: domainFilter,
        hasMore,
        baseOffset,
        loadedCount: posts.length,
        pageSize: FEED_PAGE_SIZE,
      }),
    [
      activeNav,
      activeListId,
      sort,
      activeQuery,
      authorFilter,
      sinceFilter,
      untilFilter,
      langFilter,
      hasFilter,
      excludeFilter,
      mentionsFilter,
      domainFilter,
      hasMore,
      baseOffset,
      posts.length,
      activeTag,
    ],
  );

  const isWheelForwardingEnabled =
    isDesktopShellViewport && activeNav !== 'messages';

  // On desktop three-column layout (md+), forward vertical wheel events from
  // outer margins, column gaps, and non-scrollable/at-boundary sidebars to the
  // center <main> scroll container without attaching any non-passive wheel
  // listener to <main> or its ancestors.
  React.useEffect(() => {
    if (!isWheelForwardingEnabled) return;

    const targets = [
      leftMarginRef.current,
      rightMarginRef.current,
      leftAsideRef.current,
      isDiscoverSidebarMounted ? rightSidebarRef.current : null,
    ].filter((el): el is HTMLElement => el !== null);

    if (targets.length === 0) return;

    const handleWheel = (event: WheelEvent) => {
      forwardCommunityWheelEvent(event, mainRef.current);
    };

    for (const target of targets) {
      target.addEventListener('wheel', handleWheel, { passive: false });
    }
    return () => {
      for (const target of targets) {
        target.removeEventListener('wheel', handleWheel);
      }
    };
  }, [isWheelForwardingEnabled, isDiscoverSidebarMounted]);

  React.useEffect(() => {
    if (activeNav !== 'messages' || !user) {
      setHasActiveMessagePeer(false);
    }
  }, [activeNav, user]);

  const isMobileImmersiveChat =
    activeNav === 'messages' && Boolean(user) && hasActiveMessagePeer;

  const handleDiscoverFollowChanged = React.useCallback(() => {
    if (activeNav === 'feed' && sort === 'following') {
      feedLoadedKeyRef.current = null;
      void loadPosts();
    }
  }, [activeNav, sort, loadPosts]);

  const handleReloadFollowedTopics = React.useCallback(() => {
    void reloadFollowedTopics();
  }, [reloadFollowedTopics]);

  const handleToggleTopicFollow = React.useCallback(
    (
      tag: string,
      opts?: {
        postsCount?: number;
        heatScore?: number;
        forceFollowing?: boolean;
      },
    ) => {
      void toggleTopicFollow(tag, opts);
    },
    [toggleTopicFollow],
  );

  const handleOpenTopicsIndexRoot = React.useCallback(() => {
    goTopicsIndex(1);
  }, [goTopicsIndex]);

  const handleOpenShortcutsHelp = React.useCallback(() => {
    setShortcutsHelpOpen(true);
  }, []);

  const handleGoMessagesRoot = React.useCallback(() => {
    goMessages();
  }, [goMessages]);

  const handleSelectSuggestedUser = React.useCallback(
    (suggestedUser: { id: string }) => {
      goUserProfile(suggestedUser.id);
    },
    [goUserProfile],
  );

  const handleSearchListSubscriptionChanged = React.useCallback(
    (list: UserListItem, subscribed: boolean) => {
      setSubscribedLists((prev) =>
        subscribed
          ? prev.some((item) => item.id === list.id)
            ? prev
            : [{ ...list, isSubscribed: true }, ...prev]
          : prev.filter((item) => item.id !== list.id),
      );
    },
    [],
  );

  const isAuthenticated = Boolean(user);
  const isCurrentSearchSaved = Boolean(matchedSavedSearch);
  const saveCurrentSearchPending =
    saveSearchPending ||
    Boolean(
      matchedSavedSearch && deletingSavedSearchId === matchedSavedSearch.id,
    );

  const mobileSearchBoxProps = React.useMemo<
    Omit<FeedSearchBoxProps, 'variant' | 'className'>
  >(
    () => ({
      draftStore: searchDraftStore,
      inputRef: mobileSearchInputRef,
      activeQuery,
      authorFilter,
      sinceFilter,
      untilFilter,
      langFilter,
      hasFilter,
      excludeFilter,
      mentionsFilter,
      domainFilter,
      isAuthenticated,
      savedSearchesStore,
      onOpenSuggestions: ensureSavedSearchesLoaded,
      onRetrySavedSearches: loadSavedSearches,
      recentSearches,
      onSelectSavedSearch: handleApplySearchSuggestion,
      onDeleteSavedSearch: handleDeleteSavedSearch,
      deletingSavedSearchId,
      isSavedSearchPinnedToHome,
      isSavedSearchPinPending,
      onTogglePinSavedSearchToHome: handleTogglePinSavedSearchToHome,
      onSelectRecentSearch: handleApplySearchSuggestion,
      onRemoveRecentSearch: handleRemoveRecentSearch,
      onClearRecentSearches: handleClearRecentSearches,
      onSelectSuggestedUser: handleSelectSuggestedUser,
      onSelectSuggestedTopic: selectTopicTag,
      canSaveCurrentSearch: hasNonTagFilters,
      isCurrentSearchSaved,
      saveCurrentSearchPending,
      onToggleSaveCurrentSearch: handleToggleSaveCurrentSearch,
      onSearchSubmit: handleSearchSubmit,
      onClearSearch: handleClearSearch,
      onClearActiveQueryOnEmpty: handleClearActiveQueryOnEmpty,
      onApplyStructuredFilters: applyStructuredFilters,
    }),
    [
      searchDraftStore,
      activeQuery,
      authorFilter,
      sinceFilter,
      untilFilter,
      langFilter,
      hasFilter,
      excludeFilter,
      mentionsFilter,
      domainFilter,
      isAuthenticated,
      savedSearchesStore,
      ensureSavedSearchesLoaded,
      loadSavedSearches,
      recentSearches,
      handleApplySearchSuggestion,
      handleDeleteSavedSearch,
      deletingSavedSearchId,
      isSavedSearchPinnedToHome,
      isSavedSearchPinPending,
      handleTogglePinSavedSearchToHome,
      handleRemoveRecentSearch,
      handleClearRecentSearches,
      handleSelectSuggestedUser,
      selectTopicTag,
      hasNonTagFilters,
      isCurrentSearchSaved,
      saveCurrentSearchPending,
      handleToggleSaveCurrentSearch,
      handleSearchSubmit,
      handleClearSearch,
      handleClearActiveQueryOnEmpty,
      applyStructuredFilters,
    ],
  );

  const handleModalClearSearch = React.useCallback(() => {
    if (activeNavRef.current === 'feed' || activeNavRef.current === 'search') {
      handleClearSearch();
      return;
    }
    searchDraftStore.setDraft('');
  }, [handleClearSearch, searchDraftStore]);

  const handleModalClearActiveQueryOnEmpty = React.useCallback(() => {
    if (activeNavRef.current === 'feed' || activeNavRef.current === 'search') {
      handleClearActiveQueryOnEmpty();
    }
  }, [handleClearActiveQueryOnEmpty]);

  const handleModalApplyStructuredFilters = React.useCallback(
    (values: StructuredFilterValues) => {
      if (activeNavRef.current === 'feed') {
        applyStructuredFilters(values);
        return;
      }
      const draftQuery = searchDraftStore.getSnapshot().trim();
      const nextAuthor = values.author.trim();
      const nextSince = values.since.trim();
      const nextUntil = values.until.trim();
      const nextLang = values.lang.trim();
      const nextHas = (values.has ?? '').trim();
      const nextExclude = (values.exclude ?? '').trim();
      const nextMentions = (values.mentions ?? '').trim();
      const nextDomain = (values.domain ?? '').trim();

      setActiveTag('');
      setActiveQuery(draftQuery);
      setAuthorFilter(nextAuthor);
      setSinceFilter(nextSince);
      setUntilFilter(nextUntil);
      setLangFilter(nextLang);
      setHasFilter(nextHas);
      setExcludeFilter(nextExclude);
      setMentionsFilter(nextMentions);
      setDomainFilter(nextDomain);

      if (
        draftQuery ||
        nextAuthor ||
        nextSince ||
        nextUntil ||
        nextLang ||
        nextHas ||
        nextExclude ||
        nextMentions ||
        nextDomain
      ) {
        setRecentSearches(
          recordRecentSearch(userRef.current?.id, {
            query: draftQuery,
            author: nextAuthor,
            since: nextSince,
            until: nextUntil,
            lang: nextLang,
            has: nextHas,
            exclude: nextExclude,
            mentions: nextMentions,
            domain: nextDomain,
          }),
        );
      }

      navigateToSearchView({
        query: draftQuery,
        tab: 'posts',
        author: nextAuthor,
        since: nextSince,
        until: nextUntil,
        lang: nextLang,
        has: nextHas,
        exclude: nextExclude,
        mentions: nextMentions,
        domain: nextDomain,
      });
    },
    [applyStructuredFilters, navigateToSearchView, searchDraftStore],
  );

  const globalSearchBoxProps = React.useMemo<
    Omit<FeedSearchBoxProps, 'variant' | 'inputRef' | 'className'>
  >(() => {
    const { inputRef: _unusedInputRef, ...rest } = mobileSearchBoxProps;
    return {
      ...rest,
      onClearSearch: handleModalClearSearch,
      onClearActiveQueryOnEmpty: handleModalClearActiveQueryOnEmpty,
      onApplyStructuredFilters: handleModalApplyStructuredFilters,
    };
  }, [
    mobileSearchBoxProps,
    handleModalClearSearch,
    handleModalClearActiveQueryOnEmpty,
    handleModalApplyStructuredFilters,
  ]);

  const sharedDiscoverCardProps = React.useMemo<DiscoverCardsProps>(
    () => ({
      currentUser: user,
      activeTag,
      sort,
      refreshKey: discoverRefreshKey,
      topics: discoverTopics,
      topicsLoading: discoverTopicsLoading,
      topicsError: discoverTopicsError,
      onReloadTopics: loadDiscoverTopics,
      followedTopics,
      followedTopicsLoading,
      followedTopicsError,
      onReloadFollowedTopics: handleReloadFollowedTopics,
      isTopicFollowed,
      isTopicFollowPending,
      isTopicPinnedToHome,
      isTopicPinPending,
      onTogglePinTopicToHome: handleTogglePinTopicToHome,
      onToggleTopicFollow: handleToggleTopicFollow,
      users: discoverUsers,
      usersLoading: discoverUsersLoading,
      usersError: discoverUsersError,
      onReloadUsers: loadDiscoverUsers,
      onUsersChange: setDiscoverUsers,
      onSelectTag: selectTopicTag,
      onOpenTopicsIndex: handleOpenTopicsIndexRoot,
      onOpenUserProfile: goUserProfile,
      onOpenStarterPacks: openStarterPacksEntry,
      onRequireAuth: requireAuthThen,
      onToast: showToast,
      onFollowChanged: handleDiscoverFollowChanged,
    }),
    [
      user,
      activeTag,
      sort,
      discoverRefreshKey,
      discoverTopics,
      discoverTopicsLoading,
      discoverTopicsError,
      loadDiscoverTopics,
      followedTopics,
      followedTopicsLoading,
      followedTopicsError,
      handleReloadFollowedTopics,
      isTopicFollowed,
      isTopicFollowPending,
      isTopicPinnedToHome,
      isTopicPinPending,
      handleTogglePinTopicToHome,
      handleToggleTopicFollow,
      discoverUsers,
      discoverUsersLoading,
      discoverUsersError,
      loadDiscoverUsers,
      selectTopicTag,
      handleOpenTopicsIndexRoot,
      goUserProfile,
      openStarterPacksEntry,
      requireAuthThen,
      showToast,
      handleDiscoverFollowChanged,
    ],
  );

  const primaryNavItems = React.useMemo<
    ReadonlyArray<{
      key: Extract<
        ActiveNav,
        'feed' | 'bookmarks' | 'notifications' | 'messages' | 'profile'
      >;
      href: string;
      label: string;
      icon: React.ComponentType<{
        className?: string;
        'aria-hidden'?: boolean | 'true' | 'false';
      }>;
      onSelect: () => void;
      unreadCount?: number;
      unreadSrText?: string;
    }>
  >(
    () => [
      {
        key: 'feed',
        href: '/',
        label: '动态',
        icon: Compass,
        onSelect: handleGoFeed,
      },
      {
        key: 'bookmarks',
        href: '/bookmarks',
        label: '收藏',
        icon: Bookmark,
        onSelect: goBookmarks,
      },
      {
        key: 'notifications',
        href: '/notifications',
        label: '通知',
        icon: Bell,
        onSelect: goNotifications,
        unreadCount: notificationsUnread,
        unreadSrText: `（${notificationsUnread} 条未读通知）`,
      },
      {
        key: 'messages',
        href: '/messages',
        label: '私信',
        icon: MessageSquare,
        onSelect: handleGoMessagesRoot,
        unreadCount: messagesUnread,
        unreadSrText: `（${messagesUnread} 条未读私信）`,
      },
      {
        key: 'profile',
        href: '/profile',
        label: '主页',
        icon: UserIcon,
        onSelect: goMyProfile,
      },
    ],
    [
      handleGoFeed,
      goBookmarks,
      goNotifications,
      notificationsUnread,
      handleGoMessagesRoot,
      messagesUnread,
      goMyProfile,
    ],
  );

  const hasAnyDialogOpen = Boolean(
    authOpen ||
      (onboardingOpen && user) ||
      composeOpen ||
      shareDmPost ||
      replyingPost ||
      profileOpen ||
      mobileAccountOpen ||
      (user && safetyListsOpen) ||
      (user && accountSecurityOpen) ||
      (user && dataExportOpen) ||
      discoverDrawerOpen ||
      feedMuteTarget ||
      feedBlockTarget ||
      feedReportTarget ||
      editingPost ||
      historyPostId ||
      deletingPost ||
      redraftingPost ||
      (listsManagerOpen && user) ||
      (addToListTarget && user) ||
      (bookmarkCollectionTarget && user) ||
      shortcutsHelpOpen ||
      globalSearchOpen,
  );

  const hasAnySecondaryViewMounted = Boolean(
    (activeNav === 'post' && detailPostId) ||
      isBookmarksMounted ||
      activeNav === 'topics' ||
      (activeNav === 'moderation_list' && viewingModerationListId) ||
      activeNav === 'starter_packs' ||
      (activeNav === 'starter_pack' && viewingStarterPackId) ||
      (activeNav === 'curated_list' && viewingCuratedListId) ||
      activeNav === 'notifications' ||
      activeNav === 'messages',
  );

  return (
    <div className="min-h-screen md:flex md:h-screen md:overflow-hidden bg-canvas text-ink-primary">
      {/* Desktop Left Outer Margin Spacer */}
      <div
        ref={leftMarginRef}
        aria-hidden="true"
        className="hidden md:block flex-1 h-full"
      />

      {/* Three-Column Independent Scroll Shell */}
      <div
        className={cn(
          'flex min-h-screen md:h-full w-full max-w-[1320px] md:shrink-0 flex-col md:flex-row',
          !(isDiscoverSidebarMounted && activeNav === 'feed') &&
            'md:pr-6 lg:pr-8',
        )}
      >
        {/* Desktop Left Sidebar — Zero /admin links */}
        <aside
          ref={leftAsideRef}
          className="hidden md:flex md:w-[276px] lg:w-[292px] md:shrink-0 md:h-full md:flex-col md:justify-between md:pl-6 md:pr-5 lg:pl-8 lg:pr-7 py-5"
        >
          {/* Scrollable Top Navigation Section */}
          <div
            data-wheel-scroll-container="true"
            className="min-h-0 flex-1 overflow-y-auto space-y-5 pr-1"
          >
            {/* Brand + Theme Toggle */}
            <div className="flex flex-wrap items-center justify-between gap-2 px-2 py-1">
              <a
                href="/"
                onClick={(e) =>
                  handleClientNavigation(e, () =>
                    goFeed({ resetFilters: true }),
                  )
                }
                className="flex shrink-0 items-center gap-2.5 px-1 text-left transition-opacity hover:opacity-85"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent text-accent-foreground shadow-sm">
                  <Terminal className="h-4 w-4" />
                </span>
                <span className="whitespace-nowrap text-base font-extrabold tracking-tight text-ink-primary">
                  {siteName}
                </span>
              </a>

              <ThemeSwitcher
                theme={theme}
                resolvedTheme={resolvedTheme}
                setTheme={setTheme}
                testId="theme-toggle"
                variant="segmented"
              />
            </div>

            {/* Primary Navigation */}
            <nav aria-label="主导航" className="space-y-1">
              {primaryNavItems.map((item) => {
                const Icon = item.icon;
                const isActive = activeNav === item.key;
                const unreadCount = item.unreadCount ?? 0;
                return (
                  <a
                    key={item.key}
                    href={item.href}
                    aria-current={isActive ? 'page' : undefined}
                    onClick={(e) => handleClientNavigation(e, item.onSelect)}
                    className={cn(
                      'flex w-full items-center justify-between rounded-full px-4 py-2.5 text-[15px] font-semibold transition',
                      isActive
                        ? 'bg-surface-elevated text-ink-primary shadow-card ring-1 ring-line-subtle font-bold'
                        : 'text-ink-secondary hover:bg-surface/80 hover:text-ink-primary',
                    )}
                  >
                    <span className="flex items-center gap-3.5">
                      <Icon
                        className={cn(
                          'h-5 w-5',
                          isActive && 'text-accent-text',
                        )}
                      />
                      <span>{item.label}</span>
                    </span>
                    {unreadCount > 0 && (
                      <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-danger px-1.5 text-[11px] font-bold text-danger-foreground">
                        {unreadCount > 99 ? '99+' : unreadCount}
                      </span>
                    )}
                  </a>
                );
              })}
              <button
                type="button"
                data-testid="desktop-nav-search-trigger"
                aria-haspopup="dialog"
                aria-expanded={globalSearchOpen}
                aria-keyshortcuts="/"
                onClick={openGlobalSearchModal}
                className={cn(
                  'flex w-full items-center justify-between rounded-full px-4 py-2.5 text-[15px] font-semibold transition',
                  activeNav === 'search'
                    ? 'bg-surface-elevated text-ink-primary shadow-card ring-1 ring-line-subtle font-bold'
                    : 'text-ink-secondary hover:bg-surface/80 hover:text-ink-primary',
                )}
              >
                <span className="flex items-center gap-3.5">
                  <Search
                    className={cn(
                      'h-5 w-5',
                      activeNav === 'search' && 'text-accent-text',
                    )}
                    aria-hidden="true"
                  />
                  <span>搜索</span>
                </span>
                <kbd className="hidden lg:inline-flex h-5 min-w-[20px] items-center justify-center rounded-md border border-line-subtle bg-surface-subtle px-1.5 font-mono text-[11px] font-semibold text-ink-muted">
                  /
                </kbd>
              </button>
            </nav>

            {/* Compose CTA */}
            <Button
              type="button"
              variant="gradient"
              onClick={handleOpenCompose}
              className="w-full h-10 rounded-full justify-center text-sm font-bold"
            >
              <Plus className="h-4 w-4" />
              <span>发布动态</span>
            </Button>
          </div>

          {/* Bottom Profile Trigger & Multi-Account Popover Menu (outside scrollable nav so never clipped) */}
          <div ref={accountMenuRef} className="relative shrink-0 pt-3">
            {user ? (
              <>
                {accountMenuOpen && (
                  <div
                    ref={accountMenuListRef}
                    role="menu"
                    aria-label="个人资料选项"
                    data-testid="desktop-account-menu"
                    onKeyDown={handleAccountMenuKeyDown}
                    className="absolute bottom-full left-0 right-0 z-40 mb-2 max-h-[calc(100dvh-6rem)] overflow-y-auto overscroll-contain rounded-2xl border border-line-subtle bg-surface-elevated p-1.5 shadow-xl"
                  >
                    {accountsLoading && accounts.length === 0 ? (
                      <div
                        data-testid="desktop-account-menu-loading"
                        aria-busy="true"
                        className="mb-1"
                      >
                        <span className="sr-only">正在加载账号列表</span>
                        <p className="px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-ink-muted">
                          切换账号
                        </p>
                        <div className="space-y-0.5">
                          <div className="flex h-[48px] w-full items-center gap-2 rounded-xl px-2.5 py-2">
                            <div className="h-7 w-7 shrink-0 animate-pulse rounded-full bg-surface-muted" />
                            <div className="min-w-0 flex-1 space-y-1.5">
                              <div className="h-3 w-20 animate-pulse rounded bg-surface-muted" />
                              <div className="h-2.5 w-28 animate-pulse rounded bg-surface-muted" />
                            </div>
                          </div>
                        </div>
                        <div className="my-1 border-t border-line-subtle" />
                      </div>
                    ) : accounts.length > 0 || accountsError ? (
                      <div className="mb-1">
                        {accounts.length > 0 && (
                          <>
                            <p className="px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-ink-muted">
                              切换账号 ({accounts.length}/5)
                            </p>
                            <div className="space-y-0.5">
                              {accounts.map((acc) => (
                                <button
                                  key={acc.id}
                                  type="button"
                                  role="menuitem"
                                  disabled={switchingAccountId === acc.id}
                                  onClick={() => handleSwitchAccount(acc.id)}
                                  className={cn(
                                    'flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left transition',
                                    acc.isActive
                                      ? 'bg-accent-soft text-ink-primary'
                                      : 'text-ink-secondary hover:bg-surface-muted hover:text-ink-primary',
                                  )}
                                >
                                  <AvatarBadge
                                    nickname={acc.nickname}
                                    seed={acc.avatarSeed}
                                    avatarUrl={acc.avatarUrl}
                                    size="sm"
                                  />
                                  <div className="min-w-0 flex-1">
                                    <p className="truncate text-xs font-semibold text-ink-primary">
                                      {acc.nickname}
                                    </p>
                                    <p className="truncate text-[10px] text-ink-muted">
                                      {acc.email}
                                    </p>
                                  </div>
                                  {acc.isActive && (
                                    <Check className="h-3.5 w-3.5 shrink-0 text-accent-text" />
                                  )}
                                </button>
                              ))}
                            </div>
                          </>
                        )}
                        {accountsError && (
                          <div
                            role="alert"
                            data-testid="desktop-account-menu-error"
                            className="mx-1 mt-1 flex items-center justify-between gap-2 rounded-xl border border-danger-border bg-danger-bg px-2.5 py-2 text-xs text-danger-fg"
                          >
                            <span className="min-w-0 flex-1 leading-snug">
                              {accountsError}
                            </span>
                            <button
                              type="button"
                              data-testid="desktop-account-menu-retry"
                              disabled={accountsLoading}
                              onClick={() => void refreshAccounts()}
                              className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-danger-border bg-surface px-2 py-1 text-[11px] font-semibold text-danger-fg transition hover:bg-surface-muted disabled:opacity-50"
                            >
                              <RefreshCw className="h-3 w-3" />
                              重试
                            </button>
                          </div>
                        )}
                        <div className="my-1 border-t border-line-subtle" />
                      </div>
                    ) : null}

                    {SHARED_ACCOUNT_MENU_ITEMS.map((item) => {
                      const iconMap: Record<
                        AccountMenuActionId,
                        typeof UserPlus
                      > = {
                        'add-account': UserPlus,
                        'view-profile': UserIcon,
                        'settings-center': SlidersHorizontal,
                      };
                      const handlerMap: Record<
                        AccountMenuActionId,
                        () => void
                      > = {
                        'add-account': () => {
                          setAccountMenuOpen(false);
                          clearAuthPromptState();
                          setAuthMode('add');
                          setAuthOpen(true);
                        },
                        'view-profile': goMyProfile,
                        'settings-center': () => {
                          setAccountMenuOpen(false);
                          navigateToPath('/settings/profile');
                        },
                      };
                      const Icon = iconMap[item.id];
                      return (
                        <button
                          key={item.id}
                          type="button"
                          role="menuitem"
                          data-testid={getAccountMenuItemTestId(
                            'desktop',
                            item,
                          )}
                          onClick={handlerMap[item.id]}
                          className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-semibold text-ink-primary transition hover:bg-surface-muted"
                        >
                          <Icon className="h-3.5 w-3.5 text-ink-secondary" />
                          {item.label}
                        </button>
                      );
                    })}
                    <div className="my-1 border-t border-line-subtle" />
                    {accounts.length > 1 ? (
                      <>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => handleLogout({})}
                          className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-semibold text-danger-fg transition hover:bg-danger-bg"
                        >
                          <LogOut className="h-3.5 w-3.5" />
                          退出当前账号
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => handleLogout({ all: true })}
                          className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-semibold text-danger-fg transition hover:bg-danger-bg"
                        >
                          <LogOut className="h-3.5 w-3.5" />
                          退出全部账号
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => handleLogout({})}
                        className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-semibold text-danger-fg transition hover:bg-danger-bg"
                      >
                        <LogOut className="h-3.5 w-3.5" />
                        退出登录
                      </button>
                    )}
                  </div>
                )}

                <button
                  ref={accountMenuTriggerRef}
                  type="button"
                  aria-haspopup="menu"
                  aria-expanded={accountMenuOpen}
                  aria-label={`个人资料 ${user.nickname}`}
                  onClick={() => setAccountMenuOpen((prev) => !prev)}
                  className="flex w-full items-center justify-between gap-2 rounded-full border border-line-subtle bg-surface px-3 py-2 text-left shadow-card transition hover:border-line-strong"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <AvatarBadge
                      nickname={user.nickname}
                      seed={user.avatarSeed}
                      avatarUrl={user.avatarUrl}
                      size="md"
                    />
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold text-ink-primary">
                        {user.nickname}
                      </p>
                      <p className="text-[11px] text-ink-muted">
                        {accounts.length > 1
                          ? `个人资料 · ${accounts.length}账号`
                          : '个人资料'}
                      </p>
                    </div>
                  </div>
                  <ChevronUp
                    className={cn(
                      'h-4 w-4 shrink-0 text-ink-muted transition-transform',
                      accountMenuOpen && 'rotate-180',
                    )}
                  />
                </button>
              </>
            ) : (
              <Button
                type="button"
                variant="outline"
                onClick={() => requireAuthThen()}
                className="w-full h-10 rounded-full justify-center bg-surface shadow-card"
              >
                <LogIn className="h-4 w-4" />
                登录 / 注册
              </Button>
            )}
          </div>
        </aside>

        {/* Center + Right Columns */}
        <div
          className={cn(
            'flex min-w-0 flex-1 flex-col md:h-full md:min-h-0',
            !isMobileImmersiveChat && 'pb-mobile-nav-safe md:pb-0',
          )}
        >
          {/* Mobile Top Bar */}
          <header
            data-testid="mobile-top-bar"
            className="sticky top-0 z-30 flex h-mobile-top-bar items-center justify-between gap-2 border-b border-line-subtle bg-surface/95 px-4 backdrop-blur-xl md:hidden"
          >
            <a
              href="/"
              onClick={(e) =>
                handleClientNavigation(e, () => goFeed({ resetFilters: true }))
              }
              className="flex items-center gap-2 text-left"
            >
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-accent text-accent-foreground">
                <Terminal className="h-4 w-4" />
              </span>
              <span className="text-sm font-extrabold text-ink-primary truncate max-w-[120px]">
                {siteName}
              </span>
            </a>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                data-testid="mobile-top-search-trigger"
                aria-label="全局搜索"
                aria-haspopup="dialog"
                aria-expanded={globalSearchOpen}
                onClick={openGlobalSearchModal}
                className={cn(
                  'inline-flex h-8 w-8 items-center justify-center rounded-full border border-line-subtle bg-surface-subtle text-ink-primary transition hover:bg-surface-muted active:scale-95 focus:outline-none focus:ring-2 focus:ring-accent focus:ring-offset-2',
                  activeNav === 'search' &&
                    'border-accent/40 bg-accent-soft text-accent-text',
                )}
              >
                <Search className="h-4 w-4" aria-hidden="true" />
              </button>
              <ThemeSwitcher
                theme={theme}
                resolvedTheme={resolvedTheme}
                setTheme={setTheme}
                testId="mobile-theme-toggle"
                variant="menu"
                align="right"
              />
              <Button
                variant="gradient"
                size="sm"
                onClick={handleOpenCompose}
                className="h-8 px-3"
              >
                <Plus className="h-3.5 w-3.5" />
                发布动态
              </Button>
              {user ? (
                <button
                  type="button"
                  data-testid="mobile-account-trigger"
                  aria-haspopup="dialog"
                  aria-expanded={mobileAccountOpen}
                  aria-label={`账号菜单 ${user.nickname}`}
                  onClick={() => setMobileAccountOpen(true)}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-full ring-offset-surface transition active:scale-95 focus:outline-none focus:ring-2 focus:ring-accent focus:ring-offset-2"
                >
                  <AvatarBadge
                    nickname={user.nickname}
                    seed={user.avatarSeed}
                    avatarUrl={user.avatarUrl}
                    size="md"
                  />
                </button>
              ) : (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => requireAuthThen()}
                  className="h-8"
                >
                  登录
                </Button>
              )}
            </div>
          </header>

          <div className="flex flex-1 min-h-0 items-start md:h-full">
            {/* Independently Scrollable Center Content Column */}
            <main
              ref={mainRef}
              className={cn(
                'w-full min-w-0 flex-1 md:h-full md:px-0',
                isMobileImmersiveChat ? 'px-0 pb-0' : 'px-4 pb-8',
                activeNav === 'messages'
                  ? 'md:flex md:flex-col md:overflow-hidden'
                  : 'md:overflow-y-auto',
                activeNav === 'feed' || activeNav === 'bookmarks'
                  ? 'max-w-[660px]'
                  : activeNav === 'post'
                    ? 'max-w-3xl'
                    : 'max-w-4xl',
              )}
            >
              <ErrorBoundary
                variant="section"
                resetKeys={[
                  activeNav,
                  detailPostId,
                  resolvedProfileId,
                  activeListId,
                ]}
              >
                {user && newDeviceAlerts.length > 0 && (
                  <div className={cn(!isMobileImmersiveChat && 'pt-3 md:pt-5')}>
                    <React.Suspense fallback={null}>
                      <NewDeviceSecurityBanner
                        alerts={newDeviceAlerts}
                        acknowledging={acknowledgingNewDeviceAlerts}
                        onInspect={() =>
                          navigateToPath('/settings/security?focus=sessions')
                        }
                        onAcknowledge={() => {
                          void handleAcknowledgeNewDeviceAlerts();
                        }}
                      />
                    </React.Suspense>
                  </div>
                )}
                {isFeedMounted && (
                  <div className={cn(activeNav !== 'feed' && 'hidden')}>
                    {/* Sticky Full-Width X.com Style Tab Bar + Private List Switcher */}
                    <div
                      data-testid="feed-sort-bar"
                      className="sticky top-mobile-top-bar z-20 w-full bg-canvas/95 pt-3 pb-2.5 backdrop-blur-md md:top-0 md:pt-5"
                    >
                      <div className="flex items-center gap-2">
                        <div className="relative min-w-0 flex-1">
                          {feedTabsOverflow.canScrollLeft && (
                            <>
                              <div
                                aria-hidden="true"
                                data-testid="feed-nav-tabs-fade-left"
                                className="pointer-events-none absolute inset-y-[1px] left-[1px] z-[1] w-10 rounded-l-2xl bg-gradient-to-r from-surface via-surface/90 to-transparent sm:w-12"
                              />
                              <button
                                type="button"
                                data-testid="feed-nav-tabs-scroll-left"
                                aria-label="向左翻页查看置顶标签"
                                onClick={() => handleScrollFeedNavTabs(-1)}
                                className="absolute left-1.5 top-1/2 z-[2] hidden h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full border border-line-subtle bg-surface/95 text-ink-secondary shadow-sm backdrop-blur-sm transition hover:border-line-strong hover:bg-surface-subtle hover:text-ink-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:inline-flex"
                              >
                                <ChevronLeft
                                  className="h-4 w-4"
                                  aria-hidden="true"
                                />
                              </button>
                            </>
                          )}
                          <nav
                            ref={feedNavTabsRef}
                            aria-label="动态流排序"
                            data-testid="feed-nav-tabs"
                            className={cn(
                              'w-full rounded-2xl border border-line-subtle bg-surface p-1 shadow-card',
                              effectiveHomePinnedTabs.length > 0
                                ? 'scrollbar-none flex items-center gap-1 overflow-x-auto scroll-smooth'
                                : 'scrollbar-none flex items-center gap-1 overflow-x-auto scroll-smooth sm:grid sm:grid-cols-3',
                            )}
                          >
                            {FEED_SORT_LINKS.map(
                              ({ sort: sortKey, label, icon: Icon }) => {
                                const isActive =
                                  !activeListId &&
                                  !activeHomePinnedTab &&
                                  sort === sortKey;
                                return (
                                  <a
                                    key={sortKey}
                                    href={buildFeedHref({
                                      tag: activeTag,
                                      sort: sortKey,
                                      q: activeQuery,
                                      author: authorFilter,
                                      since: sinceFilter,
                                      until: untilFilter,
                                      lang: langFilter,
                                      has: hasFilter,
                                      exclude: excludeFilter,
                                      mentions: mentionsFilter,
                                      domain: domainFilter,
                                    })}
                                    aria-current={isActive ? 'page' : undefined}
                                    onClick={(e) =>
                                      handleClientNavigation(e, () =>
                                        changeFeedSort(sortKey),
                                      )
                                    }
                                    className={cn(
                                      'relative inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-2.5 py-2 text-xs sm:px-3 sm:text-sm font-semibold transition',
                                      effectiveHomePinnedTabs.length > 0 &&
                                        'sm:px-3.5',
                                      isActive
                                        ? 'bg-accent text-accent-foreground shadow-sm'
                                        : 'text-ink-secondary hover:bg-surface-subtle hover:text-ink-primary',
                                    )}
                                  >
                                    <Icon className="h-3.5 w-3.5 shrink-0" />
                                    <span>{label}</span>
                                  </a>
                                );
                              },
                            )}
                            <button
                              type="button"
                              aria-pressed={
                                !activeListId &&
                                !activeHomePinnedTab &&
                                sort === 'following'
                              }
                              onClick={() => changeFeedSort('following')}
                              className={cn(
                                'relative inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-2.5 py-2 text-xs sm:px-3 sm:text-sm font-semibold transition',
                                effectiveHomePinnedTabs.length > 0 &&
                                  'sm:px-3.5',
                                !activeListId &&
                                  !activeHomePinnedTab &&
                                  sort === 'following'
                                  ? 'bg-accent text-accent-foreground shadow-sm'
                                  : 'text-ink-secondary hover:bg-surface-subtle hover:text-ink-primary',
                              )}
                            >
                              <Users className="h-3.5 w-3.5 shrink-0" />
                              <span>我的关注</span>
                            </button>
                            {effectiveHomePinnedTabs.map((tab) => {
                              const isActive =
                                activeHomePinnedTab?.id === tab.id;
                              const tabTestId =
                                tab.targetType === 'list'
                                  ? `feed-pinned-list-tab-${tab.targetId}`
                                  : tab.targetType === 'topic'
                                    ? `feed-pinned-topic-tab-${tab.targetId}`
                                    : `feed-pinned-search-tab-${tab.targetId}`;
                              return (
                                <button
                                  key={tab.id}
                                  ref={(el) => {
                                    pinnedTabRefs.current[tab.id] = el;
                                  }}
                                  type="button"
                                  data-testid={tabTestId}
                                  data-home-pinned-tab-id={tab.id}
                                  data-home-pinned-tab-type={tab.targetType}
                                  title={tab.label}
                                  aria-pressed={isActive}
                                  onClick={() => selectHomePinnedTab(tab)}
                                  className={cn(
                                    'relative inline-flex max-w-[148px] shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-3 py-2 text-xs sm:text-sm font-semibold transition',
                                    isActive
                                      ? 'bg-accent text-accent-foreground shadow-sm'
                                      : 'text-ink-secondary hover:bg-surface-subtle hover:text-ink-primary',
                                  )}
                                >
                                  {tab.targetType === 'topic' ? (
                                    <Hash className="h-3 w-3 shrink-0 opacity-85" />
                                  ) : tab.targetType === 'saved_search' ? (
                                    <Search className="h-3 w-3 shrink-0 opacity-85" />
                                  ) : (
                                    <Pin className="h-3 w-3 shrink-0 opacity-80" />
                                  )}
                                  <span className="truncate">
                                    {tab.targetType === 'topic'
                                      ? tab.label.replace(/^#+/, '')
                                      : tab.label}
                                  </span>
                                </button>
                              );
                            })}
                          </nav>
                          {feedTabsOverflow.canScrollRight && (
                            <>
                              <div
                                aria-hidden="true"
                                data-testid="feed-nav-tabs-fade-right"
                                className="pointer-events-none absolute inset-y-[1px] right-[1px] z-[1] w-10 rounded-r-2xl bg-gradient-to-l from-surface via-surface/90 to-transparent sm:w-12"
                              />
                              <button
                                type="button"
                                data-testid="feed-nav-tabs-scroll-right"
                                aria-label="向右翻页查看置顶标签"
                                onClick={() => handleScrollFeedNavTabs(1)}
                                className="absolute right-1.5 top-1/2 z-[2] hidden h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full border border-line-subtle bg-surface/95 text-ink-secondary shadow-sm backdrop-blur-sm transition hover:border-line-strong hover:bg-surface-subtle hover:text-ink-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:inline-flex"
                              >
                                <ChevronRight
                                  className="h-4 w-4"
                                  aria-hidden="true"
                                />
                              </button>
                            </>
                          )}
                        </div>

                        <div ref={listMenuRef} className="relative shrink-0">
                          <button
                            ref={listMenuTriggerRef}
                            type="button"
                            data-testid="feed-list-switcher-btn"
                            aria-haspopup="menu"
                            aria-expanded={listMenuOpen}
                            onClick={() => {
                              if (!user) {
                                requireAuthThen(() => {
                                  setListMenuOpen(true);
                                });
                                return;
                              }
                              const nextOpen = !listMenuOpen;
                              setListMenuOpen(nextOpen);
                              if (nextOpen) {
                                if (
                                  userListsInFlightUserIdRef.current !== user.id
                                ) {
                                  void loadUserLists();
                                }
                                if (
                                  homePinnedTabsInFlightUserIdRef.current !==
                                  user.id
                                ) {
                                  void loadHomePinnedTabs();
                                }
                                ensureSavedSearchesLoaded();
                              }
                            }}
                            className={cn(
                              'inline-flex h-[44px] max-w-[140px] items-center gap-1.5 rounded-2xl border px-3 text-xs sm:text-sm font-semibold shadow-card transition',
                              activeListId || activeHomePinnedTab
                                ? 'border-accent bg-accent text-accent-foreground'
                                : 'border-line-subtle bg-surface text-ink-secondary hover:bg-surface-subtle hover:text-ink-primary',
                            )}
                          >
                            {activeListId ? (
                              activeList?.isOwner === false ||
                              (activeList &&
                                user &&
                                activeList.ownerId !== user.id) ? (
                                <BookmarkCheck className="h-3.5 w-3.5 shrink-0" />
                              ) : activeList?.visibility === 'public' ? (
                                <Globe className="h-3.5 w-3.5 shrink-0" />
                              ) : activeList?.visibility === 'unlisted' ? (
                                <Link2 className="h-3.5 w-3.5 shrink-0" />
                              ) : (
                                <Lock className="h-3.5 w-3.5 shrink-0" />
                              )
                            ) : activeHomePinnedTab?.targetType === 'topic' ? (
                              <Hash className="h-3.5 w-3.5 shrink-0" />
                            ) : activeHomePinnedTab?.targetType ===
                              'saved_search' ? (
                              <Search className="h-3.5 w-3.5 shrink-0" />
                            ) : (
                              <List className="h-3.5 w-3.5 shrink-0" />
                            )}
                            <span className="truncate">
                              {activeList
                                ? activeList.name
                                : activeHomePinnedTab
                                  ? activeHomePinnedTab.label
                                  : '信息流'}
                            </span>
                            <ChevronDown className="h-3.5 w-3.5 shrink-0 opacity-80" />
                          </button>

                          {listMenuOpen && user && (
                            <React.Suspense fallback={null}>
                              <HomeFeedsMenuPanel
                                panelRef={listMenuPanelRef}
                                onKeyDown={handleListMenuKeyDown}
                                homePinnedTabs={effectiveHomePinnedTabs}
                                homePinnedTabsLoading={homePinnedTabsLoading}
                                homePinnedTabsError={homePinnedTabsError}
                                homePinnedTabsFallback={
                                  isHomePinnedTabsFallback
                                }
                                reorderingHomeTabs={reorderingHomeTabs}
                                activeHomePinnedTabId={
                                  activeHomePinnedTab?.id ?? null
                                }
                                activeListId={activeListId}
                                activeTag={activeTag}
                                activeSavedSearchId={activeSavedSearchId}
                                hasActiveCustomFeed={Boolean(
                                  activeListId ||
                                    activeHomePinnedTab ||
                                    activeSavedSearchId,
                                )}
                                userLists={userLists}
                                subscribedLists={subscribedLists}
                                userListsLoading={userListsLoading}
                                followedTopics={followedTopics}
                                savedSearches={savedSearchesItems}
                                pinningListId={pinningListId}
                                pinningHomeTabKey={pinningHomeTabKey}
                                onRetryLoadHomePinnedTabs={() => {
                                  if (
                                    user &&
                                    homePinnedTabsInFlightUserIdRef.current !==
                                      user.id
                                  ) {
                                    void loadHomePinnedTabs();
                                  }
                                }}
                                onClearActiveCustomFeed={() => {
                                  setListMenuOpen(false);
                                  resetAllFilters();
                                }}
                                onSelectHomePinnedTab={selectHomePinnedTab}
                                onMoveHomePinnedTab={(tabId, delta) => {
                                  void handleMoveHomePinnedTab(tabId, delta);
                                }}
                                onUnpinHomePinnedTab={(tab) => {
                                  void handleUnpinHomePinnedTab(tab);
                                }}
                                onSelectUserList={selectUserList}
                                onTogglePinList={(item) => {
                                  void handleTogglePinList(item);
                                }}
                                onSelectTopic={(tag) => {
                                  setListMenuOpen(false);
                                  selectTopicTag(tag);
                                }}
                                onTogglePinTopic={handleTogglePinTopicToHome}
                                onSelectSavedSearch={applySavedSearchOnHomeFeed}
                                onTogglePinSavedSearch={
                                  handleTogglePinSavedSearchToHome
                                }
                                onOpenListsManager={() => {
                                  setListMenuOpen(false);
                                  setListsManagerInitialId(
                                    activeListId || null,
                                  );
                                  setListsManagerOpen(true);
                                }}
                              />
                            </React.Suspense>
                          )}
                        </div>
                      </div>
                      {/* Zero-height floating overlay slot below sticky sort bar */}
                      <div
                        aria-live="polite"
                        aria-atomic="true"
                        className="pointer-events-none absolute inset-x-0 top-full z-10 mt-2 flex justify-center px-3"
                      >
                        {pendingNewCount > 0 && !loading && !error && (
                          <div className="pointer-events-auto inline-flex items-center rounded-full bg-accent text-xs font-semibold text-white shadow-lg ring-1 ring-black/10">
                            <button
                              type="button"
                              data-testid="feed-new-posts-banner"
                              disabled={loadingNewPosts}
                              onClick={() => void handleApplyNewPosts()}
                              className="inline-flex items-center gap-1.5 rounded-l-full py-2 pl-4 pr-2.5 transition hover:bg-accent-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 disabled:opacity-70"
                            >
                              {loadingNewPosts ? (
                                <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <ChevronUp className="h-3.5 w-3.5" />
                              )}
                              <span>
                                {loadingNewPosts
                                  ? '正在加载新动态...'
                                  : pendingHasMore
                                    ? '有 20+ 条新动态'
                                    : `有 ${pendingNewCount} 条新动态`}
                              </span>
                            </button>
                            <button
                              type="button"
                              data-testid="feed-new-posts-dismiss"
                              disabled={loadingNewPosts}
                              aria-label="关闭新动态提示"
                              title="暂时关闭"
                              onClick={handleDismissNewPosts}
                              className="inline-flex items-center justify-center rounded-r-full border-l border-white/20 py-2 pl-2 pr-3 transition hover:bg-accent-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 disabled:opacity-70"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Site-wide Announcements Banner */}
                    {visibleSiteAnnouncements.length > 0 && (
                      <React.Suspense fallback={null}>
                        <SiteAnnouncementBanner
                          announcements={visibleSiteAnnouncements}
                          dismissingId={dismissingAnnouncementId}
                          onDismiss={(announcementId) => {
                            void handleDismissSiteAnnouncement(announcementId);
                          }}
                        />
                      </React.Suspense>
                    )}

                    {/* Following Feed Active Filter Status Bar */}
                    {!activeListId &&
                      sort === 'following' &&
                      user &&
                      (user.followingHideReposts ||
                        user.followingHideReplies ||
                        user.followingHideQuotes ||
                        activeExclusiveListsCount > 0) && (
                        <React.Suspense fallback={null}>
                          <FollowingFeedFilterStatusBar
                            preferences={user}
                            exclusiveListsCount={activeExclusiveListsCount}
                            onOpenSettings={() =>
                              navigateToPath('/settings/feed')
                            }
                            onOpenListsManager={() => {
                              const firstExclusive = userLists.find(
                                (item) =>
                                  item.isExclusive && item.membersCount > 0,
                              );
                              setListsManagerInitialId(
                                firstExclusive?.id ?? null,
                              );
                              setListsManagerOpen(true);
                            }}
                          />
                        </React.Suspense>
                      )}

                    {/* Active List Banner */}
                    {activeListId && user && (
                      <React.Suspense fallback={null}>
                        <ActivePrivateListBanner
                          activeList={activeList}
                          currentUserId={user.id}
                          onEditList={() => {
                            setListsManagerInitialId(activeListId);
                            setListsManagerOpen(true);
                          }}
                          onOpenDetail={goCuratedList}
                          onUnsubscribeList={(listId) => {
                            void handleUnsubscribeList(listId);
                          }}
                          onClearList={clearActiveList}
                        />
                      </React.Suspense>
                    )}

                    {/* Active Topic Context Banner */}
                    {activeTag && (
                      <React.Suspense
                        fallback={
                          <div
                            aria-hidden="true"
                            className="mb-3 h-[58px] rounded-2xl border border-accent/20 bg-accent-soft/20"
                          />
                        }
                      >
                        <TopicContextBanner
                          tag={activeTag}
                          total={total}
                          loading={loading}
                          error={error}
                          isAuthenticated={Boolean(user)}
                          isFollowing={isTopicFollowed(activeTag)}
                          followPending={isTopicFollowPending(activeTag)}
                          isPinnedToHome={isTopicPinnedToHome(activeTag)}
                          pinToHomePending={isTopicPinPending(activeTag)}
                          onToggleFollow={() => {
                            void toggleTopicFollow(activeTag, {
                              postsCount: total,
                            });
                          }}
                          onTogglePinToHome={() => {
                            handleTogglePinTopicToHome(activeTag);
                          }}
                          onSelectTopic={selectTopicTag}
                          onComposeInTopic={() => {
                            setQuotingPost(null);
                            handleOpenCompose();
                          }}
                          onClearTopic={() => selectTopicTag('')}
                        />
                      </React.Suspense>
                    )}

                    {/* Mobile / Tablet Search & Collapsible Structured Filter */}
                    <FeedSearchBox
                      variant="mobile"
                      className="mb-3 space-y-2.5 lg:hidden"
                      draftStore={searchDraftStore}
                      inputRef={mobileSearchInputRef}
                      activeQuery={activeQuery}
                      authorFilter={authorFilter}
                      sinceFilter={sinceFilter}
                      untilFilter={untilFilter}
                      langFilter={langFilter}
                      hasFilter={hasFilter}
                      excludeFilter={excludeFilter}
                      mentionsFilter={mentionsFilter}
                      domainFilter={domainFilter}
                      isAuthenticated={Boolean(user)}
                      savedSearchesStore={savedSearchesStore}
                      onOpenSuggestions={ensureSavedSearchesLoaded}
                      onRetrySavedSearches={loadSavedSearches}
                      recentSearches={recentSearches}
                      onSelectSavedSearch={handleApplySearchSuggestion}
                      onDeleteSavedSearch={handleDeleteSavedSearch}
                      deletingSavedSearchId={deletingSavedSearchId}
                      isSavedSearchPinnedToHome={isSavedSearchPinnedToHome}
                      isSavedSearchPinPending={isSavedSearchPinPending}
                      onTogglePinSavedSearchToHome={
                        handleTogglePinSavedSearchToHome
                      }
                      onSelectRecentSearch={handleApplySearchSuggestion}
                      onRemoveRecentSearch={handleRemoveRecentSearch}
                      onClearRecentSearches={handleClearRecentSearches}
                      onSelectSuggestedUser={handleSelectSuggestedUser}
                      onSelectSuggestedTopic={selectTopicTag}
                      canSaveCurrentSearch={hasNonTagFilters}
                      isCurrentSearchSaved={Boolean(matchedSavedSearch)}
                      saveCurrentSearchPending={
                        saveSearchPending ||
                        Boolean(
                          matchedSavedSearch &&
                            deletingSavedSearchId === matchedSavedSearch.id,
                        )
                      }
                      onToggleSaveCurrentSearch={handleToggleSaveCurrentSearch}
                      onSearchSubmit={handleSearchSubmit}
                      onClearSearch={handleClearSearch}
                      onClearActiveQueryOnEmpty={handleClearActiveQueryOnEmpty}
                      onApplyStructuredFilters={applyStructuredFilters}
                    />

                    {/* Mobile / Tablet Horizontal Scrollable Trending Topics Bar */}
                    {!isDesktopDiscoverViewport && (
                      <React.Suspense
                        fallback={
                          <div
                            aria-hidden="true"
                            className="mb-3 h-8 lg:hidden"
                          />
                        }
                      >
                        <MobileTopicsBar
                          topics={discoverTopics}
                          loading={discoverTopicsLoading}
                          error={discoverTopicsError}
                          onReload={loadDiscoverTopics}
                          activeTag={activeTag}
                          sort={sort}
                          onSelectTag={selectTopicTag}
                          onOpenTopicsIndex={() => goTopicsIndex(1)}
                          onOpenStarterPacks={openStarterPacksEntry}
                          onOpenDiscover={() => setDiscoverDrawerOpen(true)}
                        />
                      </React.Suspense>
                    )}

                    {/* X.com Inline Titleless Post Composer */}
                    {user && !activeListId && sort !== 'following' && (
                      <div className="mb-3">
                        {shouldMountInlineComposer ? (
                          <React.Suspense fallback={<InlineComposerSkeleton />}>
                            <PostComposer
                              currentUser={user}
                              initialTag={activeTag || undefined}
                              compact
                              autoFocus={inlineComposerAutoFocus}
                              initialHandoff={inlineComposerHandoff}
                              onInitialHandoffConsumed={
                                handleInlineComposerHandoffConsumed
                              }
                              onCreated={handlePostCreated}
                            />
                          </React.Suspense>
                        ) : (
                          <InlinePostComposerFacade
                            currentUser={user}
                            onPreload={handlePreloadInlineComposer}
                            onActivate={handleActivateInlineComposer}
                          />
                        )}
                      </div>
                    )}

                    {/* Active Home Preferred Languages Indicator */}
                    {isPreferredLanguagesActiveOnHomeFeed && (
                      <React.Suspense fallback={null}>
                        <HomePreferredLanguagesNotice
                          variant="banner"
                          preferredLanguages={activePreferredLanguages}
                          onViewAllLanguages={handleViewAllLanguagesTemporarily}
                          onOpenLanguageSettings={handleOpenLanguageSettings}
                        />
                      </React.Suspense>
                    )}

                    {/* Active Filter Indicator */}
                    {hasNonTagFilters && (
                      <React.Suspense fallback={null}>
                        <ActiveFeedFilterBar
                          activeQuery={activeQuery}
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
                          total={total}
                          isSaved={Boolean(matchedSavedSearch)}
                          saveDisabled={
                            saveSearchPending ||
                            Boolean(
                              matchedSavedSearch &&
                                deletingSavedSearchId === matchedSavedSearch.id,
                            )
                          }
                          onClearSearch={handleClearSearch}
                          onClearAuthorFilter={handleClearAuthorFilter}
                          onClearSinceFilter={handleClearSinceFilter}
                          onClearUntilFilter={handleClearUntilFilter}
                          onClearLangFilter={handleClearLangFilter}
                          onRemoveHasFilterItem={handleRemoveHasFilterItem}
                          onClearExcludeFilter={handleClearExcludeFilter}
                          onClearMentionsFilter={handleClearMentionsFilter}
                          onClearDomainFilter={handleClearDomainFilter}
                          onToggleSaveCurrentSearch={
                            handleToggleSaveCurrentSearch
                          }
                          onResetAllFilters={resetFeedFiltersForCurrentContext}
                        />
                      </React.Suspense>
                    )}

                    {/* Home Timeline Reading Marker Jump Banner */}
                    {isHomeReadingMarkerActive &&
                      !loading &&
                      !error &&
                      (homeAnchorContext ? (
                        <ReadingMarkerJumpBanner
                          testId="home-reading-marker-jump-banner"
                          inAnchorContext
                          loadingNewer={homeAnchorLoadingNewer}
                          hasNewerInContext={homeAnchorContext.hasNewer}
                          newerCount={
                            homeAnchorContext.remainingNewerCount ??
                            homeAnchorContext.newerCount
                          }
                          returnTopLabel="返回最新动态"
                          onJump={handleJumpToHomeMarker}
                          onLoadNewer={handleLoadNewerAnchorPosts}
                          onReturnToLatest={handleReturnFromHomeAnchorContext}
                          onDismiss={handleReturnFromHomeAnchorContext}
                        />
                      ) : homeMarkerResolution &&
                        !homeMarkerBannerDismissed &&
                        (homeMarkerResolution.offPage ||
                          homeMarkerResolution.index > 0) ? (
                        <ReadingMarkerJumpBanner
                          testId="home-reading-marker-jump-banner"
                          loading={homeAnchorLoading}
                          newerCount={
                            !homeMarkerResolution.offPage &&
                            homeMarkerResolution.index > 0
                              ? homeMarkerResolution.index
                              : undefined
                          }
                          onJump={handleJumpToHomeMarker}
                          onStartFromLatest={handleStartFromLatestHome}
                          onDismiss={handleDismissHomeMarkerBanner}
                        />
                      ) : null)}

                    {/* Feed Content */}
                    {activeListId && authLoaded && !user ? (
                      <AuthGateCard
                        icon={<Lock className="h-10 w-10 text-ink-muted" />}
                        title="登录后查看自定义列表动态"
                        description="私密列表仅对本人可见，请先登录账号以访问该列表时间线"
                        onLogin={() => requireAuthThen()}
                        secondaryAction={{
                          label: '返回全部动态',
                          onClick: clearActiveList,
                        }}
                      />
                    ) : sort === 'following' &&
                      !activeListId &&
                      authLoaded &&
                      !user ? (
                      <AuthGateCard
                        icon={<Users className="h-10 w-10 text-ink-muted" />}
                        title="登录后查看「我的关注」动态"
                        description="关注感兴趣的开发者，在这里集中浏览他们的最新分享"
                        onLogin={() => requireAuthThen()}
                      />
                    ) : loading ? (
                      <PostCardSkeletonList
                        heights={[140, 180, 120, 160]}
                        label="正在加载动态..."
                      />
                    ) : error ? (
                      <Banner
                        variant="danger"
                        data-testid="feed-error-state"
                        className="flex flex-col items-center justify-center rounded-2xl bg-surface py-16 px-6 text-center shadow-card"
                      >
                        <p className="text-sm font-medium text-danger-fg">
                          {error}
                        </p>
                        <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
                          {errorStatus === 401 ? (
                            <>
                              <Button
                                variant="gradient"
                                size="sm"
                                onClick={() =>
                                  requireAuthThen(() => {
                                    feedLoadedKeyRef.current = null;
                                    void loadPosts();
                                  })
                                }
                              >
                                <LogIn className="h-3.5 w-3.5" />
                                立即登录
                              </Button>
                              {hasActiveFilters && (
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={resetFeedFiltersForCurrentContext}
                                >
                                  清除筛选
                                </Button>
                              )}
                              {activeListId && (
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={clearActiveList}
                                >
                                  返回全部动态
                                </Button>
                              )}
                            </>
                          ) : (
                            <>
                              {hasActiveFilters && (
                                <Button
                                  variant="gradient"
                                  size="sm"
                                  onClick={resetFeedFiltersForCurrentContext}
                                >
                                  清除筛选
                                </Button>
                              )}
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={loadPosts}
                              >
                                <RefreshCw className="h-3.5 w-3.5" />
                                重新加载
                              </Button>
                              {activeListId && (
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={clearActiveList}
                                >
                                  返回全部动态
                                </Button>
                              )}
                            </>
                          )}
                        </div>
                      </Banner>
                    ) : posts.length === 0 ? (
                      <React.Suspense fallback={<ViewFallback />}>
                        <FeedEmptyState
                          activeListId={activeListId}
                          activeList={activeList}
                          sort={sort}
                          hasActiveFilters={hasActiveFilters}
                          isPreferredLanguagesActiveOnHomeFeed={
                            isPreferredLanguagesActiveOnHomeFeed
                          }
                          activePreferredLanguages={activePreferredLanguages}
                          discoverTopics={discoverTopics}
                          discoverRefreshKey={discoverRefreshKey}
                          isTopicFollowed={isTopicFollowed}
                          isTopicFollowPending={isTopicFollowPending}
                          onToggleTopicFollow={handleToggleTopicFollow}
                          onClearFeedFiltersPreserveList={
                            clearFeedFiltersPreserveList
                          }
                          onClearActiveList={clearActiveList}
                          onManageActiveList={(listId) => {
                            setListsManagerInitialId(listId);
                            setListsManagerOpen(true);
                          }}
                          onResetAllFilters={resetAllFilters}
                          onChangeFeedSort={(nextSort) =>
                            changeFeedSort(nextSort)
                          }
                          onViewAllLanguagesTemporarily={
                            handleViewAllLanguagesTemporarily
                          }
                          onOpenLanguageSettings={handleOpenLanguageSettings}
                          onOpenCompose={handleOpenCompose}
                          onOpenUserProfile={goUserProfile}
                          onStarterPackFollowed={(res) => {
                            setDiscoverRefreshKey((k) => k + 1);
                            setProfileRefreshKey((k) => k + 1);
                            if (res.followedCount > 0) {
                              feedLoadedKeyRef.current = null;
                              void loadPosts();
                              const skippedCount =
                                res.skippedUserIds?.length ?? 0;
                              showToast(
                                skippedCount > 0
                                  ? `已关注 ${res.followedCount} 位创作者（${skippedCount} 位因拉黑或不可用被跳过），正在刷新关注动态`
                                  : `已关注 ${res.followedCount} 位创作者，正在刷新关注动态`,
                              );
                            }
                          }}
                          onToast={showToast}
                        />
                      </React.Suspense>
                    ) : (
                      <FeedPostList
                        posts={
                          homeAnchorContext ? homeAnchorContext.posts : posts
                        }
                        currentUserId={user?.id ?? null}
                        preferredLanguages={activePreferredLanguages}
                        currentUserPinnedCount={
                          user ? myPinnedPostIds.length : undefined
                        }
                        focusedPostId={focusedPostId}
                        readingMarkerDividerPostId={
                          homeAnchorContext
                            ? homeAnchorContext.resolvedAnchorId
                            : homeMarkerResolution &&
                                !homeMarkerResolution.offPage
                              ? homeMarkerResolution.targetItemId
                              : null
                        }
                        readingMarkerFallbackByTimestamp={
                          homeAnchorContext
                            ? homeAnchorContext.fallbackByTimestamp
                            : Boolean(homeMarkerResolution?.fallbackByTimestamp)
                        }
                        readingMarkerNewerCount={
                          homeAnchorContext
                            ? homeAnchorContext.newerCount
                            : homeMarkerResolution &&
                                !homeMarkerResolution.offPage &&
                                homeMarkerResolution.index > 0
                              ? homeMarkerResolution.index
                              : undefined
                        }
                        hiddenPostIds={hiddenPostIds}
                        pendingHidePostIds={pendingHidePostIds}
                        hidden={activeNav !== 'feed'}
                        total={
                          homeAnchorContext
                            ? Math.max(
                                total,
                                homeAnchorContext.posts.length +
                                  (homeAnchorContext.hasOlder ? 1 : 0),
                              )
                            : total
                        }
                        baseOffset={homeAnchorContext ? 0 : baseOffset}
                        hasMore={
                          homeAnchorContext
                            ? homeAnchorContext.hasOlder
                            : hasMore
                        }
                        loadingMore={
                          homeAnchorContext
                            ? homeAnchorLoadingOlder
                            : loadingMore
                        }
                        loadMoreError={
                          homeAnchorContext
                            ? homeAnchorLoadMoreError
                            : loadMoreError
                        }
                        nextPageHref={
                          homeAnchorContext
                            ? homeAnchorContext.hasOlder
                              ? nextPageHref
                              : null
                            : nextPageHref
                        }
                        onLoadMore={
                          homeAnchorContext
                            ? handleLoadOlderAnchorPosts
                            : loadMorePosts
                        }
                        onOpen={openPostDetail}
                        onReplyPost={handleRequestReplyPost}
                        onToggleLike={handleToggleLike}
                        onToggleBookmark={handleToggleBookmark}
                        onManageBookmarkCollections={
                          handleManageBookmarkCollections
                        }
                        onToggleRepost={handleToggleRepost}
                        onQuotePost={handleRequestQuotePost}
                        onDetachQuote={handleDetachQuote}
                        onRestoreQuote={handleRestoreQuote}
                        onShareViaDm={handleRequestShareViaDm}
                        onPostShared={handlePostSharedCount}
                        onRequireAuth={requireAuthThen}
                        onPollUpdated={handlePollUpdated}
                        onToast={showToast}
                        onOpenAuthor={goUserProfile}
                        onSelectTag={handleToggleTopicTag}
                        onAddAuthorToList={handleAddAuthorToList}
                        onToggleMuteThread={handleToggleMuteThread}
                        onHidePost={handleHidePost}
                        onUnhidePost={handleUnhidePost}
                        onMuteAuthor={handleMuteAuthor}
                        onBlockAuthor={handleBlockAuthor}
                        onReportPost={handleReportPost}
                        onEditPost={handleEditPost}
                        onDeleteAndRedraftPost={handleDeleteAndRedraftPost}
                        onDeletePost={handleDeletePost}
                        onTogglePin={handleTogglePin}
                        onViewHistory={handleViewHistory}
                      />
                    )}
                  </div>
                )}

                {activeNav === 'search' && (
                  <React.Suspense fallback={<ViewFallback />}>
                    <SearchResultsView
                      query={activeQuery}
                      activeTab={searchTab}
                      authorFilter={authorFilter}
                      sinceFilter={sinceFilter}
                      untilFilter={untilFilter}
                      langFilter={langFilter}
                      hasFilter={hasFilter}
                      excludeFilter={excludeFilter}
                      mentionsFilter={mentionsFilter}
                      domainFilter={domainFilter}
                      sort={sort}
                      isAuthenticated={isAuthenticated}
                      currentUser={user}
                      currentUserId={user?.id ?? null}
                      preferredLanguages={activePreferredLanguages}
                      currentUserPinnedCount={
                        user ? myPinnedPostIds.length : undefined
                      }
                      hiddenPostIds={hiddenPostIds}
                      pendingHidePostIds={pendingHidePostIds}
                      shareSync={shareSync}
                      postSync={postSync}
                      deletedPostSync={deletedPostSync}
                      authRevision={authRevision}
                      isCurrentSearchSaved={isCurrentSearchSaved}
                      saveCurrentSearchDisabled={saveCurrentSearchPending}
                      mobileSearchBoxProps={mobileSearchBoxProps}
                      isTopicFollowed={isTopicFollowed}
                      isTopicFollowPending={isTopicFollowPending}
                      onToggleTopicFollow={handleToggleTopicFollow}
                      onSelectTab={handleSelectSearchTab}
                      onChangeSort={handleChangeSearchSort}
                      onClearSearch={handleClearSearch}
                      onClearAuthorFilter={handleClearAuthorFilter}
                      onClearSinceFilter={handleClearSinceFilter}
                      onClearUntilFilter={handleClearUntilFilter}
                      onClearLangFilter={handleClearLangFilter}
                      onRemoveHasFilterItem={handleRemoveHasFilterItem}
                      onClearExcludeFilter={handleClearExcludeFilter}
                      onClearMentionsFilter={handleClearMentionsFilter}
                      onClearDomainFilter={handleClearDomainFilter}
                      onToggleSaveCurrentSearch={handleToggleSaveCurrentSearch}
                      onResetAllFilters={resetAllFilters}
                      onBackToFeed={handleGoFeed}
                      onOpenPost={openPostDetail}
                      onReplyPost={handleRequestReplyPost}
                      onManageBookmarkCollections={
                        handleManageBookmarkCollections
                      }
                      onQuotePost={handleRequestQuotePost}
                      onDetachQuote={handleDetachQuote}
                      onRestoreQuote={handleRestoreQuote}
                      onShareViaDm={handleRequestShareViaDm}
                      onPostShared={handlePostSharedCount}
                      onLikeChanged={handlePostLikeChanged}
                      onBookmarkChanged={handlePostBookmarkChanged}
                      onRepostChanged={handlePostRepostChanged}
                      onPollUpdated={handlePollUpdated}
                      onOpenUserProfile={goUserProfile}
                      onOpenTopic={selectTopicTag}
                      onOpenCuratedList={goCuratedList}
                      onOpenStarterPack={goStarterPack}
                      onListSubscriptionChanged={
                        handleSearchListSubscriptionChanged
                      }
                      onAddAuthorToList={handleAddAuthorToList}
                      onToggleMuteThread={handleToggleMuteThread}
                      onHidePost={handleHidePost}
                      onUnhidePost={handleUnhidePost}
                      onMuteAuthor={handleMuteAuthor}
                      onBlockAuthor={handleBlockAuthor}
                      onReportPost={handleReportPost}
                      onEditPost={handleEditPost}
                      onDeleteAndRedraftPost={handleDeleteAndRedraftPost}
                      onDeletePost={handleDeletePost}
                      onTogglePin={handleTogglePin}
                      onViewHistory={handleViewHistory}
                      onRequireAuth={requireAuthThen}
                      onToast={showToast}
                    />
                  </React.Suspense>
                )}

                {hasAnySecondaryViewMounted && (
                  <CommunitySecondaryViews
                    activeNav={activeNav}
                    isBookmarksMounted={isBookmarksMounted}
                    isMobileImmersiveChat={isMobileImmersiveChat}
                    user={user}
                    currentUserPinnedCount={
                      user ? myPinnedPostIds.length : undefined
                    }
                    authLoaded={authLoaded}
                    authRevision={authRevision}
                    isAdmin={isAdmin}
                    detailPostId={detailPostId}
                    detailCommentId={detailCommentId}
                    detailInitialEditMode={detailInitialEditMode}
                    detailInitialFocusReply={detailInitialFocusReply}
                    detailInitialOpenHistory={detailInitialOpenHistory}
                    shareSync={shareSync}
                    postSync={postSync}
                    discoverTopics={discoverTopics}
                    bookmarksRefreshKey={bookmarksRefreshKey}
                    curatedListRefreshKey={curatedListRefreshKey}
                    topicsPage={topicsPage}
                    starterPacksPage={starterPacksPage}
                    viewingModerationListId={viewingModerationListId}
                    viewingStarterPackId={viewingStarterPackId}
                    viewingCuratedListId={viewingCuratedListId}
                    messagePeerId={messagePeerId}
                    onEditModeConsumed={() => setDetailInitialEditMode(false)}
                    onFocusReplyConsumed={() =>
                      setDetailInitialFocusReply(false)
                    }
                    onOpenHistoryConsumed={() =>
                      setDetailInitialOpenHistory(false)
                    }
                    onClosePostDetail={closePostDetail}
                    onGoFeed={handleGoFeed}
                    onOpenPost={openPostDetail}
                    onRequireAuth={requireAuthThen}
                    onSyncUpdatedPost={syncUpdatedPost}
                    onPostDeleted={(deletedId) => {
                      if (myPinnedPostIdsRef.current.includes(deletedId)) {
                        syncMyPinnedPostIds(
                          myPinnedPostIdsRef.current.filter(
                            (id) => id !== deletedId,
                          ),
                        );
                      }
                      removePost(deletedId, true);
                      setDeletedPostSync((prev) => ({
                        postId: deletedId,
                        seq: (prev?.seq ?? 0) + 1,
                      }));
                      setBookmarksRefreshKey((k) => k + 1);
                      setCuratedListRefreshKey((k) => k + 1);
                      setProfileRefreshKey((k) => k + 1);
                      setDiscoverRefreshKey((k) => k + 1);
                    }}
                    onQuotePost={handleRequestQuotePost}
                    onDetachQuote={handleDetachQuote}
                    onRestoreQuote={handleRestoreQuote}
                    onQuoteDetachedChange={handleQuoteDetachedChange}
                    onShareViaDm={handleRequestShareViaDm}
                    onPostShared={handlePostSharedCount}
                    onToast={showToast}
                    onOpenUserProfile={goUserProfile}
                    onOpenSafetyLists={handleOpenSafetyLists}
                    onSelectTagFromAnyView={handleSelectTagFromAnyView}
                    onDetailPostMetaChange={(meta) =>
                      setDetailPostMeta({
                        postId: meta.postId,
                        title: meta.title,
                        description: meta.description ?? null,
                        notFound: Boolean(meta.notFound),
                        visibility: meta.visibility,
                        authorNoindex: Boolean(meta.authorNoindex),
                        hasContentProtection: Boolean(
                          meta.hasContentProtection,
                        ),
                      })
                    }
                    onBookmarkChanged={handlePostBookmarkChanged}
                    onManageBookmarkCollections={
                      handleManageBookmarkCollections
                    }
                    onLikeChanged={handlePostLikeChanged}
                    onPollUpdated={handlePollUpdated}
                    onAddAuthorToList={handleAddAuthorToList}
                    onMuteAuthor={handleMuteAuthor}
                    onBlockAuthor={handleBlockAuthor}
                    onReportPost={handleReportPost}
                    onReportTarget={setFeedReportTarget}
                    onEditPost={handleEditPost}
                    onDeleteAndRedraftPost={handleDeleteAndRedraftPost}
                    onDeletePost={handleDeletePost}
                    onTogglePin={handleTogglePin}
                    onViewHistory={handleViewHistory}
                    onChangeTopicsPage={goTopicsIndex}
                    onTopicsPaginationMetaChange={setTopicsPaginationMeta}
                    onChangeStarterPacksPage={goStarterPacksIndex}
                    onStarterPacksPaginationMetaChange={
                      setStarterPacksPaginationMeta
                    }
                    onOpenStarterPack={goStarterPack}
                    onStarterPackMetaChange={setViewingStarterPackMeta}
                    onStarterPackFollowStateChanged={() => {
                      setProfileRefreshKey((k) => k + 1);
                      setDiscoverRefreshKey((k) => k + 1);
                    }}
                    onOpenListManager={(listId) => {
                      setListsManagerInitialId(listId);
                      setListsManagerOpen(true);
                    }}
                    onCuratedListMetaChange={setViewingCuratedListMeta}
                    onListSubscriptionChanged={() => {
                      void loadUserLists();
                    }}
                    onNotificationsUnreadUpdated={setNotificationsUnread}
                    onGoNotifications={goNotifications}
                    onMessagesUnreadUpdated={setMessagesUnread}
                    onActiveMessagePeerChange={setHasActiveMessagePeer}
                    onGoMessages={handleGoMessagesRoot}
                  />
                )}

                {activeNav === 'not_found' && (
                  <div className="pt-5">
                    <React.Suspense fallback={<ViewFallback />}>
                      <NotFoundView
                        density="page"
                        currentPath={notFoundPath}
                        primaryAction={{
                          label: '返回社区首页',
                          href: '/',
                          onClick: handleNotFoundGoHome,
                          variant: 'gradient',
                          testId: 'not-found-go-home-btn',
                        }}
                        secondaryActions={[
                          {
                            label: '返回上一页',
                            onClick: handleNotFoundGoBack,
                            variant: 'outline',
                            testId: 'not-found-go-back-btn',
                          },
                          {
                            label: '浏览热门话题',
                            href: buildTopicsIndexHref(1),
                            onClick: () => goTopicsIndex(1),
                            variant: 'outline',
                            testId: 'not-found-go-topics-btn',
                          },
                        ]}
                      />
                    </React.Suspense>
                  </div>
                )}

                {isProfileMounted && (
                  <div
                    className={cn('pt-5', activeNav !== 'profile' && 'hidden')}
                  >
                    {resolvedProfileId ? (
                      <React.Suspense fallback={<ViewFallback />}>
                        <ProfileView
                          hidden={activeNav !== 'profile'}
                          userId={resolvedProfileId}
                          currentUser={user}
                          refreshKey={profileRefreshKey}
                          shareSync={shareSync}
                          postSync={postSync}
                          onRequireAuth={requireAuthThen}
                          onGoHome={handleGoFeed}
                          onOpenEditProfile={handleOpenEditProfile}
                          onOpenSafetyLists={handleOpenSafetyLists}
                          onOpenAccountSecurity={handleOpenAccountSecurity}
                          onOpenDataExport={handleOpenDataExport}
                          onOpenPost={openPostDetail}
                          onOpenUserProfile={goUserProfile}
                          onOpenStarterPack={goStarterPack}
                          onOpenCuratedList={goCuratedList}
                          onManageOwnLists={() => {
                            setListsManagerInitialId(null);
                            setListsManagerOpen(true);
                          }}
                          onOpenModerationList={goModerationList}
                          onSelectTag={handleSelectTagFromAnyView}
                          onStartMessage={handleProfileStartMessage}
                          onQuotePost={handleRequestQuotePost}
                          onDetachQuote={handleDetachQuote}
                          onRestoreQuote={handleRestoreQuote}
                          onShareViaDm={handleRequestShareViaDm}
                          onPostShared={handlePostSharedCount}
                          onToast={showToast}
                          onAddAuthorToList={handleAddAuthorToList}
                          onMuteAuthor={handleMuteAuthor}
                          onBlockAuthor={handleBlockAuthor}
                          onReportPost={handleReportPost}
                          onEditPost={handleEditPost}
                          onDeleteAndRedraftPost={handleDeleteAndRedraftPost}
                          onDeletePost={handleDeletePost}
                          onViewHistory={handleViewHistory}
                          onUserListsChanged={handleProfileUserListsChanged}
                          onLikeChanged={handlePostLikeChanged}
                          onBookmarkChanged={handlePostBookmarkChanged}
                          onManageBookmarkCollections={
                            handleManageBookmarkCollections
                          }
                          onPollUpdated={handlePollUpdated}
                          onPinChanged={handleProfilePinChanged}
                          onCurrentUserUpdated={handleProfileCurrentUserUpdated}
                          onProfileLoaded={handleProfileLoaded}
                        />
                      </React.Suspense>
                    ) : authLoaded ? (
                      <AuthGateCard
                        icon={<UserIcon className="h-10 w-10 text-ink-muted" />}
                        title="登录后查看个人主页"
                        description="管理个人头像、简介、关注与粉丝，以及历史互动记录"
                        onLogin={goMyProfile}
                      />
                    ) : (
                      <ViewFallback />
                    )}
                  </div>
                )}
              </ErrorBoundary>
            </main>

            {isDiscoverSidebarMounted && (
              <div
                ref={rightSidebarRef}
                className={cn(
                  'hidden lg:h-full lg:shrink-0 lg:pl-6 lg:pr-8',
                  (activeNav === 'feed' || activeNav === 'search') &&
                    'lg:block',
                )}
              >
                <ErrorBoundary
                  variant="section"
                  resetKeys={[discoverRefreshKey, activeNav]}
                >
                  <React.Suspense
                    fallback={
                      <aside
                        aria-hidden="true"
                        className="hidden lg:block lg:w-[310px] lg:shrink-0"
                      />
                    }
                  >
                    <DiscoverSidebar
                      {...sharedDiscoverCardProps}
                      hidden={activeNav !== 'feed' && activeNav !== 'search'}
                      searchDraftStore={searchDraftStore}
                      searchInputRef={desktopSearchInputRef}
                      activeQuery={activeQuery}
                      authorFilter={authorFilter}
                      sinceFilter={sinceFilter}
                      untilFilter={untilFilter}
                      langFilter={langFilter}
                      hasFilter={hasFilter}
                      excludeFilter={excludeFilter}
                      mentionsFilter={mentionsFilter}
                      domainFilter={domainFilter}
                      savedSearchesStore={savedSearchesStore}
                      onOpenSuggestions={ensureSavedSearchesLoaded}
                      onRetrySavedSearches={loadSavedSearches}
                      recentSearches={recentSearches}
                      onSelectSavedSearch={handleApplySearchSuggestion}
                      onDeleteSavedSearch={handleDeleteSavedSearch}
                      deletingSavedSearchId={deletingSavedSearchId}
                      isSavedSearchPinnedToHome={isSavedSearchPinnedToHome}
                      isSavedSearchPinPending={isSavedSearchPinPending}
                      onTogglePinSavedSearchToHome={
                        handleTogglePinSavedSearchToHome
                      }
                      onSelectRecentSearch={handleApplySearchSuggestion}
                      onRemoveRecentSearch={handleRemoveRecentSearch}
                      onClearRecentSearches={handleClearRecentSearches}
                      canSaveCurrentSearch={hasNonTagFilters}
                      isCurrentSearchSaved={Boolean(matchedSavedSearch)}
                      saveCurrentSearchPending={
                        saveSearchPending ||
                        Boolean(
                          matchedSavedSearch &&
                            deletingSavedSearchId === matchedSavedSearch.id,
                        )
                      }
                      onToggleSaveCurrentSearch={handleToggleSaveCurrentSearch}
                      onSearchSubmit={handleSearchSubmit}
                      onClearSearch={handleClearSearch}
                      onClearActiveQueryOnEmpty={handleClearActiveQueryOnEmpty}
                      onApplyStructuredFilters={applyStructuredFilters}
                      onOpenShortcutsHelp={handleOpenShortcutsHelp}
                    />
                  </React.Suspense>
                </ErrorBoundary>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Desktop Right Outer Margin Spacer */}
      <div
        ref={rightMarginRef}
        aria-hidden="true"
        className="hidden md:block flex-1 h-full"
      />

      {/* Mobile Bottom Navigation */}
      {!isMobileImmersiveChat && (
        <nav
          aria-label="移动端导航"
          className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-around border-t border-line-subtle bg-surface/95 pt-2 pb-safe-2 backdrop-blur-xl md:hidden"
        >
          {primaryNavItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeNav === item.key;
            const unreadCount = item.unreadCount ?? 0;
            return (
              <a
                key={item.key}
                href={item.href}
                aria-current={isActive ? 'page' : undefined}
                onClick={(e) => handleClientNavigation(e, item.onSelect)}
                className={cn(
                  'relative flex flex-col items-center gap-0.5 px-3 py-1 text-[11px] font-semibold',
                  isActive ? 'text-accent-text' : 'text-ink-secondary',
                )}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
                <span>{item.label}</span>
                {unreadCount > 0 && item.unreadSrText && (
                  <>
                    <span
                      aria-hidden="true"
                      className="absolute right-1.5 top-0.5 h-2 w-2 rounded-full bg-danger"
                    />
                    <span className="sr-only">{item.unreadSrText}</span>
                  </>
                )}
              </a>
            );
          })}
        </nav>
      )}

      {hasAnyDialogOpen && (
        <React.Suspense fallback={<DialogLoadingFallback />}>
          <CommunityDialogsHost
            user={user}
            accounts={accounts}
            switchingAccountId={switchingAccountId}
            activeNav={activeNav}
            sort={sort}
            activeTag={activeTag}
            activeQuery={activeQuery}
            authorFilter={authorFilter}
            sinceFilter={sinceFilter}
            untilFilter={untilFilter}
            langFilter={langFilter}
            hasFilter={hasFilter}
            excludeFilter={excludeFilter}
            mentionsFilter={mentionsFilter}
            domainFilter={domainFilter}
            activeListId={activeListId}
            sharedDiscoverCardProps={sharedDiscoverCardProps}
            authOpen={authOpen}
            authMode={authMode}
            authPromptContext={authPromptContext}
            pendingAction={pendingAction}
            onAuthOpenChange={setAuthOpen}
            onClearPendingAction={clearAuthPromptState}
            onboardingOpen={onboardingOpen}
            onboardingInitialStep={onboardingInitialStep}
            onboardingEntrySource={onboardingEntrySource}
            onOnboardingOpenChange={setOnboardingOpen}
            onOpenOnboardingFromSignup={(initialStep) => {
              setOnboardingInitialStep(initialStep);
              setOnboardingEntrySource('signup');
              setOnboardingOpen(true);
            }}
            onReloadFollowedTopics={reloadFollowedTopics}
            composeOpen={composeOpen}
            quotingPost={quotingPost}
            composeRedraftPayload={composeRedraftPayload}
            onComposeOpenChange={(open) => {
              setComposeOpen(open);
              if (!open) {
                setQuotingPost(null);
                setComposeRedraftPayload(null);
              }
            }}
            onPostCreated={handlePostCreated}
            shareDmPost={shareDmPost}
            onCloseShareDm={() => setShareDmPost(null)}
            onPostSharedCount={handlePostSharedCount}
            replyingPost={replyingPost}
            onCloseReplyingPost={() => setReplyingPost(null)}
            onQuickReplyOptimisticStart={handleQuickReplyOptimisticStart}
            onQuickReplyOptimisticRollback={handleQuickReplyOptimisticRollback}
            onQuickReplySucceeded={handleQuickReplySucceeded}
            profileOpen={profileOpen}
            onProfileOpenChange={setProfileOpen}
            mobileAccountOpen={mobileAccountOpen}
            onMobileAccountOpenChange={setMobileAccountOpen}
            accountsLoading={accountsLoading}
            accountsError={accountsError}
            onRetryAccounts={refreshAccounts}
            onSwitchAccount={handleSwitchAccount}
            onAddAccount={() => {
              clearAuthPromptState();
              setAuthMode('add');
              setAuthOpen(true);
            }}
            onViewProfile={goMyProfile}
            onLogout={handleLogout}
            safetyListsOpen={safetyListsOpen}
            safetyListsTab={safetyListsTab}
            onSafetyListsOpenChange={setSafetyListsOpen}
            onOpenSafetyLists={handleOpenSafetyLists}
            accountSecurityOpen={accountSecurityOpen}
            accountSecurityTab={accountSecurityTab}
            onAccountSecurityOpenChange={setAccountSecurityOpen}
            onOpenAccountSecurity={handleOpenAccountSecurity}
            dataExportOpen={dataExportOpen}
            onDataExportOpenChange={setDataExportOpen}
            discoverDrawerOpen={discoverDrawerOpen}
            onDiscoverDrawerOpenChange={setDiscoverDrawerOpen}
            feedMuteTarget={feedMuteTarget}
            onCloseFeedMuteTarget={() => setFeedMuteTarget(null)}
            feedBlockTarget={feedBlockTarget}
            onCloseFeedBlockTarget={() => setFeedBlockTarget(null)}
            feedReportTarget={feedReportTarget}
            onCloseFeedReportTarget={() => setFeedReportTarget(null)}
            editingPost={editingPost}
            onCloseEditingPost={() => setEditingPost(null)}
            onSyncUpdatedPost={syncUpdatedPost}
            historyPostId={historyPostId}
            onCloseHistoryPostId={() => setHistoryPostId(null)}
            deletingPost={deletingPost}
            onCloseDeletingPost={() => setDeletingPost(null)}
            redraftingPost={redraftingPost}
            onCloseRedraftingPost={() => setRedraftingPost(null)}
            onRedraftReady={(payload) => {
              if (
                activeNav === 'post' &&
                detailPostId === payload.sourcePostId
              ) {
                closePostDetail();
              }
              setQuotingPost(null);
              setComposeRedraftPayload(payload);
              setComposeOpen(true);
            }}
            onPostDeleted={(deletedId) => {
              if (myPinnedPostIdsRef.current.includes(deletedId)) {
                syncMyPinnedPostIds(
                  myPinnedPostIdsRef.current.filter((id) => id !== deletedId),
                );
              }
              removePost(deletedId, true);
              setDeletedPostSync((prev) => ({
                postId: deletedId,
                seq: (prev?.seq ?? 0) + 1,
              }));
              setBookmarksRefreshKey((k) => k + 1);
              setCuratedListRefreshKey((k) => k + 1);
              setProfileRefreshKey((k) => k + 1);
              setDiscoverRefreshKey((k) => k + 1);
            }}
            listsManagerOpen={listsManagerOpen}
            listsManagerInitialId={listsManagerInitialId}
            onListsManagerOpenChange={setListsManagerOpen}
            onSelectListTimeline={selectUserList}
            onOpenCuratedList={goCuratedList}
            onUserListsReplaced={(nextLists, deletedListId) => {
              setUserLists(nextLists);
              void loadHomePinnedTabs();
              setCuratedListRefreshKey((k) => k + 1);
              if (deletedListId && activeListIdRef.current === deletedListId) {
                clearActiveList();
              } else if (activeListIdRef.current || sort === 'following') {
                feedLoadedKeyRef.current = null;
                void loadPosts();
              }
            }}
            addToListTarget={addToListTarget}
            onCloseAddToListTarget={() => setAddToListTarget(null)}
            onAddToListChanged={() => {
              void loadUserLists();
              setCuratedListRefreshKey((k) => k + 1);
              if (activeListIdRef.current || sort === 'following') {
                feedLoadedKeyRef.current = null;
                void loadPosts();
              }
            }}
            bookmarkCollectionTarget={bookmarkCollectionTarget}
            onCloseBookmarkCollectionTarget={() =>
              setBookmarkCollectionTarget(null)
            }
            onBookmarkCollectionMembershipChanged={
              handleBookmarkCollectionMembershipChanged
            }
            shortcutsHelpOpen={shortcutsHelpOpen}
            onShortcutsHelpOpenChange={setShortcutsHelpOpen}
            globalSearchOpen={globalSearchOpen}
            onGlobalSearchOpenChange={setGlobalSearchOpen}
            globalSearchBoxProps={globalSearchBoxProps}
            globalSearchRestoreFocusTarget={globalSearchRestoreFocusTarget}
            onUserUpdated={setUser}
            onRefreshAccounts={refreshAccounts}
            onLoadUnreadSummary={loadUnreadSummary}
            onApplyAccountTransition={applyAccountTransition}
            onBumpProfileRefresh={() => setProfileRefreshKey((k) => k + 1)}
            onBumpDiscoverRefresh={() => setDiscoverRefreshKey((k) => k + 1)}
            onBumpAuthRevision={() => setAuthRevision((r) => r + 1)}
            onChangeFeedSort={changeFeedSort}
            onReloadFeed={() => {
              feedLoadedKeyRef.current = null;
              void loadPosts();
            }}
            onOpenUserProfile={goUserProfile}
            onOpenPostDetail={openPostDetail}
            onOpenModerationList={goModerationList}
            onToast={showToast}
          />
        </React.Suspense>
      )}
    </div>
  );
}
