export type CommentSortMode =
  'oldest' | 'newest' | 'following_first' | 'most_liked';

export type CommentContextStatus =
  'visible' | 'hidden_reply' | 'hidden_top_level' | 'not_found';

export const DEFAULT_COMMENT_SORT: CommentSortMode = 'oldest';

export const MAX_HIDDEN_REPLIES_PER_POST = 100;

export function isValidCommentSort(value: unknown): value is CommentSortMode {
  return (
    value === 'oldest' ||
    value === 'newest' ||
    value === 'following_first' ||
    value === 'most_liked'
  );
}

export function normalizeCommentSort(value: unknown): CommentSortMode {
  return isValidCommentSort(value) ? value : DEFAULT_COMMENT_SORT;
}

export interface SortableCommentLike {
  id: string;
  createdAt: string;
  replies?: unknown[];
}

export function mergeCommentsBySort<T extends SortableCommentLike>(
  existing: T[],
  incoming: T[],
  sort: CommentSortMode = DEFAULT_COMMENT_SORT,
  options?: { prependForCustomSort?: boolean },
): T[] {
  if (sort === 'following_first' || sort === 'most_liked') {
    const ordered = options?.prependForCustomSort
      ? [...incoming, ...existing]
      : [...existing, ...incoming];
    const seen = new Set<string>();
    const result: T[] = [];
    for (const item of ordered) {
      if (seen.has(item.id)) {
        const idx = result.findIndex((entry) => entry.id === item.id);
        if (idx >= 0) {
          result[idx] = { ...item, replies: item.replies ?? [] };
        }
        continue;
      }
      seen.add(item.id);
      result.push({ ...item, replies: item.replies ?? [] });
    }
    return result;
  }

  const byId = new Map<string, T>();
  for (const item of existing) {
    byId.set(item.id, item);
  }
  for (const item of incoming) {
    byId.set(item.id, { ...item, replies: item.replies ?? [] });
  }

  const values = Array.from(byId.values());
  if (sort === 'newest') {
    return values.sort(
      (a, b) =>
        b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id),
    );
  }
  return values.sort(
    (a, b) =>
      a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id),
  );
}
