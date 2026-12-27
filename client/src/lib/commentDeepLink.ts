import { type CommentSortMode, mergeCommentsBySort } from '@shared/comments';
import type { CommentItem, PostCommentContextResponse } from '@/lib/apiTypes';

export interface LocalTargetCommentMatch {
  location: 'comments_top_level' | 'comments_reply' | 'hidden_top_level';
  /** The DOM element comment ID (`#comment-${highlightCommentId}`) to scroll to and highlight. */
  highlightCommentId: string;
  /** Parent top-level comment ID when the target is a reply. */
  parentCommentId: string | null;
  /** True when the matched target is a hidden second-level reply inside `comments`. */
  isHiddenReply: boolean;
}

export function findTargetCommentInLists(
  comments: CommentItem[],
  hiddenComments: CommentItem[],
  targetCommentId: string,
): LocalTargetCommentMatch | null {
  for (const cm of comments) {
    if (cm.id === targetCommentId) {
      return {
        location: 'comments_top_level',
        highlightCommentId: cm.id,
        parentCommentId: null,
        isHiddenReply: false,
      };
    }
    const matchedReply = (cm.replies ?? []).find(
      (rp) => rp.id === targetCommentId,
    );
    if (matchedReply) {
      return {
        location: 'comments_reply',
        highlightCommentId: matchedReply.id,
        parentCommentId: cm.id,
        isHiddenReply: Boolean(matchedReply.hiddenByAuthor),
      };
    }
  }

  for (const hiddenCm of hiddenComments) {
    if (hiddenCm.id === targetCommentId) {
      return {
        location: 'hidden_top_level',
        highlightCommentId: hiddenCm.id,
        parentCommentId: null,
        isHiddenReply: false,
      };
    }
    const matchedReply = (hiddenCm.replies ?? []).find(
      (rp) => rp.id === targetCommentId,
    );
    if (matchedReply) {
      return {
        location: 'hidden_top_level',
        highlightCommentId: hiddenCm.id,
        parentCommentId: hiddenCm.id,
        isHiddenReply: false,
      };
    }
  }

  return null;
}

export interface AppliedCommentContextOutcome {
  action:
    | 'merged_visible'
    | 'merged_hidden_reply'
    | 'merged_hidden_top_level'
    | 'not_found';
  nextComments: CommentItem[];
  nextHiddenComments: CommentItem[];
  expandHiddenRepliesParentId: string | null;
  openHiddenDrawer: boolean;
  toastMessage: string | null;
}

export const HIDDEN_REPLY_AUTO_EXPAND_TOAST = '该回复已被作者隐藏，已自动展开';
export const HIDDEN_TOP_LEVEL_AUTO_EXPAND_TOAST =
  '该评论已被作者隐藏，已自动展开隐藏评论区';
export const TARGET_COMMENT_DELETED_TOAST = '目标评论可能已被删除';
export const TARGET_COMMENT_LOCATE_ERROR_MESSAGE = '定位目标评论失败，请重试';

export function applyCommentContextResult(params: {
  response: PostCommentContextResponse;
  comments: CommentItem[];
  hiddenComments: CommentItem[];
  commentSort: CommentSortMode;
}): AppliedCommentContextOutcome {
  const { response, comments, hiddenComments, commentSort } = params;

  if (response.status === 'not_found' || !response.comment) {
    return {
      action: 'not_found',
      nextComments: comments,
      nextHiddenComments: hiddenComments,
      expandHiddenRepliesParentId: null,
      openHiddenDrawer: false,
      toastMessage: TARGET_COMMENT_DELETED_TOAST,
    };
  }

  if (response.status === 'hidden_top_level') {
    return {
      action: 'merged_hidden_top_level',
      nextComments: comments,
      nextHiddenComments: mergeCommentsBySort(
        hiddenComments,
        [response.comment],
        'newest',
      ),
      expandHiddenRepliesParentId: null,
      openHiddenDrawer: true,
      toastMessage: HIDDEN_TOP_LEVEL_AUTO_EXPAND_TOAST,
    };
  }

  const nextComments = mergeCommentsBySort(
    comments,
    [response.comment],
    commentSort,
  );

  if (response.status === 'hidden_reply') {
    return {
      action: 'merged_hidden_reply',
      nextComments,
      nextHiddenComments: hiddenComments,
      expandHiddenRepliesParentId: response.comment.id,
      openHiddenDrawer: false,
      toastMessage: HIDDEN_REPLY_AUTO_EXPAND_TOAST,
    };
  }

  return {
    action: 'merged_visible',
    nextComments,
    nextHiddenComments: hiddenComments,
    expandHiddenRepliesParentId: null,
    openHiddenDrawer: false,
    toastMessage: null,
  };
}
