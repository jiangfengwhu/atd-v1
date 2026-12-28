import type { PostItem } from '@/lib/api';

export type PostDetailUpdateKind = 'view' | 'engagement' | 'content';

export interface PostDetailUpdateMeta {
  kind: PostDetailUpdateKind;
  pinChanged?: boolean;
  pinnedPostIds?: string[];
}

export function shouldRefreshDiscoverForPostUpdate(
  meta?: PostDetailUpdateMeta,
): boolean {
  return meta?.kind === 'content';
}

export function getAdminSessionCacheKey(
  userId: string | null | undefined,
  authRevision: number,
): string | null {
  if (!userId) return null;
  return `${userId}:${authRevision}`;
}

export interface MergeRelatedPostsInput {
  loadedPostId: string;
  loadedAuthorNickname: string;
  loadedPrimaryTag: string | null;
  tagPosts: PostItem[] | null;
  authorPosts: PostItem[] | null;
}

export interface MergeRelatedPostsResult {
  posts: PostItem[];
  label: string;
}

export function mergeRelatedPosts({
  loadedPostId,
  loadedAuthorNickname,
  loadedPrimaryTag,
  tagPosts,
  authorPosts,
}: MergeRelatedPostsInput): MergeRelatedPostsResult {
  let collected: PostItem[] = [];
  let heading = `${loadedAuthorNickname} 的更多动态`;

  if (loadedPrimaryTag) {
    heading = `#${loadedPrimaryTag} 相关动态`;
    if (tagPosts) {
      collected = tagPosts.filter((item) => item.id !== loadedPostId);
    }
  }

  if (collected.length < 3 && authorPosts) {
    const seen = new Set(collected.map((item) => item.id));
    seen.add(loadedPostId);
    for (const item of authorPosts) {
      if (!seen.has(item.id)) {
        seen.add(item.id);
        collected.push(item);
      }
    }
    if (!loadedPrimaryTag || collected.length > 0) {
      heading =
        loadedPrimaryTag &&
        collected.some((item) => item.tags.includes(loadedPrimaryTag))
          ? `#${loadedPrimaryTag} 与作者相关动态`
          : `${loadedAuthorNickname} 的更多动态`;
    }
  }

  return {
    posts: collected.slice(0, 4),
    label: heading,
  };
}

export interface LoadRelatedPostsParallelInput {
  loadedPostId: string;
  loadedAuthorId: string;
  loadedAuthorNickname: string;
  loadedPrimaryTag: string | null;
  fetchTagPosts: (tag: string) => Promise<PostItem[] | null>;
  fetchAuthorPosts: (authorId: string) => Promise<PostItem[] | null>;
}

export async function loadRelatedPostsParallel({
  loadedPostId,
  loadedAuthorId,
  loadedAuthorNickname,
  loadedPrimaryTag,
  fetchTagPosts,
  fetchAuthorPosts,
}: LoadRelatedPostsParallelInput): Promise<MergeRelatedPostsResult> {
  const [tagPosts, authorPosts] = await Promise.all([
    loadedPrimaryTag
      ? fetchTagPosts(loadedPrimaryTag).catch(() => null)
      : Promise.resolve<PostItem[] | null>(null),
    fetchAuthorPosts(loadedAuthorId).catch(() => null),
  ]);

  return mergeRelatedPosts({
    loadedPostId,
    loadedAuthorNickname,
    loadedPrimaryTag,
    tagPosts,
    authorPosts,
  });
}

export interface MergeAppendedThreadPostsInput {
  prevThreadPosts: PostItem[];
  currentPost: PostItem | null;
  threadRootId: string;
  threadCount: number;
  appendedPosts: PostItem[];
}

export function mergeAppendedThreadPosts({
  prevThreadPosts,
  currentPost,
  threadRootId,
  threadCount,
  appendedPosts,
}: MergeAppendedThreadPostsInput): PostItem[] {
  const base =
    prevThreadPosts.length > 0
      ? prevThreadPosts
      : currentPost
        ? [currentPost]
        : [];
  const existingIds = new Set(base.map((item) => item.id));
  const updatedBase = base.map((item, index) => ({
    ...item,
    threadRootId: item.threadRootId ?? threadRootId,
    threadPosition: item.threadPosition ?? index + 1,
    threadCount,
  }));
  const newItems = appendedPosts.filter((item) => !existingIds.has(item.id));
  return [...updatedBase, ...newItems].sort(
    (a, b) => (a.threadPosition ?? 0) - (b.threadPosition ?? 0),
  );
}

export function applyAppendedThreadToPost(
  prev: PostItem,
  threadRootId: string,
  threadCount: number,
): PostItem {
  return {
    ...prev,
    threadRootId: prev.threadRootId ?? threadRootId,
    threadPosition: prev.threadPosition ?? 1,
    threadCount,
  };
}
