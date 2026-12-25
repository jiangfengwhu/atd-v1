export type SearchableProfileActivityTab = 'posts' | 'media';

export interface ProfileSearchFilterState {
  query: string;
  tag: string | null;
}

export interface ProfileActivitySearchParams {
  q?: string;
  tag?: string;
}

export function isSearchableProfileTab(
  tab: string,
): tab is SearchableProfileActivityTab {
  return tab === 'posts' || tab === 'media';
}

export function hasActiveProfileFilters(
  state: ProfileSearchFilterState,
): boolean {
  return Boolean(state.query.trim() || state.tag?.trim());
}

/**
 * Build the optional `filters` argument for `api.getUserActivity`.
 * Returns `undefined` for non-searchable tabs (likes/comments/replies/bookmarks)
 * or when both `query` and `tag` are empty, keeping unfiltered requests identical
 * to the baseline behavior.
 */
export function buildProfileActivitySearchParams(
  tab: string,
  state: ProfileSearchFilterState,
): ProfileActivitySearchParams | undefined {
  if (!isSearchableProfileTab(tab)) {
    return undefined;
  }
  const q = state.query.trim();
  const tag = state.tag?.trim() ?? '';
  if (!q && !tag) {
    return undefined;
  }
  const filters: ProfileActivitySearchParams = {};
  if (q) filters.q = q;
  if (tag) filters.tag = tag;
  return filters;
}

/**
 * Toggle a featured tag selection (case-insensitive match clears selection).
 */
export function toggleSelectedFeaturedTag(
  currentTag: string | null,
  clickedTag: string,
): string | null {
  const normalizedClicked = clickedTag.trim();
  if (!normalizedClicked) return null;
  if (
    currentTag &&
    currentTag.trim().toLowerCase() === normalizedClicked.toLowerCase()
  ) {
    return null;
  }
  return normalizedClicked;
}

/**
 * Reconcile the currently selected featured tag against an updated featured
 * tags list using case-insensitive matching. Returns `null` when the selected
 * tag has been removed so stale filters are cleared immediately.
 */
export function reconcileSelectedFeaturedTag(
  selectedTag: string | null,
  nextTags: ReadonlyArray<{ tag: string }>,
): string | null {
  const normalizedSelected = selectedTag?.trim().toLowerCase();
  if (!normalizedSelected) {
    return null;
  }
  const stillExists = nextTags.some(
    (item) => item.tag.trim().toLowerCase() === normalizedSelected,
  );
  return stillExists ? selectedTag : null;
}

/**
 * Compute a deterministic cache key for ProfileView's activity fetch effect.
 * Includes `q` and `tag` only on searchable tabs so switching filters cleanly
 * re-triggers loading from offset 0 while non-searchable tabs stay unaffected.
 */
export function buildProfileActivityLoadKey(params: {
  userId: string;
  tab: string;
  refreshKey: number;
  query: string;
  tag: string | null;
}): string {
  const base = `${params.userId}:${params.tab}:${params.refreshKey}`;
  if (!isSearchableProfileTab(params.tab)) {
    return base;
  }
  const q = params.query.trim();
  const tag = params.tag?.trim() ?? '';
  if (!q && !tag) {
    return base;
  }
  return `${base}:q=${encodeURIComponent(q)}:tag=${encodeURIComponent(tag)}`;
}
