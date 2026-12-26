import type { CommentSortMode } from '@shared/comments';

export type CommentSortAction =
  'noop' | 'require_auth' | 'cancel_pending' | 'fetch';

export interface CommentSortActionInput {
  hasPost: boolean;
  isAuthenticated: boolean;
  committedSort: CommentSortMode;
  pendingSort: CommentSortMode | null;
  nextSort: CommentSortMode;
}

export function resolveCommentSortAction({
  hasPost,
  isAuthenticated,
  committedSort,
  pendingSort,
  nextSort,
}: CommentSortActionInput): CommentSortAction {
  if (!hasPost) return 'noop';
  if (nextSort === 'following_first' && !isAuthenticated) {
    return 'require_auth';
  }
  if (nextSort === pendingSort) {
    return 'noop';
  }
  if (nextSort === committedSort) {
    return pendingSort !== null ? 'cancel_pending' : 'noop';
  }
  return 'fetch';
}

export function isCommentSortRequestActive(
  activePostId: string,
  requestPostId: string,
  currentSortSeq: number,
  requestSortSeq: number,
): boolean {
  return activePostId === requestPostId && currentSortSeq === requestSortSeq;
}
