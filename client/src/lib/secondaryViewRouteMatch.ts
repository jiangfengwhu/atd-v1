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
