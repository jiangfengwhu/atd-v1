export interface TopicFollowGatingInput {
  activeNav: string;
  activeTag: string;
  listMenuOpen: boolean;
  discoverDrawerOpen: boolean;
}

export interface UserListsGatingInput {
  activeNav: string;
  sort: string;
  activeListId: string;
  listMenuOpen: boolean;
  listsManagerOpen: boolean;
}

export interface HomeReadingMarkerGatingInput {
  userId: string | null | undefined;
  activeNav: string;
}

export function shouldEnableTopicFollow(
  input: TopicFollowGatingInput,
): boolean {
  return (
    input.activeNav === 'feed' ||
    input.activeNav === 'search' ||
    Boolean(input.activeTag) ||
    input.listMenuOpen ||
    input.discoverDrawerOpen
  );
}

export function shouldLoadUserLists(input: UserListsGatingInput): boolean {
  return (
    (input.activeNav === 'feed' && input.sort === 'following') ||
    Boolean(input.activeListId) ||
    input.listMenuOpen ||
    input.listsManagerOpen
  );
}

export function shouldInitHomeReadingMarker(
  input: HomeReadingMarkerGatingInput,
): boolean {
  return Boolean(input.userId) && input.activeNav === 'feed';
}
