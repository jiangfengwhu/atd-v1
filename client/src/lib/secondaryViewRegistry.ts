import {
  prefetchPublicPost,
  prefetchPublicUserProfile,
} from '@/lib/routeDataPrefetch';

export type SecondaryViewKey =
  | 'post'
  | 'messages'
  | 'notifications'
  | 'bookmarks'
  | 'topics'
  | 'starter_packs'
  | 'starter_pack'
  | 'curated_list'
  | 'moderation_list'
  | 'profile'
  | 'search';

export interface SecondaryViewRouteMatch {
  key: SecondaryViewKey;
  postId?: string;
  profileUserId?: string;
  starterPackId?: string;
  curatedListId?: string;
  moderationListId?: string;
}

export interface RetryableModuleLoader<T> {
  load: () => Promise<T>;
  reset: () => void;
}

export function createRetryableModuleLoader<T>(
  importer: () => Promise<T>,
): RetryableModuleLoader<T> {
  let cachedPromise: Promise<T> | null = null;
  return {
    load() {
      if (!cachedPromise) {
        cachedPromise = importer().catch((err) => {
          cachedPromise = null;
          throw err;
        });
      }
      return cachedPromise;
    },
    reset() {
      cachedPromise = null;
    },
  };
}

function extractSingleSegment(
  normalized: string,
  prefix: string,
): string | null {
  if (!normalized.startsWith(prefix)) return null;
  const rest = normalized.slice(prefix.length);
  if (!rest || rest.includes('/')) return null;
  try {
    const decoded = decodeURIComponent(rest).trim();
    return decoded || null;
  } catch {
    return null;
  }
}

export function matchSecondaryViewRoute(
  pathname: string,
): SecondaryViewRouteMatch | null {
  if (!pathname || pathname === '/') return null;

  const normalized =
    pathname.length > 1 && pathname.endsWith('/')
      ? pathname.slice(0, -1)
      : pathname;

  if (normalized === '/search') {
    return { key: 'search' };
  }
  if (normalized === '/bookmarks') {
    return { key: 'bookmarks' };
  }
  if (normalized === '/notifications') {
    return { key: 'notifications' };
  }
  if (normalized === '/messages') {
    return { key: 'messages' };
  }
  if (normalized === '/topics') {
    return { key: 'topics' };
  }
  if (normalized === '/starter-packs') {
    return { key: 'starter_packs' };
  }
  if (normalized === '/profile') {
    return { key: 'profile' };
  }

  const postId = extractSingleSegment(normalized, '/posts/');
  if (postId) {
    return { key: 'post', postId };
  }

  const userId =
    extractSingleSegment(normalized, '/users/') ??
    extractSingleSegment(normalized, '/u/');
  if (userId) {
    return { key: 'profile', profileUserId: userId };
  }

  const starterPackId = extractSingleSegment(normalized, '/starter-packs/');
  if (starterPackId) {
    return { key: 'starter_pack', starterPackId };
  }

  const curatedListId = extractSingleSegment(normalized, '/lists/');
  if (curatedListId) {
    return { key: 'curated_list', curatedListId };
  }

  const moderationListId = extractSingleSegment(
    normalized,
    '/moderation-lists/',
  );
  if (moderationListId) {
    return { key: 'moderation_list', moderationListId };
  }

  return null;
}

const postDetailLoader = createRetryableModuleLoader(() =>
  import('@/components/PostDetailView').then((m) => ({
    default: m.PostDetailView,
  })),
);
const bookmarksLoader = createRetryableModuleLoader(() =>
  import('@/components/BookmarksView').then((m) => ({
    default: m.BookmarksView,
  })),
);
const topicsHubLoader = createRetryableModuleLoader(() =>
  import('@/components/TopicsHubView').then((m) => ({
    default: m.TopicsHubView,
  })),
);
const moderationListDetailLoader = createRetryableModuleLoader(() =>
  import('@/components/ModerationListDetailView').then((m) => ({
    default: m.ModerationListDetailView,
  })),
);
const starterPacksDirectoryLoader = createRetryableModuleLoader(() =>
  import('@/components/StarterPacksDirectoryView').then((m) => ({
    default: m.StarterPacksDirectoryView,
  })),
);
const starterPackDetailLoader = createRetryableModuleLoader(() =>
  import('@/components/StarterPackDetailView').then((m) => ({
    default: m.StarterPackDetailView,
  })),
);
const curatedListDetailLoader = createRetryableModuleLoader(() =>
  import('@/components/CuratedListDetailView').then((m) => ({
    default: m.CuratedListDetailView,
  })),
);
const notificationsLoader = createRetryableModuleLoader(() =>
  import('@/components/NotificationsView').then((m) => ({
    default: m.NotificationsView,
  })),
);
const messagesLoader = createRetryableModuleLoader(() =>
  import('@/components/MessagesView').then((m) => ({
    default: m.MessagesView,
  })),
);
const profileLoader = createRetryableModuleLoader(() =>
  import('@/components/ProfileView').then((m) => ({
    default: m.ProfileView,
  })),
);
const searchResultsLoader = createRetryableModuleLoader(() =>
  import('@/components/SearchResultsView').then((m) => ({
    default: m.SearchResultsView,
  })),
);
const authGateCardLoader = createRetryableModuleLoader(() =>
  import('@/components/AuthGateCard').then((m) => ({
    default: m.AuthGateCard,
  })),
);

export const loadPostDetailView = () => postDetailLoader.load();
export const loadBookmarksView = () => bookmarksLoader.load();
export const loadTopicsHubView = () => topicsHubLoader.load();
export const loadModerationListDetailView = () =>
  moderationListDetailLoader.load();
export const loadStarterPacksDirectoryView = () =>
  starterPacksDirectoryLoader.load();
export const loadStarterPackDetailView = () => starterPackDetailLoader.load();
export const loadCuratedListDetailView = () => curatedListDetailLoader.load();
export const loadNotificationsView = () => notificationsLoader.load();
export const loadMessagesView = () => messagesLoader.load();
export const loadProfileView = () => profileLoader.load();
export const loadSearchResultsView = () => searchResultsLoader.load();
export const loadAuthGateCard = () => authGateCardLoader.load();

const SECONDARY_VIEW_LOADERS: Record<SecondaryViewKey, () => Promise<unknown>> =
  {
    post: loadPostDetailView,
    messages: loadMessagesView,
    notifications: loadNotificationsView,
    bookmarks: loadBookmarksView,
    topics: loadTopicsHubView,
    starter_packs: loadStarterPacksDirectoryView,
    starter_pack: loadStarterPackDetailView,
    curated_list: loadCuratedListDetailView,
    moderation_list: loadModerationListDetailView,
    profile: loadProfileView,
    search: loadSearchResultsView,
  };

export function preloadSecondaryViewForPath(
  pathname: string,
): SecondaryViewRouteMatch | null {
  const match = matchSecondaryViewRoute(pathname);
  if (!match) return null;

  void SECONDARY_VIEW_LOADERS[match.key]().catch(() => {});

  // Only prefetch public read-only endpoints; never prefetch auth-gated routes
  // (/messages, /notifications, /bookmarks, /profile) before auth state is known.
  if (match.key === 'post' && match.postId) {
    void prefetchPublicPost(match.postId);
  } else if (match.key === 'profile' && match.profileUserId) {
    void prefetchPublicUserProfile(match.profileUserId);
  }

  return match;
}
