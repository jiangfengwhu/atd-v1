import { FEED_PAGE_SIZE } from '@shared/feed';
import { formatLanguageLabel } from '@shared/languages';
import { extractPostHeadline } from '@shared/post-headline';
import {
  buildSavedSearchNormalizedKey,
  hasSearchCriteria,
  type SearchCriteria,
} from '@shared/saved-searches';
import {
  Bell,
  Bookmark,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Compass,
  Download,
  Edit3,
  Flame,
  Globe,
  Hash,
  Image as ImageIcon,
  List,
  Lock,
  LogIn,
  LogOut,
  MessageSquare,
  Pin,
  PinOff,
  Plus,
  RefreshCw,
  Search,
  Settings,
  Shield,
  ShieldCheck,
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
import type { DiscoverCardsProps } from '@/components/DiscoverSidebar';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import {
  FeedFilterTrigger,
  type StructuredFilterValues,
} from '@/components/FeedFilterTrigger';
import { FeedPostList } from '@/components/FeedPostList';
import { InlinePostComposerFacade } from '@/components/InlinePostComposerFacade';
import type { MuteTarget } from '@/components/MuteOptionsDialog';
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
import { Input } from '@/components/ui/input';
import { useToast } from '@/components/ui/toast';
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
  type AccountMenuActionId,
  getAccountMenuItemTestId,
  SHARED_ACCOUNT_MENU_ITEMS,
} from '@/lib/accountMenu';
import {
  type AccountSummary,
  ApiError,
  api,
  type PollSummary,
  type PostItem,
  type QuotedPostSummary,
  type RecommendedUserItem,
  resetUnauthorizedThrottle,
  type SavedSearchItem,
  subscribeUnauthorized,
  type TrendingTopicItem,
  type UserListItem,
  type UserProfile,
} from '@/lib/api';
import {
  type ComposerInitialHandoff,
  hasLocalInlineComposerDraft,
} from '@/lib/inlineComposerDraftCheck';
import { navigateToPath } from '@/lib/navigation';
import {
  getAdminSessionCacheKey,
  shouldRefreshDiscoverForPostUpdate,
} from '@/lib/postDetailOrchestration';
import { realtimeClient } from '@/lib/realtime';
import {
  type ActiveNav,
  buildFeedBrowserUrl,
  buildFeedHref,
  buildModerationListHref,
  buildPostHref,
  buildStarterPackHref,
  buildTopicRssHref,
  buildTopicsIndexHref,
  buildUserHref,
  type FeedBrowserUrlOptions,
  type FeedSort,
  handleClientNavigation,
  parseRouteLocation,
  resolveCanonicalPath,
  resolveCommunityPageTitle,
} from '@/lib/routes';
import {
  applyThreadMuteStateToPosts,
  emitSafetySync,
  filterPostsExcludingSafetyUser,
  isModerationListSafetyAction,
  isMutedWordSafetyAction,
  isThreadMuteSafetyAction,
  useSafetySync,
} from '@/lib/safetySync';
import {
  clearRecentSearches,
  filterSearchSuggestions,
  type RecentSearchItem,
  readRecentSearches,
  recordRecentSearch,
  removeRecentSearch,
  subscribeRecentSearches,
} from '@/lib/searchHistoryStorage';
import { setUserHoverCardViewer } from '@/lib/userHoverCardCache';
import { cn } from '@/lib/utils';

const FEED_SORT_LINKS: ReadonlyArray<{
  sort: Extract<FeedSort, 'latest' | 'hot'>;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { sort: 'latest', label: '最新', icon: Clock },
  { sort: 'hot', label: '最热', icon: Flame },
];

