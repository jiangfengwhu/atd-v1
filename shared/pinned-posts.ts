export const MAX_PINNED_POSTS = 5;

export function isPinnedQuotaFull(
  pinnedCount: number | undefined,
  maxPinnedPosts: number = MAX_PINNED_POSTS,
): boolean {
  return typeof pinnedCount === 'number' && pinnedCount >= maxPinnedPosts;
}

export function formatPinnedQuotaFullMessage(
  maxPinnedPosts: number = MAX_PINNED_POSTS,
): string {
  return `最多只能置顶 ${maxPinnedPosts} 条动态，请先取消一条已有置顶`;
}

export function formatPinActionLabel(options: {
  isPinned: boolean;
  pinnedCount?: number;
  maxPinnedPosts?: number;
}): string {
  const { isPinned, pinnedCount, maxPinnedPosts = MAX_PINNED_POSTS } = options;
  if (isPinned) {
    return '取消置顶';
  }
  if (typeof pinnedCount !== 'number') {
    return '置顶到主页';
  }
  if (pinnedCount >= maxPinnedPosts) {
    return `置顶已满（${pinnedCount}/${maxPinnedPosts}）`;
  }
  return `置顶到主页（${pinnedCount}/${maxPinnedPosts}）`;
}

export function formatPinnedBadgeLabel(
  pinnedPosition?: number,
  pinnedCount?: number,
): string {
  if (
    typeof pinnedPosition === 'number' &&
    pinnedPosition >= 0 &&
    typeof pinnedCount === 'number' &&
    pinnedCount > 0
  ) {
    return `已置顶 ${pinnedPosition + 1}/${pinnedCount}`;
  }
  return '已置顶';
}

export function formatPinReorderAnnouncement(
  positionZeroBased: number,
  totalPinned: number,
): string {
  return `已移至第 ${positionZeroBased + 1} 位，共 ${totalPinned} 条置顶`;
}
