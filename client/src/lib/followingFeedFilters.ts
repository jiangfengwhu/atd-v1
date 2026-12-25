export interface FollowingFeedFilterPreferences {
  followingHideReposts?: boolean | null;
  followingHideReplies?: boolean | null;
  followingHideQuotes?: boolean | null;
}

export interface ActiveFollowingFeedFilterBadge {
  key: 'reposts' | 'replies' | 'quotes';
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
  return badges;
}