const AuthDialog = React.lazy(() =>
  import('@/components/AuthDialog').then((m) => ({ default: m.AuthDialog })),
);
const DiscoverSidebar = React.lazy(() =>
  import('@/components/DiscoverSidebar').then((m) => ({
    default: m.DiscoverSidebar,
  })),
);
const FeedFilterPanel = React.lazy(() =>
  import('@/components/FeedFilterPanel').then((m) => ({
    default: m.FeedFilterPanel,
  })),
);
const SearchSuggestionsDropdown = React.lazy(() =>
  import('@/components/SearchSuggestionsDropdown').then((m) => ({
    default: m.SearchSuggestionsDropdown,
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
const TopicsHubView = React.lazy(() =>
  import('@/components/TopicsHubView').then((m) => ({
    default: m.TopicsHubView,
  })),
);
const BookmarksView = React.lazy(() =>
  import('@/components/BookmarksView').then((m) => ({
    default: m.BookmarksView,
  })),
);
const ComposeDialog = React.lazy(() =>
  import('@/components/ComposeDialog').then((m) => ({
    default: m.ComposeDialog,
  })),
);
const ConfirmDialog = React.lazy(() =>
  import('@/components/ConfirmDialog').then((m) => ({
    default: m.ConfirmDialog,
  })),
);
const EditPostDialog = React.lazy(() =>
  import('@/components/EditPostDialog').then((m) => ({
    default: m.EditPostDialog,
  })),
);
const KeyboardShortcutsDialog = React.lazy(() =>
  import('@/components/KeyboardShortcutsDialog').then((m) => ({
    default: m.KeyboardShortcutsDialog,
  })),
);
const PostEditHistoryDialog = React.lazy(() =>
  import('@/components/PostEditHistoryDialog').then((m) => ({
    default: m.PostEditHistoryDialog,
  })),
);
const MessagesView = React.lazy(() =>
  import('@/components/MessagesView').then((m) => ({
    default: m.MessagesView,
  })),
);
const MobileAccountDialog = React.lazy(() =>
  import('@/components/MobileAccountDialog').then((m) => ({
    default: m.MobileAccountDialog,
  })),
);
const MobileDiscoverDrawer = React.lazy(() =>
  import('@/components/MobileDiscoverDrawer').then((m) => ({
    default: m.MobileDiscoverDrawer,
  })),
);
const MuteOptionsDialog = React.lazy(() =>
  import('@/components/MuteOptionsDialog').then((m) => ({
    default: m.MuteOptionsDialog,
  })),
);
const ReportDialog = React.lazy(() =>
  import('@/components/ReportDialog').then((m) => ({
    default: m.ReportDialog,
  })),
);
const NotificationPreferencesDialog = React.lazy(() =>
  import('@/components/NotificationPreferencesDialog').then((m) => ({
    default: m.NotificationPreferencesDialog,
  })),
);
const NotificationsView = React.lazy(() =>
  import('@/components/NotificationsView').then((m) => ({
    default: m.NotificationsView,
  })),
);
const OnboardingWizardDialog = React.lazy(() =>
  import('@/components/OnboardingWizardDialog').then((m) => ({
    default: m.OnboardingWizardDialog,
  })),
);
const StarterPackSelector = React.lazy(() =>
  import('@/components/StarterPackSelector').then((m) => ({
    default: m.StarterPackSelector,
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
const PostDetailView = React.lazy(() =>
  import('@/components/PostDetailView').then((m) => ({
    default: m.PostDetailView,
  })),
);
const ProfileDialog = React.lazy(() =>
  import('@/components/ProfileDialog').then((m) => ({
    default: m.ProfileDialog,
  })),
);
const ProfileView = React.lazy(() =>
  import('@/components/ProfileView').then((m) => ({ default: m.ProfileView })),
);
const SafetyListsDialog = React.lazy(() =>
  import('@/components/SafetyListsDialog').then((m) => ({
    default: m.SafetyListsDialog,
  })),
);
const AccountSecurityDialog = React.lazy(() =>
  import('@/components/AccountSecurityDialog').then((m) => ({
    default: m.AccountSecurityDialog,
  })),
);
const DataExportDialog = React.lazy(() =>
  import('@/components/DataExportDialog').then((m) => ({
    default: m.DataExportDialog,
  })),
);
const ShareViaDmDialog = React.lazy(() =>
  import('@/components/ShareViaDmDialog').then((m) => ({
    default: m.ShareViaDmDialog,
  })),
);
const AddToListDialog = React.lazy(() =>
  import('@/components/AddToListDialog').then((m) => ({
    default: m.AddToListDialog,
  })),
);
const UserListsManagerDialog = React.lazy(() =>
  import('@/components/UserListsManagerDialog').then((m) => ({
    default: m.UserListsManagerDialog,
  })),
);
const ModerationListDetailView = React.lazy(() =>
  import('@/components/ModerationListDetailView').then((m) => ({
    default: m.ModerationListDetailView,
  })),
);
const LazyAuthGateCard = React.lazy(() =>
  import('@/components/AuthGateCard').then((m) => ({
    default: m.AuthGateCard,
  })),
);
function AuthGateCard(props: AuthGateCardProps) {
  return (
    <React.Suspense fallback={<ViewFallback />}>
      <LazyAuthGateCard {...props} />
    </React.Suspense>
  );
}
const StarterPackDetailView = React.lazy(() =>
  import('@/components/StarterPackDetailView').then((m) => ({
    default: m.StarterPackDetailView,
  })),
);

export function CommunityPage() {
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
  const [authLoaded, setAuthLoaded] = React.useState(false);
  const [authRevision, setAuthRevision] = React.useState(0);
  const [isAdmin, setIsAdmin] = React.useState(false);
  const adminCheckKeyRef = React.useRef<string | null>(null);
  const lastLoadedDiscoverTopicsKeyRef = React.useRef<number | null>(null);
  const lastLoadedDiscoverUsersKeyRef = React.useRef<number | null>(null);
  const discoverUsersRequestIdRef = React.useRef(0);
  const isDesktopDiscoverViewport = useMediaQuery('(min-width: 1024px)');
  const [editingPost, setEditingPost] = React.useState<PostItem | null>(null);
  const [deletingPost, setDeletingPost] = React.useState<PostItem | null>(null);
  const [deletingPostBusy, setDeletingPostBusy] = React.useState(false);
  const [deletePostError, setDeletePostError] = React.useState<string | null>(
    null,
  );
  const [historyPostId, setHistoryPostId] = React.useState<string | null>(null);
  const [siteName, setSiteName] = React.useState('dev社区');

  const [activeNav, setActiveNav] = React.useState<ActiveNav>(
    initialRoute.view,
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
  const [messagePeerId, setMessagePeerId] = React.useState<string | null>(null);
  const [hasActiveMessagePeer, setHasActiveMessagePeer] = React.useState(false);
  const [messagesUnread, setMessagesUnread] = React.useState(0);
  const [notificationsUnread, setNotificationsUnread] = React.useState(0);
  const [profileRefreshKey, setProfileRefreshKey] = React.useState(0);
  const [bookmarksRefreshKey, setBookmarksRefreshKey] = React.useState(0);
  const [discoverRefreshKey, setDiscoverRefreshKey] = React.useState(0);

  const [searchInput, setSearchInput] = React.useState(initialRoute.query);
  const [activeQuery, setActiveQuery] = React.useState(initialRoute.query);
  const [authorFilter, setAuthorFilter] = React.useState(initialRoute.author);
  const [sinceFilter, setSinceFilter] = React.useState(initialRoute.since);
  const [untilFilter, setUntilFilter] = React.useState(initialRoute.until);
  const [langFilter, setLangFilter] = React.useState(initialRoute.lang);
  const [mobileFilterOpen, setMobileFilterOpen] = React.useState(false);
  const [activeTag, setActiveTag] = React.useState(initialRoute.activeTag);
  const [activeListId, setActiveListId] = React.useState(initialRoute.listId);
  const [sort, setSort] = React.useState<FeedSort>(initialRoute.sort);
  const [page, setPage] = React.useState(initialRoute.page);
  const [topicsPage, setTopicsPage] = React.useState(
    initialRoute.view === 'topics' ? initialRoute.page : 1,
  );
  const [profilePage, setProfilePage] = React.useState(
    initialRoute.view === 'profile' ? initialRoute.page : 1,
  );

  const [userLists, setUserLists] = React.useState<UserListItem[]>([]);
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
  const [focusedPostId, setFocusedPostId] = React.useState<string | null>(null);
  const [shortcutsHelpOpen, setShortcutsHelpOpen] = React.useState(false);
  const desktopSearchInputRef = React.useRef<HTMLInputElement | null>(null);
  const mobileSearchInputRef = React.useRef<HTMLInputElement | null>(null);
  const pendingFocusSearchRef = React.useRef(false);
  const [detailPostMeta, setDetailPostMeta] = React.useState<{
    postId: string;
    title: string | null;
    notFound: boolean;
  } | null>(null);
  const [viewingProfileMeta, setViewingProfileMeta] = React.useState<{
    userId: string;
    nickname: string | null;
    notFound: boolean;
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
  const shellRef = React.useRef<HTMLDivElement | null>(null);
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
  const [notificationSettingsOpen, setNotificationSettingsOpen] =
    React.useState(false);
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
    1 | 2
  >(1);
  const [onboardingEntrySource, setOnboardingEntrySource] = React.useState<
    'signup' | 'discover'
  >('signup');
  const [switchingAccountId, setSwitchingAccountId] = React.useState<
    string | null
  >(null);
  const [shareDmPost, setShareDmPost] = React.useState<PostItem | null>(null);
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
  const [feedBlocking, setFeedBlocking] = React.useState(false);
  const [feedBlockError, setFeedBlockError] = React.useState<string | null>(
    null,
  );
  const [shareSync, setShareSync] = React.useState<ShareSyncState | null>(null);
  const [postSync, setPostSync] = React.useState<PostSyncState | null>(null);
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
  const authorFilterRef = React.useRef<string>(authorFilter);
  authorFilterRef.current = authorFilter;
  const sinceFilterRef = React.useRef<string>(sinceFilter);
  sinceFilterRef.current = sinceFilter;
  const untilFilterRef = React.useRef<string>(untilFilter);
  untilFilterRef.current = untilFilter;
  const langFilterRef = React.useRef<string>(langFilter);
  langFilterRef.current = langFilter;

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

  const getBrowserUrlForView = React.useCallback(
    (
      nav: ActiveNav,
      profileId: string | null,
      currentUserId?: string,
      feedOpts?: FeedBrowserUrlOptions,
    ) => {
      if (nav === 'bookmarks') return '/bookmarks';
      if (nav === 'notifications') return '/notifications';
      if (nav === 'messages') return '/messages';
      if (nav === 'profile') {
        if (!profileId || profileId === 'me' || profileId === currentUserId) {
          return '/profile';
        }
        return buildUserHref(profileId, feedOpts?.page);
      }
      return buildFeedBrowserUrl({
        tag: feedOpts?.tag,
        listId: feedOpts?.listId,
        sort: feedOpts?.sort,
        query: feedOpts?.query,
        author: feedOpts?.author,
        since: feedOpts?.since,
        until: feedOpts?.until,
        page: feedOpts?.page,
      });
    },
    [],
  );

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

      setActiveNav(parsed.view);
      setViewingUserId(parsed.profileUserId);
      setViewingModerationListId(parsed.moderationListId);
      setViewingStarterPackId(parsed.starterPackId);
      setDetailPostId(parsed.detailPostId);
      setDetailCommentId(parsed.detailCommentId);
      if (parsed.view === 'feed' && !parsed.detailPostId) {
        setSearchInput(parsed.query);
        setActiveQuery(parsed.query);
        setAuthorFilter(parsed.author);
        setSinceFilter(parsed.since);
        setUntilFilter(parsed.until);
        setLangFilter(parsed.lang);
        setActiveTag(parsed.activeTag);
        setActiveListId(parsed.listId);
        setSort(parsed.sort);
        setPage(parsed.page);
      } else if (parsed.view === 'topics') {
        setTopicsPage(parsed.page);
      } else if (parsed.view === 'profile') {
        setProfilePage(parsed.page);
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [clearScrollSnapshot, normalizeProfileId]);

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
      const res = await api.getDiscoverTopics(8);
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
      const res = await api.getRecommendedUsers(5);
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

  const isDiscoverVisible = activeNav === 'feed' || discoverDrawerOpen;
  const isDiscoverUsersVisible =
    (isDesktopDiscoverViewport && activeNav === 'feed') || discoverDrawerOpen;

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

  const loadUserLists = React.useCallback(async () => {
    if (!userRef.current) {
      setUserLists([]);
      return;
    }
    setUserListsLoading(true);
    try {
      const res = await api.listUserLists();
      setUserLists(res.lists);
    } catch {
      // Ignore transient list fetch errors
    } finally {
      setUserListsLoading(false);
    }
  }, []);

  React.useEffect(() => {
    if (!user?.id) {
      setUserLists([]);
      return;
    }
    void loadUserLists();
  }, [user?.id, loadUserLists]);

  const activeList = React.useMemo(
    () => userLists.find((item) => item.id === activeListId) ?? null,
    [userLists, activeListId],
  );

  const pinnedLists = React.useMemo(
    () =>
      userLists
        .filter((item) => item.isPinned)
        .sort((a, b) => a.pinOrder - b.pinOrder),
    [userLists],
  );

  const [pinningListId, setPinningListId] = React.useState<string | null>(null);
  const pinnedTabRefs = React.useRef<Record<string, HTMLButtonElement | null>>(
    {},
  );

  React.useEffect(() => {
    if (!activeListId) return;
    if (!pinnedLists.some((item) => item.id === activeListId)) return;
    const activeTabEl = pinnedTabRefs.current[activeListId];
    activeTabEl?.scrollIntoView({
      behavior: 'smooth',
      inline: 'nearest',
      block: 'nearest',
    });
  }, [activeListId, pinnedLists]);

  const handleTogglePinList = React.useCallback(
    async (item: UserListItem) => {
      if (pinningListId) return;
      setPinningListId(item.id);
      try {
        const res = await api.updateUserList(item.id, {
          isPinned: !item.isPinned,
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
      } catch (err) {
        showToast(
          err instanceof ApiError ? err.message : '更新列表固定状态失败',
          'error',
        );
      } finally {
        setPinningListId(null);
      }
    },
    [pinningListId, showToast],
  );

  const unreadSummarySeqRef = React.useRef(0);

  const loadUnreadSummary = React.useCallback(
    async (loggedInUser: UserProfile | null) => {
      const seq = ++unreadSummarySeqRef.current;
      if (!loggedInUser) {
        setMessagesUnread(0);
        setNotificationsUnread(0);
        return;
      }
      try {
        const res = await api.getUnreadCount();
        if (seq !== unreadSummarySeqRef.current) return;
        setNotificationsUnread(res.notificationsUnread);
        setMessagesUnread(res.messagesUnread);
      } catch {
        // Ignore transient initialization failures
      }
    },
    [],
  );

  const refreshAccounts = React.useCallback(async () => {
    try {
      const res = await api.listAccounts();
      setAccounts(res.accounts);
    } catch {
      setAccounts([]);
    }
  }, []);

  const loadUser = React.useCallback(async () => {
    try {
      const [me, accountsRes] = await Promise.all([
        api.me(),
        api.listAccounts().catch(() => ({
          activeUserId: null,
          accounts: [] as AccountSummary[],
        })),
      ]);
      const loadedUser = me.authenticated ? me.user : null;
      setUserHoverCardViewer(loadedUser?.id ?? null);
      setUser(loadedUser);
      setAccounts(accountsRes.accounts);
      loadUnreadSummary(loadedUser);
    } catch {
      setUserHoverCardViewer(null);
      setUser(null);
      setAccounts([]);
      setMessagesUnread(0);
      setNotificationsUnread(0);
    } finally {
      setAuthLoaded(true);
    }
  }, [loadUnreadSummary]);

  const {
    items: posts,
    total,
    baseOffset,
    hasMore,
    loading,
    loadingMore,
    error,
    errorStatus,
    loadMoreError,
    loadInitial: loadInitialPosts,
    loadMore: loadMorePosts,
    reset: resetPosts,
    setItems: setPosts,
    prependItem: prependPost,
    removeItem: removePost,
  } = usePaginatedList<PostItem>({
    pageSize: FEED_PAGE_SIZE,
    initialLoading: initialRoute.view === 'feed',
    getId: (post) => post.id,
    defaultErrorMessage: '加载社区内容失败，请稍后重试',
    fetchPage: async (offset, limit) => {
      const res = await api.listPosts({
        q: activeQuery || undefined,
        tag: activeTag || undefined,
        author: authorFilter || undefined,
        since: sinceFilter || undefined,
        until: untilFilter || undefined,
        lang: langFilter || undefined,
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

  const currentFeedKey = `${sort}|${activeListId}|${activeQuery}|${authorFilter}|${sinceFilter}|${untilFilter}|${langFilter}|${activeTag}|${page}|${authRevision}|${authRequiredFeedKey}`;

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

  useSafetySync((event) => {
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
      isModerationListSafetyAction(event.action)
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

  React.useEffect(() => {
    let nextTitle: string | null = null;
    if (activeNav === 'post' && detailPostId) {
      if (detailPostMeta && detailPostMeta.postId === detailPostId) {
        if (detailPostMeta.title) {
          nextTitle = `${detailPostMeta.title} | ${siteName}`;
        } else if (detailPostMeta.notFound) {
          nextTitle = `帖子不存在 - ${siteName}`;
        }
      } else {
        const cachedPost = postsRef.current.find((p) => p.id === detailPostId);
        if (cachedPost) {
          const headline = extractPostHeadline(cachedPost.content, 60);
          nextTitle = `${headline} - ${cachedPost.author.nickname} | ${siteName}`;
        }
      }
    } else if (activeNav === 'profile') {
      const targetProfileId =
        viewingUserId === 'me' ? (user?.id ?? 'me') : viewingUserId;
      if (
        viewingProfileMeta &&
        targetProfileId &&
        viewingProfileMeta.userId === targetProfileId
      ) {
        if (viewingProfileMeta.nickname) {
          nextTitle = `${viewingProfileMeta.nickname}的主页 - ${siteName}`;
        } else if (viewingProfileMeta.notFound) {
          nextTitle = `用户不存在 - ${siteName}`;
        }
      } else if (
        user &&
        (!viewingUserId || viewingUserId === 'me' || viewingUserId === user.id)
      ) {
        nextTitle = `${user.nickname}的主页 - ${siteName}`;
      }
    } else {
      nextTitle = resolveCommunityPageTitle({
        activeNav,
        siteName,
        activeTag,
        sort,
        page,
        topicsPage,
      });
    }

    if (nextTitle && document.title !== nextTitle) {
      document.title = nextTitle;
    }

    const canonicalPath = resolveCanonicalPath({
      activeNav,
      detailPostId,
      viewingUserId,
      starterPackId: viewingStarterPackId,
      currentUserId: user?.id,
      activeTag,
      listId: activeListId,
      query: activeQuery,
      author: authorFilter,
      since: sinceFilter,
      until: untilFilter,
      lang: langFilter,
      sort,
      page:
        activeNav === 'topics'
          ? topicsPage
          : activeNav === 'profile'
            ? profilePage
            : page,
    });
    let canonicalLink = document.querySelector<HTMLLinkElement>(
      'link[rel="canonical"]',
    );
    if (canonicalPath === null) {
      canonicalLink?.remove();
    } else {
      const canonicalHref = `${window.location.origin}${canonicalPath}`;
      if (!canonicalLink) {
        canonicalLink = document.createElement('link');
        canonicalLink.rel = 'canonical';
        document.head.appendChild(canonicalLink);
      }
      if (canonicalLink.href !== canonicalHref) {
        canonicalLink.href = canonicalHref;
      }
    }

    const existingTopicRssLinks = Array.from(
      document.querySelectorAll<HTMLLinkElement>(
        'link[rel="alternate"][type="application/rss+xml"]',
      ),
    ).filter(
      (el) =>
        el.dataset.rssFeed === 'topic' ||
        /\/topics\/[^/]+\/rss\.xml$/i.test(el.getAttribute('href') ?? ''),
    );

    const trimmedTag = activeTag.trim();
    const shouldShowTopicRss =
      activeNav === 'feed' && !detailPostId && Boolean(trimmedTag);

    if (shouldShowTopicRss) {
      const topicRssHref = `${window.location.origin}${buildTopicRssHref(trimmedTag)}`;
      const topicRssTitle = `#${trimmedTag} - ${siteName} RSS`;
      const primaryLink =
        existingTopicRssLinks[0] ?? document.createElement('link');
      primaryLink.rel = 'alternate';
      primaryLink.type = 'application/rss+xml';
      primaryLink.dataset.rssFeed = 'topic';
      primaryLink.title = topicRssTitle;
      primaryLink.href = topicRssHref;
      if (!primaryLink.parentNode) {
        document.head.appendChild(primaryLink);
      }
      for (const extra of existingTopicRssLinks.slice(1)) {
        extra.remove();
      }
    } else {
      for (const stale of existingTopicRssLinks) {
        stale.remove();
      }
    }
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
    sort,
    page,
    topicsPage,
    profilePage,
    detailPostId,
    detailPostMeta,
    viewingProfileMeta,
    viewingUserId,
    viewingStarterPackId,
    user,
  ]);

  React.useEffect(() => {
    if (!user?.id) {
      realtimeClient.disconnect();
      return;
    }
    realtimeClient.disconnect();
    realtimeClient.connect();
    const unsubscribe = realtimeClient.subscribe((event) => {
      if (
        event.type === 'notification:new' ||
        event.type === 'notification:read'
      ) {
        setNotificationsUnread(event.unreadCount);
      } else if (
        event.type === 'dm:new' ||
        event.type === 'dm:read' ||
        event.type === 'dm:recalled'
      ) {
        setMessagesUnread(event.totalUnread);
      } else if (event.type === 'connected' && event.reconnected) {
        void loadUnreadSummary(userRef.current);
      }
    });
    return () => {
      unsubscribe();
      realtimeClient.disconnect();
    };
  }, [user?.id, loadUnreadSummary]);

  React.useEffect(() => {
    return () => {
      realtimeClient.disconnect();
    };
  }, []);

  React.useEffect(() => {
    return subscribeUnauthorized('community', () => {
      realtimeClient.disconnect();
      setUserHoverCardViewer(null);
      setUser(null);
      setAccounts([]);
      setAuthRevision((r) => r + 1);
      setMessagesUnread(0);
      setNotificationsUnread(0);
      showToast('登录状态已过期，请重新登录');
      setAuthMode('login');
      setAuthOpen(true);
    });
  }, [showToast]);

  const requireAuthThen = React.useCallback((action?: () => void) => {
    if (action) {
      setPendingAction(() => action);
    }
    setAuthMode('login');
    setAuthOpen(true);
  }, []);

  const handleRequireAuth = React.useCallback(() => {
    requireAuthThen();
  }, [requireAuthThen]);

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
      pendingScrollRestoreRef.current = null;
      setDetailInitialEditMode(Boolean(options?.editMode));
      setDetailInitialFocusReply(Boolean(options?.focusReply));
      setDetailPostId(postId);
      setDetailCommentId(normalizedCommentId);
      setActiveNav('post');
      setAccountMenuOpen(false);
      syncUrl(buildPostHref(postId, { commentId: normalizedCommentId }));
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
          page:
            target.view === 'topics'
              ? topicsPage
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
      setSearchInput('');
      setActiveQuery('');
      setAuthorFilter('');
      setSinceFilter('');
      setUntilFilter('');
      setLangFilter('');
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
        page,
      }),
    );
  };

  const goFeedRef = React.useRef(goFeed);
  goFeedRef.current = goFeed;
  const handleGoFeed = React.useCallback(() => {
    goFeedRef.current();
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

  const openStarterPacksEntry = React.useCallback(() => {
    const openModal = () => {
      setOnboardingInitialStep(2);
      setOnboardingEntrySource('discover');
      setOnboardingOpen(true);
    };
    if (!user) {
      requireAuthThen(openModal);
      return;
    }
    openModal();
  }, [requireAuthThen, user]);

  const changeFeedSort = (
    nextSort: FeedSort,
    options?: { resetFilters?: boolean },
  ) => {
    setActiveListId('');
    setSort(nextSort);
    if (options?.resetFilters) {
      setSearchInput('');
      setActiveQuery('');
      setAuthorFilter('');
      setSinceFilter('');
      setUntilFilter('');
      setLangFilter('');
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
    setSearchInput('');
    setActiveQuery('');
    setAuthorFilter('');
    setSinceFilter('');
    setUntilFilter('');
    setLangFilter('');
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
      },
    });
  };

  const clearFeedFiltersPreserveList = () => {
    setSearchInput('');
    setActiveQuery('');
    setAuthorFilter('');
    setSinceFilter('');
    setUntilFilter('');
    setLangFilter('');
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

  const navigateTopView = (nav: ActiveNav, url: string) => {
    setDetailPostId(null);
    setActiveNav(nav);
    setViewingUserId(null);
    setAccountMenuOpen(false);
    setDiscoverDrawerOpen(false);
    syncUrl(url);
    mainRef.current?.scrollTo({ top: 0 });
    window.scrollTo({ top: 0 });
  };

  const goModerationList = (listId: string) => {
    setViewingModerationListId(listId);
    navigateTopView('moderation_list', buildModerationListHref(listId));
  };

  const goStarterPack = (packId: string) => {
    setViewingStarterPackId(packId);
    navigateTopView('starter_pack', buildStarterPackHref(packId));
  };

  const goTopicsIndex = (targetPage = 1) => {
    const safePage =
      Number.isInteger(targetPage) && targetPage >= 1 ? targetPage : 1;
    setTopicsPage(safePage);
    navigateTopView('topics', buildTopicsIndexHref(safePage));
  };

  const goBookmarks = () => {
    setDetailPostId(null);
    setActiveNav('bookmarks');
    setViewingUserId(null);
    setAccountMenuOpen(false);
    syncUrl('/bookmarks');
  };

  const runOrRequireAuth = (action: () => void) => {
    setAccountMenuOpen(false);
    if (!user) {
      requireAuthThen(action);
      return;
    }
    action();
  };

  const goNotifications = () => {
    runOrRequireAuth(() => {
      setDetailPostId(null);
      setActiveNav('notifications');
      syncUrl('/notifications');
    });
  };

  const goMessages = (peerId?: string) => {
    runOrRequireAuth(() => {
      setDetailPostId(null);
      setActiveNav('messages');
      setMessagePeerId(peerId ?? null);
      syncUrl('/messages');
    });
  };

  const goMyProfile = () => {
    setAccountMenuOpen(false);
    const enter = (uid: string) => {
      setDetailPostId(null);
      setActiveNav('profile');
      setViewingUserId(uid);
      setProfilePage(1);
      syncUrl('/profile');
    };
    if (!user) {
      requireAuthThen(() => enter('me'));
      return;
    }
    enter(user.id);
  };

  const goUserProfile = React.useCallback(
    (targetId: string) => {
      setDetailPostId(null);
      setAccountMenuOpen(false);
      setActiveNav('profile');
      setViewingUserId(targetId);
      setProfilePage(1);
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
  const [savedSearches, setSavedSearches] = React.useState<SavedSearchItem[]>(
    [],
  );
  const [savedSearchesLoading, setSavedSearchesLoading] = React.useState(false);
  const [savedSearchesError, setSavedSearchesError] = React.useState<
    string | null
  >(null);
  const [saveSearchPending, setSaveSearchPending] = React.useState(false);
  const [deletingSavedSearchId, setDeletingSavedSearchId] = React.useState<
    string | null
  >(null);
  const [mobileSuggestionsOpen, setMobileSuggestionsOpen] =
    React.useState(false);
  const [mobileActiveSuggestionIndex, setMobileActiveSuggestionIndex] =
    React.useState(-1);
  const mobileSearchContainerRef = React.useRef<HTMLDivElement | null>(null);

  const loadSavedSearches = React.useCallback(async () => {
    setSavedSearchesLoading(true);
    setSavedSearchesError(null);
    try {
      const data = await api.listSavedSearches();
      setSavedSearches(data.savedSearches);
    } catch (err) {
      setSavedSearchesError(
        err instanceof ApiError
          ? err.message
          : '加载已保存搜索失败，请稍后重试',
      );
    } finally {
      setSavedSearchesLoading(false);
    }
  }, []);

  React.useEffect(() => {
    const uid = user?.id ?? null;
    setRecentSearches(readRecentSearches(uid));
    return subscribeRecentSearches(uid, (items) => {
      setRecentSearches(items);
    });
  }, [user?.id]);

  React.useEffect(() => {
    if (!user?.id) {
      setSavedSearches([]);
      setSavedSearchesError(null);
      setSavedSearchesLoading(false);
      return;
    }
    void loadSavedSearches();
  }, [user?.id, loadSavedSearches]);

  const currentSearchCriteria = React.useMemo<SearchCriteria>(
    () => ({
      query: activeQuery,
      author: authorFilter,
      since: sinceFilter,
      until: untilFilter,
      lang: langFilter,
    }),
    [activeQuery, authorFilter, sinceFilter, untilFilter, langFilter],
  );

  const currentSearchKey = React.useMemo(
    () => buildSavedSearchNormalizedKey(currentSearchCriteria),
    [currentSearchCriteria],
  );

  const matchedSavedSearch = React.useMemo(
    () =>
      savedSearches.find((item) => item.normalizedKey === currentSearchKey) ??
      null,
    [savedSearches, currentSearchKey],
  );

  const mobileFilteredSuggestions = React.useMemo(
    () => filterSearchSuggestions(savedSearches, recentSearches, searchInput),
    [savedSearches, recentSearches, searchInput],
  );

  React.useEffect(() => {
    if (!mobileSuggestionsOpen) return;
    const handleOutsideMouseDown = (event: MouseEvent) => {
      if (
        mobileSearchContainerRef.current &&
        !mobileSearchContainerRef.current.contains(event.target as Node)
      ) {
        setMobileSuggestionsOpen(false);
        setMobileActiveSuggestionIndex(-1);
      }
    };
    document.addEventListener('mousedown', handleOutsideMouseDown);
    return () => {
      document.removeEventListener('mousedown', handleOutsideMouseDown);
    };
  }, [mobileSuggestionsOpen]);

  const saveSearchCriteria = React.useCallback(
    async (criteria: SearchCriteria) => {
      if (!hasSearchCriteria(criteria)) return;
      setSaveSearchPending(true);
      try {
        const res = await api.saveSearch(criteria);
        setSavedSearches((prev) => [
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
    [showToast],
  );

  const handleDeleteSavedSearch = React.useCallback(
    async (item: SavedSearchItem) => {
      setDeletingSavedSearchId(item.id);
      try {
        await api.deleteSavedSearch(item.id);
        setSavedSearches((prev) => prev.filter((s) => s.id !== item.id));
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
    [showToast],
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

  const handleApplySearchSuggestion = React.useCallback(
    (item: SearchCriteria) => {
      const nextQuery = item.query.trim();
      const nextAuthor = item.author.trim();
      const nextSince = item.since.trim();
      const nextUntil = item.until.trim();
      const nextLang = item.lang.trim();

      setSearchInput(nextQuery);
      setActiveQuery(nextQuery);
      setAuthorFilter(nextAuthor);
      setSinceFilter(nextSince);
      setUntilFilter(nextUntil);
      setLangFilter(nextLang);
      setMobileSuggestionsOpen(false);
      setMobileActiveSuggestionIndex(-1);

      const updated = recordRecentSearch(user?.id, {
        query: nextQuery,
        author: nextAuthor,
        since: nextSince,
        until: nextUntil,
        lang: nextLang,
      });
      setRecentSearches(updated);

      navigateToFeedWithReset({
        switchToFeed: true,
        urlOverrides: {
          query: nextQuery,
          author: nextAuthor,
          since: nextSince,
          until: nextUntil,
          lang: nextLang,
        },
      });
    },
    [user?.id, navigateToFeedWithReset],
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

  const handleMobileSearchKeyDown = (
    e: React.KeyboardEvent<HTMLInputElement>,
  ) => {
    if (e.key === 'Escape') {
      if (mobileSuggestionsOpen) {
        e.preventDefault();
        setMobileSuggestionsOpen(false);
        setMobileActiveSuggestionIndex(-1);
      }
      return;
    }

    const total = mobileFilteredSuggestions.totalSelectable;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!mobileSuggestionsOpen) {
        setMobileSuggestionsOpen(true);
        setMobileActiveSuggestionIndex(total > 0 ? 0 : -1);
      } else if (total > 0) {
        setMobileActiveSuggestionIndex((prev) => (prev + 1) % total);
      }
      return;
    }

    if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (!mobileSuggestionsOpen) {
        setMobileSuggestionsOpen(true);
        setMobileActiveSuggestionIndex(total > 0 ? total - 1 : -1);
      } else if (total > 0) {
        setMobileActiveSuggestionIndex((prev) =>
          prev <= 0 ? total - 1 : prev - 1,
        );
      }
      return;
    }

    if (
      e.key === 'Enter' &&
      mobileSuggestionsOpen &&
      mobileActiveSuggestionIndex >= 0 &&
      mobileActiveSuggestionIndex < total
    ) {
      e.preventDefault();
      if (
        mobileActiveSuggestionIndex < mobileFilteredSuggestions.saved.length
      ) {
        const picked =
          mobileFilteredSuggestions.saved[mobileActiveSuggestionIndex];
        if (picked) {
          handleApplySearchSuggestion(picked);
        }
      } else {
        const picked =
          mobileFilteredSuggestions.recent[
            mobileActiveSuggestionIndex - mobileFilteredSuggestions.saved.length
          ];
        if (picked) {
          handleApplySearchSuggestion(picked);
        }
      }
    }
  };

  const handleSearchInputChange = (val: string) => {
    setSearchInput(val);
    if (!val.trim() && activeQuery) {
      setActiveQuery('');
      navigateToFeedWithReset({
        skipUrlSync: activeNav !== 'feed',
        urlOverrides: { query: '' },
      });
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const nextQuery = searchInput.trim();
    setMobileSuggestionsOpen(false);
    setMobileActiveSuggestionIndex(-1);
    setActiveQuery(nextQuery);
    if (nextQuery || authorFilter || sinceFilter || untilFilter || langFilter) {
      setRecentSearches(
        recordRecentSearch(user?.id, {
          query: nextQuery,
          author: authorFilter,
          since: sinceFilter,
          until: untilFilter,
          lang: langFilter,
        }),
      );
    }
    navigateToFeedWithReset({
      switchToFeed: true,
      urlOverrides: { query: nextQuery },
    });
  };

  const handleClearSearch = () => {
    setSearchInput('');
    setActiveQuery('');
    navigateToFeedWithReset({ urlOverrides: { query: '' } });
  };

  const handleClearAuthorFilter = () => {
    setAuthorFilter('');
    navigateToFeedWithReset({ urlOverrides: { author: '' } });
  };

  const handleClearSinceFilter = () => {
    setSinceFilter('');
    navigateToFeedWithReset({ urlOverrides: { since: '' } });
  };

  const handleClearUntilFilter = () => {
    setUntilFilter('');
    navigateToFeedWithReset({ urlOverrides: { until: '' } });
  };

  const handleClearLangFilter = () => {
    setLangFilter('');
    navigateToFeedWithReset({ urlOverrides: { lang: '' } });
  };

  const applyStructuredFilters = ({
    author,
    since,
    until,
    lang,
  }: StructuredFilterValues) => {
    const nextAuthor = author.trim();
    const nextSince = since.trim();
    const nextUntil = until.trim();
    const nextLang = lang.trim();
    setAuthorFilter(nextAuthor);
    setSinceFilter(nextSince);
    setUntilFilter(nextUntil);
    setLangFilter(nextLang);
    if (activeQuery || nextAuthor || nextSince || nextUntil || nextLang) {
      setRecentSearches(
        recordRecentSearch(user?.id, {
          query: activeQuery,
          author: nextAuthor,
          since: nextSince,
          until: nextUntil,
          lang: nextLang,
        }),
      );
    }
    navigateToFeedWithReset({
      switchToFeed: true,
      urlOverrides: {
        author: nextAuthor,
        since: nextSince,
        until: nextUntil,
        lang: nextLang,
      },
    });
  };

  const hasNonTagFilters = Boolean(
    activeQuery || authorFilter || sinceFilter || untilFilter || langFilter,
  );
  const hasActiveFilters = Boolean(activeTag || hasNonTagFilters);
  const activeStructuredFilterCount = [
    authorFilter,
    sinceFilter,
    untilFilter,
    langFilter,
  ].filter(Boolean).length;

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
    const prefersReducedMotion =
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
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

  React.useEffect(() => {
    if (!pendingFocusSearchRef.current || activeNav !== 'feed') {
      return;
    }
    const rafId = window.requestAnimationFrame(() => {
      if (focusVisibleSearchInput()) {
        pendingFocusSearchRef.current = false;
      }
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [activeNav, focusVisibleSearchInput]);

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
      if (targetPost?.canReply === false) {
        openPostDetail(focusedPostId);
        return;
      }
      if (!user) {
        requireAuthThen(() =>
          openPostDetail(focusedPostId, { focusReply: true }),
        );
        return;
      }
      openPostDetail(focusedPostId, { focusReply: true });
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
        pendingFocusSearchRef.current = true;
        handleGoFeed();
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
    (postId: string, pinned: boolean, authorId: string) => {
      const patch: PostSyncPatch = { isPinned: pinned };
      const pinContext: PostSyncPinContext = {
        authorId,
        pinnedPostId: pinned ? postId : null,
      };
      setPosts((prev) => applyPostSyncToList(prev, postId, patch, pinContext));
      emitPostSync(postId, patch, pinContext);
    },
    [setPosts, emitPostSync],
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
      pinningPostRef.current = true;
      try {
        if (nextPinned) {
          await api.pinMyPost(targetPost.id);
        } else {
          await api.unpinMyPost();
        }
        handleProfilePinChanged(
          targetPost.id,
          nextPinned,
          targetPost.author.id,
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
        setFeedBlockError(null);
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

  const handleDeletePost = React.useCallback((targetPost: PostItem) => {
    setDeletePostError(null);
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

  const syncUpdatedPost = React.useCallback(
    (
      updated: PostItem,
      options?: {
        includeEngagement?: boolean;
        pinChanged?: boolean;
        refreshDiscover?: boolean;
        toastMessage?: string;
      },
    ) => {
      const pinContext: PostSyncPinContext | undefined = options?.pinChanged
        ? {
            authorId: updated.author.id,
            pinnedPostId: updated.isPinned ? updated.id : null,
          }
        : undefined;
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
        isSensitive: updated.isSensitive,
        poll: updated.poll,
        isPinned: updated.isPinned,
        replyPolicy: updated.replyPolicy,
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
    [setPosts, emitPostSync, showToast],
  );

  const handleDetachQuote = React.useCallback(
    async (quotedPostId: string, quotingPostId: string) => {
      if (!user) {
        handleRequireAuth();
        return;
      }
      try {
        await api.detachQuote(quotedPostId, quotingPostId);
        const detachedSummary: QuotedPostSummary = {
          id: quotedPostId,
          unavailable: true,
          detached: true,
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
        showToast('已解除引用');
      } catch (err) {
        showToast(
          err instanceof ApiError ? err.message : '解除引用失败，请稍后重试',
          'error',
        );
      }
    },
    [user, handleRequireAuth, setPosts, emitPostSync, showToast],
  );

  const applyAccountTransition = (
    nextUser: UserProfile | null,
    nextAccounts?: AccountSummary[],
    previousUserId?: string,
  ) => {
    setUserHoverCardViewer(nextUser?.id ?? null);
    setUser(nextUser);
    if (nextAccounts !== undefined) {
      setAccounts(nextAccounts);
    } else {
      refreshAccounts();
    }
    setMessagePeerId(null);
    if (nextUser?.id !== previousUserId) {
      setMessagesUnread(0);
      setNotificationsUnread(0);
    }
    const shouldClearActiveList =
      !nextUser || (Boolean(previousUserId) && nextUser.id !== previousUserId);
    if (shouldClearActiveList) {
      setListMenuOpen(false);
      setListsManagerOpen(false);
      setListsManagerInitialId(null);
      setAddToListTarget(null);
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
            }),
          );
        }
      }
    }
    loadUnreadSummary(nextUser);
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
      const res = await api.switchAccount(targetUserId);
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
    try {
      const res = await api.logout(options);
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
      (activeNav === 'post' && returnRoute.view === 'feed'));

  const nextPageHref = React.useMemo(() => {
    if (
      activeNav !== 'feed' ||
      (!activeListId && sort === 'following') ||
      activeQuery ||
      authorFilter ||
      sinceFilter ||
      untilFilter ||
      langFilter ||
      !hasMore
    ) {
      return null;
    }
    const nextPage =
      Math.floor((baseOffset + posts.length) / FEED_PAGE_SIZE) + 1;
    return buildFeedHref({
      tag: activeTag,
      listId: activeListId,
      sort,
      page: Math.max(2, nextPage),
    });
  }, [
    activeNav,
    activeListId,
    sort,
    activeQuery,
    authorFilter,
    sinceFilter,
    untilFilter,
    langFilter,
    hasMore,
    baseOffset,
    posts.length,
    activeTag,
  ]);

  // On desktop three-column layout (md+), forward vertical wheel events from
  // outer margins, column gaps, and non-scrollable/at-boundary sidebars to the
  // center <main> scroll container so users can scroll the feed from anywhere.
  React.useEffect(() => {
    const shell = shellRef.current;
    if (!shell) return;

    const handleWheel = (event: WheelEvent) => {
      if (event.defaultPrevented || event.ctrlKey || event.metaKey) return;
      if (event.deltaY === 0) return;
      if (Math.abs(event.deltaX) > Math.abs(event.deltaY)) return;

      const main = mainRef.current;
      if (!main) return;

      const mainStyle = window.getComputedStyle(main);
      if (mainStyle.overflowY !== 'auto' && mainStyle.overflowY !== 'scroll') {
        return;
      }
      if (main.scrollHeight <= main.clientHeight + 1) return;

      const target =
        event.target instanceof Element
          ? event.target
          : event.target instanceof Node
            ? event.target.parentElement
            : null;
      if (!target) return;

      if (main.contains(target)) return;

      if (
        target.closest(
          '[role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"]',
        )
      ) {
        return;
      }

      let deltaY = event.deltaY;
      if (event.deltaMode === 1) {
        deltaY *= 16;
      } else if (event.deltaMode === 2) {
        deltaY *= main.clientHeight;
      }

      let node: Element | null = target;
      while (node && node !== shell) {
        const style = window.getComputedStyle(node);
        const isScrollableY =
          (style.overflowY === 'auto' || style.overflowY === 'scroll') &&
          node.scrollHeight > node.clientHeight + 1;
        if (isScrollableY) {
          const canScrollDown =
            deltaY > 0 &&
            node.scrollTop + node.clientHeight < node.scrollHeight - 1;
          const canScrollUp = deltaY < 0 && node.scrollTop > 1;
          if (canScrollDown || canScrollUp) {
            return;
          }
        }
        node = node.parentElement;
      }

      const canMainScrollDown =
        deltaY > 0 &&
        main.scrollTop + main.clientHeight < main.scrollHeight - 1;
      const canMainScrollUp = deltaY < 0 && main.scrollTop > 0;
      if (!canMainScrollDown && !canMainScrollUp) return;

      event.preventDefault();
      main.scrollTop += deltaY;
    };

    shell.addEventListener('wheel', handleWheel, { passive: false });
    return () => {
      shell.removeEventListener('wheel', handleWheel);
    };
  }, []);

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

  const sharedDiscoverCardProps: DiscoverCardsProps = {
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
    onReloadFollowedTopics: () => {
      void reloadFollowedTopics();
    },
    isTopicFollowed,
    isTopicFollowPending,
    onToggleTopicFollow: (tag, opts) => {
      void toggleTopicFollow(tag, opts);
    },
    users: discoverUsers,
    usersLoading: discoverUsersLoading,
    usersError: discoverUsersError,
    onReloadUsers: loadDiscoverUsers,
    onUsersChange: setDiscoverUsers,
    onSelectTag: selectTopicTag,
    onOpenTopicsIndex: () => goTopicsIndex(1),
    onOpenUserProfile: goUserProfile,
    onOpenStarterPacks: openStarterPacksEntry,
    onRequireAuth: handleRequireAuth,
    onToast: showToast,
    onFollowChanged: handleDiscoverFollowChanged,
  };

  const primaryNavItems: ReadonlyArray<{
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
  }> = [
    {
      key: 'feed',
      href: '/',
      label: '动态',
      icon: Compass,
      onSelect: () => goFeed(),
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
      onSelect: () => goMessages(),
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
  ];

  return (
    <div
      ref={shellRef}
      className="min-h-screen md:h-screen md:overflow-hidden bg-canvas text-ink-primary"
    >
      {/* Three-Column Independent Scroll Shell */}
      <div className="mx-auto flex min-h-screen md:h-full w-full max-w-[1320px] flex-col md:flex-row md:gap-5 md:px-6 lg:gap-7 lg:px-8">
        {/* Desktop Left Sidebar — Zero /admin links */}
        <aside className="hidden md:flex md:w-[232px] md:shrink-0 md:h-full md:flex-col md:justify-between py-5">
          {/* Scrollable Top Navigation Section */}
          <div className="min-h-0 flex-1 overflow-y-auto space-y-5 pr-1">
            {/* Brand + Theme Toggle */}
            <div className="flex items-center justify-between gap-2 px-2 py-1">
              <a
                href="/"
                onClick={(e) =>
                  handleClientNavigation(e, () =>
                    goFeed({ resetFilters: true }),
                  )
                }
                className="flex min-w-0 items-center gap-2.5 px-1 text-left transition-opacity hover:opacity-85"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent text-accent-foreground shadow-sm">
                  <Terminal className="h-4 w-4" />
                </span>
                <span className="truncate text-base font-extrabold tracking-tight text-ink-primary">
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
                      <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-danger px-1.5 text-[11px] font-bold text-white">
                        {unreadCount > 99 ? '99+' : unreadCount}
                      </span>
                    )}
                  </a>
                );
              })}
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
                    {accounts.length > 0 && (
                      <div className="mb-1">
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
                        <div className="my-1 border-t border-line-subtle" />
                      </div>
                    )}

                    {SHARED_ACCOUNT_MENU_ITEMS.map((item) => {
                      const iconMap: Record<
                        AccountMenuActionId,
                        typeof UserPlus
                      > = {
                        'add-account': UserPlus,
                        'view-profile': UserIcon,
                        'settings-center': SlidersHorizontal,
                        'edit-profile': Settings,
                        'user-lists': List,
                        notifications: Bell,
                        'privacy-safety': Shield,
                        'account-security': ShieldCheck,
                        'data-export': Download,
                      };
                      const handlerMap: Record<
                        AccountMenuActionId,
                        () => void
                      > = {
                        'add-account': () => {
                          setAccountMenuOpen(false);
                          setAuthMode('add');
                          setAuthOpen(true);
                        },
                        'view-profile': goMyProfile,
                        'settings-center': () => {
                          setAccountMenuOpen(false);
                          navigateToPath('/settings/profile');
                        },
                        'edit-profile': () => {
                          setAccountMenuOpen(false);
                          setProfileOpen(true);
                        },
                        'user-lists': () => {
                          setAccountMenuOpen(false);
                          setListsManagerInitialId(activeListId || null);
                          setListsManagerOpen(true);
                        },
                        notifications: () => {
                          setAccountMenuOpen(false);
                          setNotificationSettingsOpen(true);
                        },
                        'privacy-safety': () => {
                          setAccountMenuOpen(false);
                          setSafetyListsTab('blocks');
                          setSafetyListsOpen(true);
                        },
                        'account-security': () => {
                          setAccountMenuOpen(false);
                          setAccountSecurityTab('sessions');
                          setAccountSecurityOpen(true);
                        },
                        'data-export': () => {
                          setAccountMenuOpen(false);
                          setDataExportOpen(true);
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
                onClick={() => {
                  setAuthMode('login');
                  setAuthOpen(true);
                }}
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
                  onClick={() => {
                    setAuthMode('login');
                    setAuthOpen(true);
                  }}
                  className="h-8"
                >
                  登录
                </Button>
              )}
            </div>
          </header>

          <div
            className={cn(
              'flex flex-1 min-h-0 items-start md:h-full',
              activeNav === 'feed' && 'lg:gap-6',
            )}
          >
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
                {isFeedMounted && (
                  <div className={cn(activeNav !== 'feed' && 'hidden')}>
                    {/* Sticky Full-Width X.com Style Tab Bar + Private List Switcher */}
                    <div
                      data-testid="feed-sort-bar"
                      className="sticky top-mobile-top-bar z-20 w-full bg-canvas/95 pt-3 pb-2.5 backdrop-blur-md md:top-0 md:pt-5"
                    >
                      <div className="flex items-center gap-2">
                        <nav
                          aria-label="动态流排序"
                          data-testid="feed-nav-tabs"
                          className={cn(
                            'min-w-0 flex-1 rounded-2xl border border-line-subtle bg-surface p-1 shadow-card',
                            pinnedLists.length > 0
                              ? 'scrollbar-none flex items-center gap-1 overflow-x-auto scroll-smooth'
                              : 'grid grid-cols-3',
                          )}
                        >
                          {FEED_SORT_LINKS.map(
                            ({ sort: sortKey, label, icon: Icon }) => {
                              const isActive =
                                !activeListId && sort === sortKey;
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
                                  })}
                                  aria-current={isActive ? 'page' : undefined}
                                  onClick={(e) =>
                                    handleClientNavigation(e, () =>
                                      changeFeedSort(sortKey),
                                    )
                                  }
                                  className={cn(
                                    'relative inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-xl py-2 text-xs sm:text-sm font-semibold transition',
                                    pinnedLists.length > 0 &&
                                      'shrink-0 px-3 sm:px-3.5',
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
                            aria-pressed={!activeListId && sort === 'following'}
                            onClick={() => changeFeedSort('following')}
                            className={cn(
                              'relative inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-xl py-2 text-xs sm:text-sm font-semibold transition',
                              pinnedLists.length > 0 &&
                                'shrink-0 px-3 sm:px-3.5',
                              !activeListId && sort === 'following'
                                ? 'bg-accent text-accent-foreground shadow-sm'
                                : 'text-ink-secondary hover:bg-surface-subtle hover:text-ink-primary',
                            )}
                          >
                            <Users className="h-3.5 w-3.5 shrink-0" />
                            <span>我的关注</span>
                          </button>
                          {pinnedLists.map((item) => {
                            const isActive = activeListId === item.id;
                            return (
                              <button
                                key={item.id}
                                ref={(el) => {
                                  pinnedTabRefs.current[item.id] = el;
                                }}
                                type="button"
                                data-testid={`feed-pinned-list-tab-${item.id}`}
                                aria-pressed={isActive}
                                onClick={() => selectUserList(item.id)}
                                className={cn(
                                  'relative inline-flex max-w-[148px] shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-3 py-2 text-xs sm:text-sm font-semibold transition',
                                  isActive
                                    ? 'bg-accent text-accent-foreground shadow-sm'
                                    : 'text-ink-secondary hover:bg-surface-subtle hover:text-ink-primary',
                                )}
                              >
                                <Pin className="h-3 w-3 shrink-0 opacity-80" />
                                <span className="truncate">{item.name}</span>
                              </button>
                            );
                          })}
                        </nav>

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
                              setListMenuOpen((prev) => !prev);
                              void loadUserLists();
                            }}
                            className={cn(
                              'inline-flex h-[44px] max-w-[140px] items-center gap-1.5 rounded-2xl border px-3 text-xs sm:text-sm font-semibold shadow-card transition',
                              activeListId
                                ? 'border-accent bg-accent text-accent-foreground'
                                : 'border-line-subtle bg-surface text-ink-secondary hover:bg-surface-subtle hover:text-ink-primary',
                            )}
                          >
                            {activeListId ? (
                              <Lock className="h-3.5 w-3.5 shrink-0" />
                            ) : (
                              <List className="h-3.5 w-3.5 shrink-0" />
                            )}
                            <span className="truncate">
                              {activeList ? activeList.name : '列表'}
                            </span>
                            <ChevronDown className="h-3.5 w-3.5 shrink-0 opacity-80" />
                          </button>

                          {listMenuOpen && user && (
                            <div
                              ref={listMenuPanelRef}
                              role="menu"
                              aria-label="切换个人列表"
                              data-testid="feed-list-switcher-menu"
                              onKeyDown={handleListMenuKeyDown}
                              className="absolute right-0 top-[calc(100%+6px)] z-30 w-64 overflow-hidden rounded-2xl border border-line-strong bg-surface-elevated p-1.5 shadow-xl"
                            >
                              <div className="flex items-center justify-between px-2.5 py-1.5 text-[11px] font-semibold text-ink-muted">
                                <span className="inline-flex items-center gap-1">
                                  <Lock className="h-3 w-3" />
                                  我的私密列表
                                </span>
                                <span>{userLists.length}/20</span>
                              </div>

                              {activeListId && (
                                <button
                                  type="button"
                                  role="menuitem"
                                  data-testid="feed-list-clear-btn"
                                  onClick={clearActiveList}
                                  className="mb-1 flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-xs font-semibold text-accent-text transition hover:bg-accent-soft/50"
                                >
                                  <span>返回全部动态</span>
                                  <X className="h-3.5 w-3.5" />
                                </button>
                              )}

                              <div className="max-h-60 space-y-0.5 overflow-y-auto">
                                {userListsLoading && userLists.length === 0 ? (
                                  <div className="px-3 py-4 text-center text-xs text-ink-muted">
                                    加载中...
                                  </div>
                                ) : userLists.length === 0 ? (
                                  <div className="px-3 py-4 text-center text-xs text-ink-muted">
                                    还没有创建私密列表
                                  </div>
                                ) : (
                                  userLists.map((item) => {
                                    const isSelected = item.id === activeListId;
                                    return (
                                      <div
                                        key={item.id}
                                        className={cn(
                                          'flex items-center gap-1 rounded-xl transition',
                                          isSelected
                                            ? 'bg-accent-soft/60 text-ink-primary'
                                            : 'text-ink-primary hover:bg-surface-subtle',
                                        )}
                                      >
                                        <button
                                          type="button"
                                          role="menuitem"
                                          data-testid={`feed-list-option-${item.id}`}
                                          onClick={() =>
                                            selectUserList(item.id)
                                          }
                                          className="flex min-w-0 flex-1 items-center justify-between gap-2 px-2.5 py-2 text-left text-xs"
                                        >
                                          <div className="min-w-0 flex-1">
                                            <div className="flex items-center gap-1">
                                              {item.isPinned && (
                                                <Pin className="h-3 w-3 shrink-0 text-accent-text" />
                                              )}
                                              <span className="truncate font-semibold">
                                                {item.name}
                                              </span>
                                            </div>
                                            <div className="text-[11px] text-ink-muted">
                                              {item.membersCount} 位成员
                                            </div>
                                          </div>
                                          {isSelected && (
                                            <Check className="h-3.5 w-3.5 shrink-0 text-accent-text" />
                                          )}
                                        </button>
                                        <button
                                          type="button"
                                          data-testid={`feed-list-pin-toggle-${item.id}`}
                                          aria-label={
                                            item.isPinned
                                              ? `取消固定 ${item.name}`
                                              : `固定 ${item.name} 到首页`
                                          }
                                          title={
                                            item.isPinned
                                              ? '取消固定'
                                              : '固定到首页'
                                          }
                                          disabled={pinningListId === item.id}
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            void handleTogglePinList(item);
                                          }}
                                          className={cn(
                                            'mr-1 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition',
                                            item.isPinned
                                              ? 'text-accent-text hover:bg-accent-soft'
                                              : 'text-ink-muted hover:bg-surface-muted hover:text-ink-primary',
                                          )}
                                        >
                                          {item.isPinned ? (
                                            <PinOff className="h-3.5 w-3.5" />
                                          ) : (
                                            <Pin className="h-3.5 w-3.5" />
                                          )}
                                        </button>
                                      </div>
                                    );
                                  })
                                )}
                              </div>

                              <div className="mt-1 border-t border-line-subtle pt-1">
                                <button
                                  type="button"
                                  role="menuitem"
                                  data-testid="feed-list-manage-btn"
                                  onClick={() => {
                                    setListMenuOpen(false);
                                    setListsManagerInitialId(
                                      activeListId || null,
                                    );
                                    setListsManagerOpen(true);
                                  }}
                                  className="flex w-full items-center justify-center gap-1.5 rounded-xl px-2.5 py-2 text-xs font-semibold text-ink-secondary transition hover:bg-surface-subtle hover:text-ink-primary"
                                >
                                  <Settings className="h-3.5 w-3.5" />
                                  <span>管理 / 新建列表</span>
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Active Private List Banner */}
                    {activeListId && user && (
                      <div
                        data-testid="active-list-banner"
                        className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-accent/30 bg-accent-soft/30 px-4 py-3 shadow-card"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="inline-flex items-center gap-1 rounded-full bg-accent/15 px-2 py-0.5 text-[11px] font-semibold text-accent-text">
                              <Lock className="h-3 w-3" />
                              私密列表
                            </span>
                            <h2 className="truncate text-sm font-bold text-ink-primary">
                              {activeList?.name ?? '自定义列表'}
                            </h2>
                            {activeList && (
                              <span className="text-xs text-ink-secondary">
                                · {activeList.membersCount} 位成员
                              </span>
                            )}
                          </div>
                          {activeList?.description && (
                            <p className="mt-1 text-xs text-ink-secondary">
                              {activeList.description}
                            </p>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            data-testid="active-list-edit-btn"
                            onClick={() => {
                              setListsManagerInitialId(activeListId);
                              setListsManagerOpen(true);
                            }}
                            className="h-8 px-2.5 text-xs"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                            编辑列表
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            data-testid="active-list-back-btn"
                            onClick={clearActiveList}
                            className="h-8 px-2.5 text-xs"
                          >
                            返回全部
                          </Button>
                        </div>
                      </div>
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
                          onToggleFollow={() => {
                            void toggleTopicFollow(activeTag, {
                              postsCount: total,
                            });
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
                    <div className="mb-3 space-y-2.5 lg:hidden">
                      <div
                        ref={mobileSearchContainerRef}
                        className="relative flex items-center gap-2"
                      >
                        <form
                          onSubmit={handleSearchSubmit}
                          className="relative min-w-0 flex-1"
                        >
                          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
                          <Input
                            ref={mobileSearchInputRef}
                            value={searchInput}
                            onFocus={() => {
                              setMobileSuggestionsOpen(true);
                              setMobileActiveSuggestionIndex(-1);
                            }}
                            onClick={() => setMobileSuggestionsOpen(true)}
                            onKeyDown={handleMobileSearchKeyDown}
                            onChange={(e) => {
                              handleSearchInputChange(e.target.value);
                              setMobileSuggestionsOpen(true);
                              setMobileActiveSuggestionIndex(-1);
                            }}
                            placeholder="搜索关键词、#话题、from:作者..."
                            aria-label="搜索动态"
                            aria-expanded={mobileSuggestionsOpen}
                            aria-haspopup="listbox"
                            className="h-9 rounded-full border-line-subtle bg-surface pl-10 pr-8 text-xs shadow-card"
                          />
                          {(searchInput || activeQuery) && (
                            <button
                              type="button"
                              onClick={handleClearSearch}
                              aria-label="清除搜索"
                              className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-muted hover:text-ink-primary"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </form>
                        <FeedFilterTrigger
                          variant="mobile"
                          open={mobileFilterOpen}
                          activeCount={activeStructuredFilterCount}
                          onToggle={() => setMobileFilterOpen((prev) => !prev)}
                        />
                        {mobileSuggestionsOpen && (
                          <React.Suspense fallback={null}>
                            <SearchSuggestionsDropdown
                              open={mobileSuggestionsOpen}
                              searchInput={searchInput}
                              savedSearches={savedSearches}
                              savedSearchesLoading={savedSearchesLoading}
                              savedSearchesError={savedSearchesError}
                              onRetrySavedSearches={loadSavedSearches}
                              recentSearches={recentSearches}
                              activeIndex={mobileActiveSuggestionIndex}
                              onActiveIndexChange={
                                setMobileActiveSuggestionIndex
                              }
                              onSelectSavedSearch={handleApplySearchSuggestion}
                              onDeleteSavedSearch={handleDeleteSavedSearch}
                              deletingSavedSearchId={deletingSavedSearchId}
                              onSelectRecentSearch={handleApplySearchSuggestion}
                              onRemoveRecentSearch={handleRemoveRecentSearch}
                              onClearRecentSearches={handleClearRecentSearches}
                              canSaveCurrentSearch={hasNonTagFilters}
                              isCurrentSearchSaved={Boolean(matchedSavedSearch)}
                              saveCurrentSearchPending={
                                saveSearchPending ||
                                Boolean(
                                  matchedSavedSearch &&
                                    deletingSavedSearchId ===
                                      matchedSavedSearch.id,
                                )
                              }
                              onToggleSaveCurrentSearch={
                                handleToggleSaveCurrentSearch
                              }
                              isAuthenticated={Boolean(user)}
                              testId="mobile-search-suggestions"
                            />
                          </React.Suspense>
                        )}
                      </div>
                      {mobileFilterOpen && (
                        <React.Suspense fallback={null}>
                          <FeedFilterPanel
                            variant="mobile"
                            open={mobileFilterOpen}
                            isAuthenticated={Boolean(user)}
                            authorFilter={authorFilter}
                            sinceFilter={sinceFilter}
                            untilFilter={untilFilter}
                            langFilter={langFilter}
                            onApply={applyStructuredFilters}
                            onClose={() => setMobileFilterOpen(false)}
                          />
                        </React.Suspense>
                      )}
                    </div>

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

                    {/* Active Filter Indicator */}
                    {hasNonTagFilters && (
                      <div
                        data-testid="active-filter-bar"
                        className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-info-border bg-info-bg px-3.5 py-2 text-xs"
                      >
                        <div className="flex flex-wrap items-center gap-2 text-ink-primary">
                          <span className="font-semibold">当前筛选：</span>
                          {activeQuery && (
                            <button
                              type="button"
                              onClick={handleClearSearch}
                              className="inline-flex items-center gap-1 rounded-full bg-surface-elevated border border-line-strong px-2.5 py-0.5 font-semibold text-ink-primary"
                            >
                              <Search className="h-3 w-3" />
                              {activeQuery}
                              <X className="h-3 w-3" />
                            </button>
                          )}
                          {authorFilter && (
                            <button
                              type="button"
                              onClick={handleClearAuthorFilter}
                              className="inline-flex items-center gap-1 rounded-full bg-surface-elevated border border-line-strong px-2.5 py-0.5 font-semibold text-ink-primary"
                            >
                              <UserIcon className="h-3 w-3" />
                              作者:
                              {authorFilter.toLowerCase() === 'me'
                                ? '我自己'
                                : authorFilter}
                              <X className="h-3 w-3" />
                            </button>
                          )}
                          {sinceFilter && (
                            <button
                              type="button"
                              onClick={handleClearSinceFilter}
                              className="inline-flex items-center gap-1 rounded-full bg-surface-elevated border border-line-strong px-2.5 py-0.5 font-semibold text-ink-primary"
                            >
                              <Clock className="h-3 w-3" />
                              起始:{sinceFilter}
                              <X className="h-3 w-3" />
                            </button>
                          )}
                          {untilFilter && (
                            <button
                              type="button"
                              onClick={handleClearUntilFilter}
                              className="inline-flex items-center gap-1 rounded-full bg-surface-elevated border border-line-strong px-2.5 py-0.5 font-semibold text-ink-primary"
                            >
                              <Clock className="h-3 w-3" />
                              截止:{untilFilter}
                              <X className="h-3 w-3" />
                            </button>
                          )}
                          {langFilter && (
                            <button
                              type="button"
                              data-testid="active-filter-lang-chip"
                              onClick={handleClearLangFilter}
                              className="inline-flex items-center gap-1 rounded-full bg-surface-elevated border border-line-strong px-2.5 py-0.5 font-semibold text-ink-primary"
                            >
                              <Globe className="h-3 w-3" />
                              语言:{formatLanguageLabel(langFilter)}
                              <X className="h-3 w-3" />
                            </button>
                          )}
                          {!loading && !error && (
                            <span className="text-ink-secondary">
                              共 {total} 条动态
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-3">
                          <button
                            type="button"
                            data-testid="save-current-search-button"
                            disabled={
                              saveSearchPending ||
                              Boolean(
                                matchedSavedSearch &&
                                  deletingSavedSearchId ===
                                    matchedSavedSearch.id,
                              )
                            }
                            onClick={handleToggleSaveCurrentSearch}
                            className={cn(
                              'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-semibold transition-colors disabled:opacity-60',
                              matchedSavedSearch
                                ? 'border-accent/40 bg-accent/10 text-accent-text hover:bg-accent/15'
                                : 'border-line-strong bg-surface-elevated text-ink-primary hover:border-accent/40 hover:text-accent-text',
                            )}
                          >
                            <Bookmark
                              className={cn(
                                'h-3 w-3',
                                matchedSavedSearch && 'fill-current',
                              )}
                            />
                            {matchedSavedSearch ? '已保存' : '保存当前搜索'}
                          </button>
                          <button
                            type="button"
                            onClick={resetAllFilters}
                            className="font-semibold text-accent-text hover:underline"
                          >
                            清除全部
                          </button>
                        </div>
                      </div>
                    )}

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
                      <div className="space-y-2.5">
                        {[140, 180, 120, 160].map((h) => (
                          <div
                            key={h}
                            className="overflow-hidden rounded-2xl border border-line-subtle bg-surface p-4 shadow-card"
                          >
                            <div className="flex items-center gap-3">
                              <div className="h-8 w-8 animate-pulse rounded-full bg-surface-muted" />
                              <div className="h-3.5 w-28 animate-pulse rounded bg-surface-muted" />
                            </div>
                            <div className="mt-3 h-3.5 w-3/4 animate-pulse rounded bg-surface-muted" />
                            <div
                              className="mt-3 w-full animate-pulse rounded-xl bg-surface-subtle"
                              style={{ height: `${h}px` }}
                            />
                          </div>
                        ))}
                      </div>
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
                                  onClick={resetAllFilters}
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
                                  onClick={resetAllFilters}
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
                      activeListId ? (
                        hasActiveFilters ? (
                          <div
                            data-testid="empty-list-filtered"
                            className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-line-strong bg-surface/90 px-6 py-16 text-center shadow-card"
                          >
                            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-surface-muted text-ink-secondary">
                              <Search className="h-5 w-5" />
                            </div>
                            <h2 className="mt-3 text-base font-bold text-ink-primary">
                              列表「{activeList?.name ?? '当前列表'}
                              」中没有符合筛选条件的动态
                            </h2>
                            <p className="mt-1 max-w-md text-xs leading-relaxed text-ink-secondary">
                              可以清除当前搜索或筛选条件以查看该列表的全部动态，或返回全部社区动态继续浏览。
                            </p>
                            <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
                              <Button
                                variant="gradient"
                                size="sm"
                                data-testid="empty-list-clear-filters-btn"
                                onClick={clearFeedFiltersPreserveList}
                              >
                                清除筛选
                              </Button>
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={clearActiveList}
                              >
                                返回全部动态
                              </Button>
                            </div>
                          </div>
                        ) : (
                          <div
                            data-testid={
                              activeList && activeList.membersCount === 0
                                ? 'empty-list-no-members'
                                : 'empty-list-no-posts'
                            }
                            className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-line-strong bg-surface/90 px-6 py-16 text-center shadow-card"
                          >
                            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-accent-soft text-accent-text">
                              <List className="h-5 w-5" />
                            </div>
                            <h2 className="mt-3 text-base font-bold text-ink-primary">
                              {activeList && activeList.membersCount === 0
                                ? `列表「${activeList.name}」暂无成员`
                                : `列表「${activeList?.name ?? '当前列表'}」成员暂未发布动态`}
                            </h2>
                            <p className="mt-1 max-w-md text-xs leading-relaxed text-ink-secondary">
                              {activeList && activeList.membersCount === 0
                                ? '前往感兴趣的创作者主页点击「加入列表」，或先管理列表成员，即可在这里集中浏览他们的动态。'
                                : '列表成员近期还没有发布或转发新内容，你可以继续发现更多创作者加入该列表，或返回全部动态。'}
                            </p>
                            <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
                              <Button
                                variant="gradient"
                                size="sm"
                                onClick={() => {
                                  setListsManagerInitialId(activeListId);
                                  setListsManagerOpen(true);
                                }}
                              >
                                管理列表
                              </Button>
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={clearActiveList}
                              >
                                返回全部动态
                              </Button>
                            </div>
                          </div>
                        )
                      ) : sort === 'following' ? (
                        hasActiveFilters ? (
                          <div
                            data-testid="empty-following-filtered"
                            className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-line-strong bg-surface/80 py-20 px-6 text-center"
                          >
                            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-surface-muted text-ink-secondary">
                              <Search className="h-5 w-5" />
                            </div>
                            <h2 className="mt-4 text-base font-bold text-ink-primary">
                              当前关注流中没有符合筛选条件的动态
                            </h2>
                            <p className="mt-1.5 max-w-sm text-xs leading-relaxed text-ink-secondary">
                              可以清除筛选条件查看全部关注动态，或在全部社区动态中继续搜索。
                            </p>
                            <div className="mt-5 flex flex-wrap justify-center gap-2.5">
                              <Button
                                variant="gradient"
                                onClick={resetAllFilters}
                              >
                                清除筛选
                              </Button>
                              <Button
                                variant="outline"
                                onClick={() => changeFeedSort('latest')}
                              >
                                在全部动态中搜索
                              </Button>
                            </div>
                          </div>
                        ) : (
                          <div
                            data-testid="empty-following-starter-packs"
                            className="rounded-2xl border border-dashed border-line-strong bg-surface/90 p-5 sm:p-6 shadow-card"
                          >
                            <div className="mb-4 flex flex-col items-center text-center">
                              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-accent-soft text-accent-text">
                                <Users className="h-5 w-5" />
                              </div>
                              <h2 className="mt-3 text-base font-bold text-ink-primary">
                                关注的作者与话题暂未有新动态
                              </h2>
                              <p className="mt-1 max-w-md text-xs leading-relaxed text-ink-secondary">
                                关注感兴趣的热门话题或挑选话题入门包批量关注活跃创作者，马上填充你的关注时间线。
                              </p>
                            </div>

                            {discoverTopics.length > 0 && (
                              <div
                                data-testid="empty-following-topics"
                                className="mb-4 rounded-xl border border-line-subtle bg-surface-subtle/50 p-3.5"
                              >
                                <div className="mb-2.5 flex items-center justify-between">
                                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-ink-primary">
                                    <Hash className="h-3.5 w-3.5 text-accent-text" />
                                    关注热门话题
                                  </span>
                                  <span className="text-[11px] text-ink-muted">
                                    关注后将自动混入「我的关注」
                                  </span>
                                </div>
                                <div className="flex flex-wrap gap-2">
                                  {discoverTopics.slice(0, 6).map((topic) => {
                                    const followed = isTopicFollowed(topic.tag);
                                    const pending = isTopicFollowPending(
                                      topic.tag,
                                    );
                                    return (
                                      <button
                                        key={topic.tag}
                                        type="button"
                                        data-testid="empty-following-topic-btn"
                                        aria-pressed={followed}
                                        disabled={pending}
                                        onClick={() => {
                                          void toggleTopicFollow(topic.tag, {
                                            postsCount: topic.postsCount,
                                            heatScore: topic.heatScore,
                                          });
                                        }}
                                        className={cn(
                                          'inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors disabled:opacity-50',
                                          followed
                                            ? 'bg-accent text-accent-foreground'
                                            : 'border border-line-subtle bg-surface text-ink-primary hover:border-accent/50 hover:text-accent-text',
                                        )}
                                      >
                                        <span>#{topic.tag}</span>
                                        <span className="text-[11px] opacity-80">
                                          {followed ? '已关注' : '+ 关注'}
                                        </span>
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                            )}

                            <React.Suspense
                              fallback={
                                <div className="h-44 animate-pulse rounded-xl bg-surface-muted/60" />
                              }
                            >
                              <StarterPackSelector
                                mode="inline"
                                refreshKey={discoverRefreshKey}
                                onOpenUserProfile={goUserProfile}
                                onToast={showToast}
                                onFollowed={(res) => {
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
                              />
                            </React.Suspense>

                            <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5 border-t border-line-subtle pt-4">
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => changeFeedSort('latest')}
                              >
                                浏览最新动态
                              </Button>
                            </div>
                          </div>
                        )
                      ) : (
                        <div
                          data-testid={
                            hasActiveFilters
                              ? 'empty-feed-filtered'
                              : 'empty-feed-default'
                          }
                          className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-line-strong bg-surface/80 py-20 px-6 text-center"
                        >
                          <div className="animate-float-slow flex h-14 w-14 items-center justify-center rounded-2xl bg-surface-muted text-ink-secondary">
                            <ImageIcon className="h-6 w-6" />
                          </div>
                          <h2 className="mt-4 text-base font-bold text-ink-primary">
                            {hasActiveFilters
                              ? '没有找到匹配的动态'
                              : '这里还是一片空白'}
                          </h2>
                          <p className="mt-1.5 max-w-sm text-xs leading-relaxed text-ink-secondary">
                            {hasActiveFilters
                              ? '换个关键词或筛选条件试试看，或者发布一条相关动态。'
                              : '写下你的代码心得、架构思考或生活片段，成为社区的第一批分享者。'}
                          </p>
                          <div className="mt-5 flex flex-wrap justify-center gap-2.5">
                            {hasActiveFilters ? (
                              <>
                                <Button
                                  variant="gradient"
                                  onClick={resetAllFilters}
                                >
                                  清除筛选
                                </Button>
                                <Button
                                  variant="outline"
                                  onClick={handleOpenCompose}
                                >
                                  <Plus className="h-4 w-4" />
                                  发布相关动态
                                </Button>
                              </>
                            ) : (
                              <Button
                                variant="gradient"
                                onClick={handleOpenCompose}
                              >
                                <Plus className="h-4 w-4" />
                                发布第一条动态
                              </Button>
                            )}
                          </div>
                        </div>
                      )
                    ) : (
                      <FeedPostList
                        posts={posts}
                        currentUserId={user?.id ?? null}
                        focusedPostId={focusedPostId}
                        hidden={activeNav !== 'feed'}
                        total={total}
                        baseOffset={baseOffset}
                        hasMore={hasMore}
                        loadingMore={loadingMore}
                        loadMoreError={loadMoreError}
                        nextPageHref={nextPageHref}
                        onLoadMore={loadMorePosts}
                        onOpen={openPostDetail}
                        onToggleLike={handleToggleLike}
                        onToggleBookmark={handleToggleBookmark}
                        onToggleRepost={handleToggleRepost}
                        onQuotePost={handleRequestQuotePost}
                        onDetachQuote={handleDetachQuote}
                        onShareViaDm={handleRequestShareViaDm}
                        onPostShared={handlePostSharedCount}
                        onRequireAuth={handleRequireAuth}
                        onPollUpdated={handlePollUpdated}
                        onToast={showToast}
                        onOpenAuthor={goUserProfile}
                        onSelectTag={handleToggleTopicTag}
                        onAddAuthorToList={handleAddAuthorToList}
                        onToggleMuteThread={handleToggleMuteThread}
                        onMuteAuthor={handleMuteAuthor}
                        onBlockAuthor={handleBlockAuthor}
                        onReportPost={handleReportPost}
                        onEditPost={handleEditPost}
                        onDeletePost={handleDeletePost}
                        onTogglePin={handleTogglePin}
                        onViewHistory={handleViewHistory}
                      />
                    )}
                  </div>
                )}

                {activeNav === 'post' && detailPostId && (
                  <React.Suspense fallback={<ViewFallback />}>
                    <PostDetailView
                      postId={detailPostId}
                      targetCommentId={detailCommentId}
                      currentUser={user}
                      authRevision={authRevision}
                      isAdmin={isAdmin}
                      initialEditMode={detailInitialEditMode}
                      onEditModeConsumed={() => setDetailInitialEditMode(false)}
                      initialFocusReply={detailInitialFocusReply}
                      onFocusReplyConsumed={() =>
                        setDetailInitialFocusReply(false)
                      }
                      shareSync={shareSync}
                      postSync={postSync}
                      topics={discoverTopics}
                      onBack={closePostDetail}
                      onGoFeed={handleGoFeed}
                      onOpenPost={openPostDetail}
                      onRequireAuth={handleRequireAuth}
                      onPostUpdated={(updated, meta) => {
                        syncUpdatedPost(updated, {
                          includeEngagement: true,
                          pinChanged: meta?.pinChanged,
                          refreshDiscover:
                            shouldRefreshDiscoverForPostUpdate(meta),
                        });
                      }}
                      onPostDeleted={(deletedId) => {
                        removePost(deletedId, true);
                        setBookmarksRefreshKey((k) => k + 1);
                        setProfileRefreshKey((k) => k + 1);
                        setDiscoverRefreshKey((k) => k + 1);
                      }}
                      onQuotePost={handleRequestQuotePost}
                      onDetachQuote={handleDetachQuote}
                      onShareViaDm={handleRequestShareViaDm}
                      onPostShared={handlePostSharedCount}
                      onToast={showToast}
                      onOpenAuthor={goUserProfile}
                      onSelectTag={handleSelectTagFromAnyView}
                      onPostLoaded={(loadedPost, loadErr, loadMeta) => {
                        setDetailPostMeta({
                          postId: detailPostId,
                          title: loadedPost
                            ? `${extractPostHeadline(loadedPost.content, 60)} - ${loadedPost.author.nickname}`
                            : null,
                          notFound: Boolean(
                            !loadedPost && loadErr && loadMeta?.notFound,
                          ),
                        });
                      }}
                    />
                  </React.Suspense>
                )}

                {isBookmarksMounted && (
                  <div
                    className={cn(
                      'pt-5',
                      activeNav !== 'bookmarks' && 'hidden',
                    )}
                  >
                    {user ? (
                      <React.Suspense fallback={<ViewFallback />}>
                        <BookmarksView
                          hidden={activeNav !== 'bookmarks'}
                          currentUser={user}
                          refreshKey={bookmarksRefreshKey}
                          shareSync={shareSync}
                          postSync={postSync}
                          onRequireAuth={handleRequireAuth}
                          onOpenPost={openPostDetail}
                          onOpenAuthor={goUserProfile}
                          onSelectTag={handleSelectTagFromAnyView}
                          onQuotePost={handleRequestQuotePost}
                          onDetachQuote={handleDetachQuote}
                          onShareViaDm={handleRequestShareViaDm}
                          onPostShared={handlePostSharedCount}
                          onToast={showToast}
                          onGoFeed={handleGoFeed}
                          onBookmarkChanged={handlePostBookmarkChanged}
                          onLikeChanged={handlePostLikeChanged}
                          onPollUpdated={handlePollUpdated}
                          onAddAuthorToList={handleAddAuthorToList}
                          onMuteAuthor={handleMuteAuthor}
                          onBlockAuthor={handleBlockAuthor}
                          onReportPost={handleReportPost}
                          onEditPost={handleEditPost}
                          onDeletePost={handleDeletePost}
                          onTogglePin={handleTogglePin}
                          onViewHistory={handleViewHistory}
                        />
                      </React.Suspense>
                    ) : authLoaded ? (
                      <AuthGateCard
                        icon={<Bookmark className="h-10 w-10 text-ink-muted" />}
                        title="登录后查看个人收藏"
                        description="保存你喜欢的技术文章与动态，随时在收藏页集中回顾"
                        onLogin={() => requireAuthThen()}
                      />
                    ) : (
                      <ViewFallback />
                    )}
                  </div>
                )}

                {activeNav === 'topics' && (
                  <div className="pt-5">
                    <React.Suspense fallback={<ViewFallback />}>
                      <TopicsHubView
                        page={topicsPage}
                        onChangePage={goTopicsIndex}
                        onSelectTag={handleSelectTagFromAnyView}
                        onGoFeed={handleGoFeed}
                      />
                    </React.Suspense>
                  </div>
                )}

                {activeNav === 'moderation_list' && viewingModerationListId && (
                  <div className="pt-5">
                    <React.Suspense fallback={<ViewFallback />}>
                      <ModerationListDetailView
                        listId={viewingModerationListId}
                        user={user}
                        onGoBack={handleGoFeed}
                        onOpenUserProfile={goUserProfile}
                        onRequireAuth={requireAuthThen}
                        onReportTarget={setFeedReportTarget}
                        onToast={showToast}
                      />
                    </React.Suspense>
                  </div>
                )}

                {activeNav === 'starter_pack' && viewingStarterPackId && (
                  <div className="pt-5">
                    <React.Suspense fallback={<ViewFallback />}>
                      <StarterPackDetailView
                        packId={viewingStarterPackId}
                        user={user}
                        onGoBack={handleGoFeed}
                        onOpenUserProfile={goUserProfile}
                        onRequireAuth={requireAuthThen}
                        onToast={showToast}
                        onFollowStateChanged={() => {
                          setProfileRefreshKey((k) => k + 1);
                          setDiscoverRefreshKey((k) => k + 1);
                        }}
                      />
                    </React.Suspense>
                  </div>
                )}

                {activeNav === 'notifications' && (
                  <div className="pt-5">
                    {user ? (
                      <React.Suspense fallback={<ViewFallback />}>
                        <NotificationsView
                          key={user.id}
                          onUnreadUpdated={setNotificationsUnread}
                          onOpenPost={openPostDetail}
                          onOpenUserProfile={goUserProfile}
                          onToast={showToast}
                        />
                      </React.Suspense>
                    ) : authLoaded ? (
                      <AuthGateCard
                        icon={<Bell className="h-10 w-10 text-ink-muted" />}
                        title="登录后查看通知中心"
                        description="实时接收好友的点赞、评论与新增关注提醒"
                        onLogin={goNotifications}
                      />
                    ) : (
                      <ViewFallback />
                    )}
                  </div>
                )}

                {activeNav === 'messages' && (
                  <div
                    className={cn(
                      'md:flex md:min-h-0 md:flex-1 md:flex-col md:pt-5 md:pb-5',
                      isMobileImmersiveChat ? 'pt-0' : 'pt-3',
                    )}
                  >
                    {user ? (
                      <React.Suspense fallback={<ViewFallback />}>
                        <MessagesView
                          key={user.id}
                          currentUser={user}
                          initialPeerId={messagePeerId}
                          onOpenPost={openPostDetail}
                          onOpenUserProfile={goUserProfile}
                          onUnreadUpdated={setMessagesUnread}
                          onActivePeerChange={setHasActiveMessagePeer}
                        />
                      </React.Suspense>
                    ) : authLoaded ? (
                      <AuthGateCard
                        icon={
                          <MessageSquare className="h-10 w-10 text-ink-muted" />
                        }
                        title="登录后查看站内私信"
                        description="使用邮箱验证码登录，即可与社区好友实时发送私信"
                        onLogin={() => goMessages()}
                      />
                    ) : (
                      <ViewFallback />
                    )}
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
                          onRequireAuth={() => requireAuthThen()}
                          onOpenEditProfile={() => setProfileOpen(true)}
                          onOpenSafetyLists={(tab = 'blocks') => {
                            setSafetyListsTab(tab);
                            setSafetyListsOpen(true);
                          }}
                          onOpenAccountSecurity={(tab = 'sessions') => {
                            setAccountSecurityTab(tab);
                            setAccountSecurityOpen(true);
                          }}
                          onOpenDataExport={() => setDataExportOpen(true)}
                          onOpenPost={openPostDetail}
                          onOpenUserProfile={goUserProfile}
                          onOpenStarterPack={goStarterPack}
                          onOpenModerationList={goModerationList}
                          onSelectTag={handleSelectTagFromAnyView}
                          onStartMessage={(peerId) => goMessages(peerId)}
                          onQuotePost={handleRequestQuotePost}
                          onDetachQuote={handleDetachQuote}
                          onShareViaDm={handleRequestShareViaDm}
                          onPostShared={handlePostSharedCount}
                          onToast={showToast}
                          onAddAuthorToList={handleAddAuthorToList}
                          onMuteAuthor={handleMuteAuthor}
                          onBlockAuthor={handleBlockAuthor}
                          onReportPost={handleReportPost}
                          onEditPost={handleEditPost}
                          onDeletePost={handleDeletePost}
                          onViewHistory={handleViewHistory}
                          onUserListsChanged={() => {
                            void loadUserLists();
                            if (activeListIdRef.current) {
                              feedLoadedKeyRef.current = null;
                            }
                          }}
                          onLikeChanged={handlePostLikeChanged}
                          onBookmarkChanged={handlePostBookmarkChanged}
                          onPollUpdated={handlePollUpdated}
                          onPinChanged={handleProfilePinChanged}
                          onCurrentUserUpdated={(updated) => {
                            setUser(updated);
                            setProfileRefreshKey((k) => k + 1);
                            setAuthRevision((r) => r + 1);
                          }}
                          onProfileLoaded={(loadedProfile, loadErr) => {
                            setViewingProfileMeta({
                              userId: resolvedProfileId,
                              nickname: loadedProfile?.nickname ?? null,
                              notFound: Boolean(!loadedProfile && loadErr),
                            });
                          }}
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
                    hidden={activeNav !== 'feed'}
                    searchInput={searchInput}
                    searchInputRef={desktopSearchInputRef}
                    activeQuery={activeQuery}
                    authorFilter={authorFilter}
                    sinceFilter={sinceFilter}
                    untilFilter={untilFilter}
                    langFilter={langFilter}
                    savedSearches={savedSearches}
                    savedSearchesLoading={savedSearchesLoading}
                    savedSearchesError={savedSearchesError}
                    onRetrySavedSearches={loadSavedSearches}
                    recentSearches={recentSearches}
                    onSelectSavedSearch={handleApplySearchSuggestion}
                    onDeleteSavedSearch={handleDeleteSavedSearch}
                    deletingSavedSearchId={deletingSavedSearchId}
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
                    onSearchInputChange={handleSearchInputChange}
                    onSearchSubmit={handleSearchSubmit}
                    onClearSearch={handleClearSearch}
                    onApplyStructuredFilters={applyStructuredFilters}
                    onOpenShortcutsHelp={() => setShortcutsHelpOpen(true)}
                  />
                </React.Suspense>
              </ErrorBoundary>
            )}
          </div>
        </div>
      </div>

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

      {authOpen && (
        <ErrorBoundary
          variant="dialog"
          resetKeys={[authOpen, authMode]}
          onClose={() => {
            setAuthOpen(false);
            setPendingAction(null);
          }}
        >
          <React.Suspense fallback={<DialogLoadingFallback />}>
            <AuthDialog
              open={authOpen}
              mode={authMode}
              onOpenChange={(v) => {
                setAuthOpen(v);
                if (!v) setPendingAction(null);
              }}
              onSuccess={(loggedUser, meta) => {
                resetUnauthorizedThrottle('community');
                const previousUserId = user?.id;
                realtimeClient.disconnect();
                applyAccountTransition(loggedUser, undefined, previousUserId);
                if (meta?.reactivated) {
                  showToast('账号已恢复正常使用，欢迎回来！', 'success');
                }
                if (pendingAction) {
                  const act = pendingAction;
                  setPendingAction(null);
                  act();
                } else if (meta?.isNewUser && authMode === 'login') {
                  setOnboardingInitialStep(meta.hasCustomNickname ? 2 : 1);
                  setOnboardingEntrySource('signup');
                  setOnboardingOpen(true);
                }
              }}
            />
          </React.Suspense>
        </ErrorBoundary>
      )}

      {onboardingOpen && user && (
        <ErrorBoundary
          variant="dialog"
          resetKeys={[onboardingOpen, user.id]}
          onClose={() => setOnboardingOpen(false)}
        >
          <React.Suspense fallback={<DialogLoadingFallback />}>
            <OnboardingWizardDialog
              open={onboardingOpen}
              user={user}
              initialStep={onboardingInitialStep}
              entrySource={onboardingEntrySource}
              onOpenChange={setOnboardingOpen}
              onProfileUpdated={(updated) => {
                setUser(updated);
                refreshAccounts();
                setProfileRefreshKey((k) => k + 1);
                setDiscoverRefreshKey((k) => k + 1);
              }}
              onCompleted={({
                followedCount,
                alreadyFollowingCount = 0,
                skippedCount = 0,
                switchToFollowing,
              }) => {
                setDiscoverRefreshKey((k) => k + 1);
                setProfileRefreshKey((k) => k + 1);
                if (switchToFollowing) {
                  feedLoadedKeyRef.current = null;
                  const needsNavOrFilterReset =
                    activeNav !== 'feed' ||
                    sort !== 'following' ||
                    Boolean(
                      activeTag ||
                        activeQuery ||
                        authorFilter ||
                        sinceFilter ||
                        untilFilter ||
                        langFilter,
                    );
                  if (needsNavOrFilterReset) {
                    changeFeedSort('following', { resetFilters: true });
                  } else {
                    void loadPosts();
                  }
                }
                if (followedCount > 0) {
                  if (skippedCount > 0) {
                    showToast(
                      `已关注 ${followedCount} 位创作者，另有 ${skippedCount} 位因拉黑或不可用被跳过`,
                    );
                  } else if (alreadyFollowingCount > 0) {
                    showToast(
                      `已新增关注 ${followedCount} 位创作者（${alreadyFollowingCount} 位此前已关注）`,
                    );
                  } else {
                    showToast(
                      onboardingEntrySource === 'discover'
                        ? `已关注 ${followedCount} 位创作者`
                        : `已关注 ${followedCount} 位创作者，欢迎来到社区！`,
                    );
                  }
                } else {
                  showToast('未新增关注，请调整勾选后重试');
                }
              }}
              onToast={showToast}
            />
          </React.Suspense>
        </ErrorBoundary>
      )}

      {composeOpen && (
        <ErrorBoundary
          variant="dialog"
          resetKeys={[composeOpen, quotingPost?.id]}
          onClose={() => {
            setComposeOpen(false);
            setQuotingPost(null);
          }}
        >
          <React.Suspense fallback={<DialogLoadingFallback />}>
            <ComposeDialog
              open={composeOpen}
              currentUser={user}
              quotedPost={quotingPost}
              initialTag={quotingPost ? undefined : activeTag || undefined}
              onOpenChange={(open) => {
                setComposeOpen(open);
                if (!open) setQuotingPost(null);
              }}
              onCreated={handlePostCreated}
            />
          </React.Suspense>
        </ErrorBoundary>
      )}

      {Boolean(shareDmPost) && (
        <ErrorBoundary
          variant="dialog"
          resetKeys={[shareDmPost?.id]}
          onClose={() => setShareDmPost(null)}
        >
          <React.Suspense fallback={<DialogLoadingFallback />}>
            <ShareViaDmDialog
              post={shareDmPost}
              open={Boolean(shareDmPost)}
              onOpenChange={(open) => {
                if (!open) setShareDmPost(null);
              }}
              onShared={(postId, sharesCount) => {
                handlePostSharedCount(postId, sharesCount);
              }}
              onToast={showToast}
            />
          </React.Suspense>
        </ErrorBoundary>
      )}

      {profileOpen && (
        <ErrorBoundary
          variant="dialog"
          resetKeys={[profileOpen, user?.id]}
          onClose={() => setProfileOpen(false)}
        >
          <React.Suspense fallback={<DialogLoadingFallback />}>
            <ProfileDialog
              open={profileOpen}
              user={user}
              onOpenChange={setProfileOpen}
              onUpdated={(updated) => {
                setUser(updated);
                refreshAccounts();
                setProfileRefreshKey((k) => k + 1);
                setDiscoverRefreshKey((k) => k + 1);
                setAuthRevision((r) => r + 1);
              }}
              onOpenAccountSecurity={(tab = 'email') => {
                setAccountSecurityTab(tab);
                setAccountSecurityOpen(true);
              }}
            />
          </React.Suspense>
        </ErrorBoundary>
      )}

      {mobileAccountOpen && (
        <ErrorBoundary
          variant="dialog"
          resetKeys={[mobileAccountOpen, user?.id]}
          onClose={() => setMobileAccountOpen(false)}
        >
          <React.Suspense fallback={<DialogLoadingFallback />}>
            <MobileAccountDialog
              open={mobileAccountOpen}
              onOpenChange={setMobileAccountOpen}
              user={user}
              accounts={accounts}
              switchingAccountId={switchingAccountId}
              onSwitchAccount={handleSwitchAccount}
              onAddAccount={() => {
                setAuthMode('add');
                setAuthOpen(true);
              }}
              onViewProfile={goMyProfile}
              onOpenSettingsCenter={() => navigateToPath('/settings/profile')}
              onEditProfile={() => setProfileOpen(true)}
              onOpenUserLists={() => {
                setListsManagerInitialId(activeListId || null);
                setListsManagerOpen(true);
              }}
              onOpenNotificationSettings={() =>
                setNotificationSettingsOpen(true)
              }
              onOpenSafetyLists={() => {
                setSafetyListsTab('blocks');
                setSafetyListsOpen(true);
              }}
              onOpenAccountSecurity={() => {
                setAccountSecurityTab('sessions');
                setAccountSecurityOpen(true);
              }}
              onOpenDataExport={() => setDataExportOpen(true)}
              onLogout={handleLogout}
            />
          </React.Suspense>
        </ErrorBoundary>
      )}

      {user && notificationSettingsOpen && (
        <ErrorBoundary
          variant="dialog"
          resetKeys={[notificationSettingsOpen, user.id]}
          onClose={() => setNotificationSettingsOpen(false)}
        >
          <React.Suspense fallback={<DialogLoadingFallback />}>
            <NotificationPreferencesDialog
              open={notificationSettingsOpen}
              onOpenChange={setNotificationSettingsOpen}
              onOpenUser={(targetUserId) => {
                setNotificationSettingsOpen(false);
                goUserProfile(targetUserId);
              }}
              onToast={showToast}
            />
          </React.Suspense>
        </ErrorBoundary>
      )}

      {user && safetyListsOpen && (
        <ErrorBoundary
          variant="dialog"
          resetKeys={[safetyListsOpen, user.id]}
          onClose={() => setSafetyListsOpen(false)}
        >
          <React.Suspense fallback={<DialogLoadingFallback />}>
            <SafetyListsDialog
              open={safetyListsOpen}
              user={user}
              initialTab={safetyListsTab}
              onOpenChange={setSafetyListsOpen}
              onOpenUser={goUserProfile}
              onOpenPost={openPostDetail}
              onOpenModerationList={goModerationList}
              onOpenDataExport={() => setDataExportOpen(true)}
              onPrivacyUpdated={(nextPrivate) => {
                setUser((prev) =>
                  prev ? { ...prev, isPrivate: nextPrivate } : prev,
                );
                setProfileRefreshKey((k) => k + 1);
                void loadUnreadSummary(user);
              }}
              onPostSubscriptionPolicyUpdated={(nextPolicy) => {
                setUser((prev) =>
                  prev ? { ...prev, postSubscriptionPolicy: nextPolicy } : prev,
                );
              }}
              onAccessibilityUpdated={(nextRequireAltText) => {
                setUser((prev) =>
                  prev ? { ...prev, requireAltText: nextRequireAltText } : prev,
                );
              }}
              onLanguagePreferencesUpdated={(prefs) => {
                setUser((prev) =>
                  prev
                    ? {
                        ...prev,
                        preferredLanguages: prefs.preferredLanguages,
                        defaultPostLanguage: prefs.defaultPostLanguage,
                      }
                    : prev,
                );
                setAuthRevision((r) => r + 1);
              }}
              onChanged={(msg, tone = 'info') => {
                showToast(msg, tone);
                void loadUnreadSummary(user);
              }}
            />
          </React.Suspense>
        </ErrorBoundary>
      )}

      {user && accountSecurityOpen && (
        <ErrorBoundary
          variant="dialog"
          resetKeys={[accountSecurityOpen, user.id]}
          onClose={() => setAccountSecurityOpen(false)}
        >
          <React.Suspense fallback={<DialogLoadingFallback />}>
            <AccountSecurityDialog
              open={accountSecurityOpen}
              user={user}
              initialTab={accountSecurityTab}
              onOpenChange={setAccountSecurityOpen}
              onEmailUpdated={(updated, revokedCount) => {
                setUser(updated);
                refreshAccounts();
                setProfileRefreshKey((k) => k + 1);
                setAuthRevision((r) => r + 1);
                showToast(
                  revokedCount > 0
                    ? `绑定邮箱已更新为 ${updated.email}，已下线其他 ${revokedCount} 台设备`
                    : `绑定邮箱已更新为 ${updated.email}`,
                  'success',
                );
              }}
              onAccountClosed={(res, reason) => {
                const previousUserId = user.id;
                realtimeClient.disconnect();
                setAccountSecurityOpen(false);
                applyAccountTransition(
                  res.activeUser,
                  res.accounts,
                  previousUserId,
                );
                if (reason === 'deactivated') {
                  showToast(
                    res.activeUser
                      ? `账号已临时停用，已切换至 ${res.activeUser.nickname}`
                      : '账号已临时停用，随时可通过原邮箱重新登录恢复',
                    'info',
                  );
                } else {
                  showToast(
                    res.activeUser
                      ? `账号已永久注销，已切换至 ${res.activeUser.nickname}`
                      : '账号已永久注销，感谢你的使用',
                    'info',
                  );
                }
              }}
              onOpenDataExport={() => {
                setAccountSecurityOpen(false);
                setDataExportOpen(true);
              }}
              onAccessibilityUpdated={(nextRequireAltText) => {
                setUser((prev) =>
                  prev ? { ...prev, requireAltText: nextRequireAltText } : prev,
                );
              }}
              onNotify={(msg, tone = 'info') => showToast(msg, tone)}
            />
          </React.Suspense>
        </ErrorBoundary>
      )}

      {user && dataExportOpen && (
        <ErrorBoundary
          variant="dialog"
          resetKeys={[dataExportOpen, user.id]}
          onClose={() => setDataExportOpen(false)}
        >
          <React.Suspense fallback={<DialogLoadingFallback />}>
            <DataExportDialog
              open={dataExportOpen}
              onOpenChange={setDataExportOpen}
              onToast={showToast}
            />
          </React.Suspense>
        </ErrorBoundary>
      )}

      {discoverDrawerOpen && (
        <ErrorBoundary
          variant="dialog"
          onClose={() => setDiscoverDrawerOpen(false)}
        >
          <React.Suspense fallback={<DialogLoadingFallback />}>
            <MobileDiscoverDrawer
              {...sharedDiscoverCardProps}
              open={discoverDrawerOpen}
              onOpenChange={setDiscoverDrawerOpen}
            />
          </React.Suspense>
        </ErrorBoundary>
      )}

      {feedMuteTarget && (
        <ErrorBoundary
          variant="dialog"
          resetKeys={[feedMuteTarget.userId]}
          onClose={() => setFeedMuteTarget(null)}
        >
          <React.Suspense fallback={<DialogLoadingFallback />}>
            <MuteOptionsDialog
              open={Boolean(feedMuteTarget)}
              target={feedMuteTarget}
              onOpenChange={(open) => {
                if (!open) setFeedMuteTarget(null);
              }}
              onMuted={(result) => {
                showToast(`已屏蔽 ${result.nickname}，其动态已从信息流隐藏`);
              }}
            />
          </React.Suspense>
        </ErrorBoundary>
      )}

      {feedBlockTarget && (
        <ErrorBoundary
          variant="dialog"
          resetKeys={[feedBlockTarget.userId]}
          onClose={() => {
            setFeedBlockTarget(null);
            setFeedBlockError(null);
          }}
        >
          <React.Suspense fallback={<DialogLoadingFallback />}>
            <ConfirmDialog
              open={Boolean(feedBlockTarget)}
              onOpenChange={(open) => {
                if (!feedBlocking && !open) {
                  setFeedBlockTarget(null);
                  setFeedBlockError(null);
                }
              }}
              title={
                feedBlockTarget
                  ? `确认拉黑 ${feedBlockTarget.nickname}？`
                  : '确认拉黑该用户？'
              }
              description="拉黑后将自动解除双方关注，隐藏其所有动态与评论，并禁止互相私信和互动。对方不会收到拉黑通知。"
              confirmLabel="确认拉黑"
              cancelLabel="取消"
              variant="destructive"
              loading={feedBlocking}
              error={feedBlockError}
              onConfirm={async () => {
                if (!feedBlockTarget || feedBlocking) return;
                setFeedBlocking(true);
                setFeedBlockError(null);
                try {
                  await api.blockUser(feedBlockTarget.userId);
                  const blockedId = feedBlockTarget.userId;
                  const blockedName = feedBlockTarget.nickname;
                  emitSafetySync({
                    userId: blockedId,
                    action: 'block',
                    nickname: blockedName,
                  });
                  setFeedBlockTarget(null);
                  showToast(`已拉黑 ${blockedName}`);
                } catch (err) {
                  setFeedBlockError(
                    err instanceof ApiError
                      ? err.message
                      : '拉黑失败，请稍后重试',
                  );
                } finally {
                  setFeedBlocking(false);
                }
              }}
              testId="feed-block-confirm-dialog"
            />
          </React.Suspense>
        </ErrorBoundary>
      )}

      {feedReportTarget && (
        <ErrorBoundary
          variant="dialog"
          resetKeys={[feedReportTarget.targetType, feedReportTarget.targetId]}
          onClose={() => setFeedReportTarget(null)}
        >
          <React.Suspense fallback={<DialogLoadingFallback />}>
            <ReportDialog
              open={Boolean(feedReportTarget)}
              target={feedReportTarget}
              onOpenChange={(open) => {
                if (!open) setFeedReportTarget(null);
              }}
              onSubmitted={(msg) => showToast(msg)}
              onQuickMuted={(_authorId, nickname) => {
                showToast(`已屏蔽 ${nickname || '该用户'}`);
              }}
              onQuickBlocked={(_authorId, nickname) => {
                showToast(`已拉黑 ${nickname || '该用户'}`);
              }}
            />
          </React.Suspense>
        </ErrorBoundary>
      )}

      {editingPost && (
        <ErrorBoundary
          variant="dialog"
          resetKeys={[editingPost.id]}
          onClose={() => setEditingPost(null)}
        >
          <React.Suspense fallback={<DialogLoadingFallback />}>
            <EditPostDialog
              open={Boolean(editingPost)}
              post={editingPost}
              currentUser={user}
              onOpenChange={(open) => {
                if (!open) setEditingPost(null);
              }}
              onSaved={(updated) => {
                syncUpdatedPost(updated, {
                  refreshDiscover: true,
                  toastMessage: '动态已更新',
                });
              }}
            />
          </React.Suspense>
        </ErrorBoundary>
      )}

      {historyPostId && (
        <ErrorBoundary
          variant="dialog"
          resetKeys={[historyPostId]}
          onClose={() => setHistoryPostId(null)}
        >
          <React.Suspense fallback={<DialogLoadingFallback />}>
            <PostEditHistoryDialog
              open={Boolean(historyPostId)}
              postId={historyPostId}
              onOpenChange={(open) => {
                if (!open) setHistoryPostId(null);
              }}
            />
          </React.Suspense>
        </ErrorBoundary>
      )}

      {deletingPost && (
        <ErrorBoundary
          variant="dialog"
          resetKeys={[deletingPost.id]}
          onClose={() => {
            setDeletingPost(null);
            setDeletePostError(null);
          }}
        >
          <React.Suspense fallback={<DialogLoadingFallback />}>
            <ConfirmDialog
              open={Boolean(deletingPost)}
              onOpenChange={(open) => {
                if (!deletingPostBusy && !open) {
                  setDeletingPost(null);
                  setDeletePostError(null);
                }
              }}
              title="确认删除这条动态？"
              description="删除后将永久移除该动态及其全部评论与互动记录，此操作无法撤销。"
              confirmLabel="确认删除"
              cancelLabel="取消"
              variant="destructive"
              loading={deletingPostBusy}
              error={deletePostError}
              testId="delete-post-confirm-dialog"
              onConfirm={async () => {
                if (!deletingPost || deletingPostBusy) return;
                setDeletingPostBusy(true);
                setDeletePostError(null);
                try {
                  await api.deletePost(deletingPost.id);
                  removePost(deletingPost.id, true);
                  setBookmarksRefreshKey((k) => k + 1);
                  setProfileRefreshKey((k) => k + 1);
                  setDiscoverRefreshKey((k) => k + 1);
                  setDeletingPost(null);
                  showToast('动态已删除', 'success');
                } catch (err) {
                  setDeletePostError(
                    err instanceof ApiError
                      ? err.message
                      : '删除动态失败，请稍后重试',
                  );
                } finally {
                  setDeletingPostBusy(false);
                }
              }}
            />
          </React.Suspense>
        </ErrorBoundary>
      )}
      {listsManagerOpen && user && (
        <ErrorBoundary
          variant="dialog"
          resetKeys={[listsManagerInitialId, activeListId]}
          onClose={() => setListsManagerOpen(false)}
        >
          <React.Suspense fallback={<DialogLoadingFallback />}>
            <UserListsManagerDialog
              open={listsManagerOpen}
              onOpenChange={setListsManagerOpen}
              initialSelectedListId={listsManagerInitialId}
              activeListId={activeListId}
              onSelectListTimeline={(listId) => selectUserList(listId)}
              onOpenUser={goUserProfile}
              onListsChanged={(nextLists, deletedListId) => {
                setUserLists(nextLists);
                if (
                  deletedListId &&
                  activeListIdRef.current === deletedListId
                ) {
                  clearActiveList();
                } else if (activeListIdRef.current) {
                  feedLoadedKeyRef.current = null;
                  void loadPosts();
                }
              }}
              onToast={showToast}
            />
          </React.Suspense>
        </ErrorBoundary>
      )}
      {addToListTarget && user && (
        <ErrorBoundary
          variant="dialog"
          resetKeys={[addToListTarget.id, user.id]}
          onClose={() => setAddToListTarget(null)}
        >
          <React.Suspense fallback={<DialogLoadingFallback />}>
            <AddToListDialog
              open={Boolean(addToListTarget)}
              onOpenChange={(open) => {
                if (!open) setAddToListTarget(null);
              }}
              targetUser={addToListTarget}
              onToast={showToast}
              onListsChanged={() => {
                void loadUserLists();
                if (activeListIdRef.current) {
                  feedLoadedKeyRef.current = null;
                  void loadPosts();
                }
              }}
            />
          </React.Suspense>
        </ErrorBoundary>
      )}
      {shortcutsHelpOpen && (
        <ErrorBoundary
          variant="dialog"
          resetKeys={[shortcutsHelpOpen]}
          onClose={() => setShortcutsHelpOpen(false)}
        >
          <React.Suspense fallback={<DialogLoadingFallback />}>
            <KeyboardShortcutsDialog
              open={shortcutsHelpOpen}
              onOpenChange={setShortcutsHelpOpen}
            />
          </React.Suspense>
        </ErrorBoundary>
      )}
    </div>
  );
}
