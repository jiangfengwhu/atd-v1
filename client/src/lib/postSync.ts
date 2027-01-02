import type { PostItem } from './api';

export type PostSyncPatch = Partial<
  Pick<
    PostItem,
    | 'content'
    | 'contentTruncated'
    | 'primaryPreviewUrl'
    | 'imageUrl'
    | 'images'
    | 'tags'
    | 'mentions'
    | 'contentWarning'
    | 'selfLabels'
    | 'isSensitive'
    | 'hideLinkPreview'
    | 'poll'
    | 'isPinned'
    | 'pinOrder'
    | 'updatedAt'
    | 'editedAt'
    | 'viewsCount'
    | 'likesCount'
    | 'likedByMe'
    | 'bookmarksCount'
    | 'bookmarkedByMe'
    | 'commentsCount'
    | 'sharesCount'
    | 'repostsCount'
    | 'quotesCount'
    | 'repostedByMe'
    | 'quotedPost'
    | 'replyPolicy'
    | 'replyRules'
    | 'quotePolicy'
    | 'canQuote'
    | 'quoteDisabledReason'
    | 'feedbackTicket'
  >
>;

export interface PostSyncPinContext {
  authorId: string;
  pinnedPostIds?: string[];
  pinnedPostId: string | null;
}

export function resolvePinnedPostIds(pinContext: PostSyncPinContext): string[] {
  if (Array.isArray(pinContext.pinnedPostIds)) {
    return pinContext.pinnedPostIds;
  }
  return pinContext.pinnedPostId ? [pinContext.pinnedPostId] : [];
}

export interface PostSyncState {
  postId: string;
  patch: PostSyncPatch;
  pinContext?: PostSyncPinContext;
  seq: number;
}

export function patchPostInList(
  posts: PostItem[],
  postId: string,
  patch: Partial<PostItem>,
): PostItem[] {
  let changed = false;
  const patchKeys = Object.keys(patch) as (keyof PostItem)[];
  const next = posts.map((post) => {
    if (post.id !== postId) return post;
    const hasDiff = patchKeys.some((key) => !Object.is(post[key], patch[key]));
    if (!hasDiff) return post;
    changed = true;
    return { ...post, ...patch };
  });
  return changed ? next : posts;
}

export function applyPostSyncToList(
  posts: PostItem[],
  postId: string,
  patch: PostSyncPatch,
  pinContext?: PostSyncPinContext,
): PostItem[] {
  let changed = false;
  const patchKeys = Object.keys(patch) as (keyof PostSyncPatch)[];
  const pinOrderMap = pinContext
    ? new Map(resolvePinnedPostIds(pinContext).map((id, idx) => [id, idx]))
    : null;
  const next = posts.map((post) => {
    if (post.id === postId) {
      const effectivePatch: PostSyncPatch =
        pinContext && pinOrderMap && post.author.id === pinContext.authorId
          ? {
              ...patch,
              isPinned: pinOrderMap.has(post.id),
              pinOrder: pinOrderMap.get(post.id) ?? null,
            }
          : patch;
      const effectiveKeys =
        effectivePatch === patch
          ? patchKeys
          : (Object.keys(effectivePatch) as (keyof PostSyncPatch)[]);
      const hasDiff = effectiveKeys.some(
        (key) => !Object.is(post[key], effectivePatch[key]),
      );
      if (!hasDiff) return post;
      changed = true;
      return { ...post, ...effectivePatch };
    }
    if (pinContext && pinOrderMap && post.author.id === pinContext.authorId) {
      const nextPinOrder = pinOrderMap.get(post.id) ?? null;
      const shouldBePinned = nextPinOrder !== null;
      const currentPinOrder = post.pinOrder ?? null;
      if (
        Boolean(post.isPinned) !== shouldBePinned ||
        currentPinOrder !== nextPinOrder
      ) {
        changed = true;
        return { ...post, isPinned: shouldBePinned, pinOrder: nextPinOrder };
      }
    }
    return post;
  });
  return changed ? next : posts;
}

export function sortProfilePostsWithPinned(posts: PostItem[]): PostItem[] {
  const sorted = [...posts].sort((a, b) => {
    const pinDiff = Number(Boolean(b.isPinned)) - Number(Boolean(a.isPinned));
    if (pinDiff !== 0) return pinDiff;
    if (a.isPinned && b.isPinned) {
      const aOrder = a.pinOrder ?? Number.MAX_SAFE_INTEGER;
      const bOrder = b.pinOrder ?? Number.MAX_SAFE_INTEGER;
      if (aOrder !== bOrder) return aOrder - bOrder;
    }
    const aEventAt = a.repostedBy?.repostedAt ?? a.createdAt;
    const bEventAt = b.repostedBy?.repostedAt ?? b.createdAt;
    const timeDiff = bEventAt.localeCompare(aEventAt);
    if (timeDiff !== 0) return timeDiff;
    return b.id.localeCompare(a.id);
  });
  const orderChanged = sorted.some((item, idx) => item !== posts[idx]);
  return orderChanged ? sorted : posts;
}
