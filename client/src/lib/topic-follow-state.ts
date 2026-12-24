export interface FollowedTopicStateItem {
  tag: string;
  postsCount: number;
  heatScore: number;
  followedAt: string;
  isFollowing: true;
}

export interface TrendingTopicStateItem {
  tag: string;
  postsCount: number;
  heatScore: number;
  isFollowing?: boolean;
}

export function normalizeTopicKey(tag: string): string {
  return tag.trim().replace(/^#+/, '').trim().toLowerCase();
}

export function isTagFollowed(
  followedTopics: readonly FollowedTopicStateItem[],
  tag: string,
): boolean {
  const key = normalizeTopicKey(tag);
  if (!key) return false;
  return followedTopics.some((item) => normalizeTopicKey(item.tag) === key);
}

export function applyOptimisticTopicFollow<
  T extends FollowedTopicStateItem = FollowedTopicStateItem,
>(
  followedTopics: readonly T[],
  tag: string,
  nextFollowing: boolean,
  meta?: { postsCount?: number; heatScore?: number; followedAt?: string },
): FollowedTopicStateItem[] {
  const key = normalizeTopicKey(tag);
  if (!key) return [...followedTopics];

  if (!nextFollowing) {
    return followedTopics.filter((item) => normalizeTopicKey(item.tag) !== key);
  }

  const existing = followedTopics.find(
    (item) => normalizeTopicKey(item.tag) === key,
  );
  if (existing) {
    return followedTopics.map((item) =>
      normalizeTopicKey(item.tag) === key
        ? {
            ...item,
            tag: tag.trim().replace(/^#+/, '').trim() || item.tag,
            postsCount: meta?.postsCount ?? item.postsCount,
            heatScore: meta?.heatScore ?? item.heatScore,
            followedAt: meta?.followedAt ?? item.followedAt,
          }
        : item,
    );
  }

  const cleanTag = tag.trim().replace(/^#+/, '').trim();
  const nextItem: FollowedTopicStateItem = {
    tag: cleanTag,
    postsCount: meta?.postsCount ?? 0,
    heatScore: meta?.heatScore ?? 0,
    followedAt: meta?.followedAt ?? new Date().toISOString(),
    isFollowing: true,
  };
  return [nextItem, ...followedTopics];
}

export function syncTrendingTopicsFollowingState<
  T extends TrendingTopicStateItem = TrendingTopicStateItem,
>(
  topics: readonly T[],
  followedTopics: readonly FollowedTopicStateItem[],
): Array<T & { isFollowing: boolean }> {
  const followedKeys = new Set(
    followedTopics.map((item) => normalizeTopicKey(item.tag)),
  );
  return topics.map((topic) => ({
    ...topic,
    isFollowing: followedKeys.has(normalizeTopicKey(topic.tag)),
  }));
}
