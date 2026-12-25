export interface FollowingFeedFilterPreferences {
  followingHideReposts?: boolean | null;
  followingHideReplies?: boolean | null;
  followingHideQuotes?: boolean | null;
  exclusiveListsCount?: number | null;
}

export interface ActiveFollowingFeedFilterBadge {
  key: 'reposts' | 'replies' | 'quotes' | 'exclusiveLists';
  label: string;
  testId: string;
}

export function getActiveFollowingFeedFilters(
  prefs: FollowingFeedFilterPreferences | null | undefined,
): ActiveFollowingFeedFilterBadge[] {
  if (!prefs) return [];
  const badges: ActiveFollowingFeedFilterBadge[] = [];
  if (prefs.followingHideReposts) {
    badges.push({
      key: 'reposts',
      label: '已隐藏转发',
      testId: 'following-filter-badge-reposts',
    });
  }
  if (prefs.followingHideReplies) {
    badges.push({
      key: 'replies',
      label: '已隐藏回复',
      testId: 'following-filter-badge-replies',
    });
  }
  if (prefs.followingHideQuotes) {
    badges.push({
      key: 'quotes',
      label: '已隐藏引用',
      testId: 'following-filter-badge-quotes',
    });
  }
  if (prefs.exclusiveListsCount && prefs.exclusiveListsCount > 0) {
    badges.push({
      key: 'exclusiveLists',
      label: '独占列表隐藏中',
      testId: 'following-filter-badge-exclusive-lists',
    });
  }
  return badges;
}
