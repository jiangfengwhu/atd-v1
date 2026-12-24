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
    | 'isSensitive'
    | 'poll'
    | 'isPinned'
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
    | 'quotePolicy'
    | 'canQuote'
    | 'quoteDisabledReason'
    | 'feedbackTicket'
  >
>;

export interface PostSyncPinContext {
  authorId: string;
  pinnedPostId: string | null;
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
  const next = posts.map((post) => {
    if (post.id === postId) {
      const hasDiff = patchKeys.some(
        (key) => !Object.is(post[key], patch[key]),
      );
      if (!hasDiff) return post;
      changed = true;
      return { ...post, ...patch };
    }
    if (pinContext && post.author.id === pinContext.authorId) {
      const shouldBePinned = pinContext.pinnedPostId === post.id;
      if (Boolean(post.isPinned) !== shouldBePinned) {
        changed = true;
        return { ...post, isPinned: shouldBePinned };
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
    const aEventAt = a.repostedBy?.repostedAt ?? a.createdAt;
    const bEventAt = b.repostedBy?.repostedAt ?? b.createdAt;
    const timeDiff = bEventAt.localeCompare(aEventAt);
    if (timeDiff !== 0) return timeDiff;
    return b.id.localeCompare(a.id);
  });
  const orderChanged = sorted.some((item, idx) => item !== posts[idx]);
  return orderChanged ? sorted : posts;
}
