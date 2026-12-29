export type EditingCommentTarget =
  | { kind: 'comment'; commentId: string }
  | { kind: 'reply'; commentId: string; replyId: string };

export const INLINE_COMMENT_MAX_LENGTH = 1000;

export function isInlineCommentDraftDirty(
  draft: string,
  initialContent: string,
): boolean {
  return draft.trim() !== initialContent.trim();
}

export function canSubmitInlineCommentDraft({
  draft,
  initialContent,
  submitting,
  maxLength = INLINE_COMMENT_MAX_LENGTH,
  allowEmpty = false,
}: {
  draft: string;
  initialContent: string;
  submitting: boolean;
  maxLength?: number;
  allowEmpty?: boolean;
}): boolean {
  if (submitting) return false;
  const trimmed = draft.trim();
  if ((!allowEmpty && trimmed.length < 1) || trimmed.length > maxLength) {
    return false;
  }
  return trimmed !== initialContent.trim();
}

export function shouldTriggerEscapeCancel({
  key,
  isAnyPopoverOpen,
  isComposing,
  keyCode,
  disabled = false,
  hasOnEscape,
}: {
  key: string;
  isAnyPopoverOpen: boolean;
  isComposing: boolean;
  keyCode?: number;
  disabled?: boolean;
  hasOnEscape: boolean;
}): boolean {
  if (!hasOnEscape || disabled) return false;
  if (key !== 'Escape') return false;
  if (isAnyPopoverOpen) return false;
  if (isComposing || keyCode === 229) return false;
  return true;
}

export function isSameCommentEditTarget(
  a: EditingCommentTarget | null,
  b: EditingCommentTarget | null,
): boolean {
  if (!a || !b) return false;
  if (a.kind !== b.kind || a.commentId !== b.commentId) return false;
  if (a.kind === 'reply' && b.kind === 'reply') {
    return a.replyId === b.replyId;
  }
  return true;
}

export type CommentEditGuardAction = 'noop' | 'block' | 'confirm' | 'proceed';

export function resolveCommentEditGuardAction({
  activeTarget,
  nextTarget = null,
  isDirty,
  isSaving,
}: {
  activeTarget: EditingCommentTarget | null;
  nextTarget?: EditingCommentTarget | null;
  isDirty: boolean;
  isSaving: boolean;
}): CommentEditGuardAction {
  if (nextTarget && isSameCommentEditTarget(activeTarget, nextTarget)) {
    return 'noop';
  }
  if (!activeTarget) {
    return 'proceed';
  }
  if (isSaving) {
    return 'block';
  }
  if (isDirty) {
    return 'confirm';
  }
  return 'proceed';
}

export type PostDetailNavigationGuardAction = 'proceed' | 'block' | 'confirm';

export function resolvePostDetailNavigationGuard({
  isEditingPost,
  postEditDirty,
  postEditBusy,
  hasEditingComment,
  commentEditDirty,
  savingCommentEdit,
}: {
  isEditingPost: boolean;
  postEditDirty: boolean;
  postEditBusy: boolean;
  hasEditingComment: boolean;
  commentEditDirty: boolean;
  savingCommentEdit: boolean;
}): PostDetailNavigationGuardAction {
  if (!isEditingPost && !hasEditingComment) {
    return 'proceed';
  }
  if (
    (isEditingPost && postEditBusy) ||
    (hasEditingComment && savingCommentEdit)
  ) {
    return 'block';
  }
  if (
    (isEditingPost && postEditDirty) ||
    (hasEditingComment && commentEditDirty)
  ) {
    return 'confirm';
  }
  return 'proceed';
}

export function shouldWarnBeforeUnload({
  isEditingPost,
  postEditDirty,
  postEditBusy,
  hasEditingComment,
  commentEditDirty,
  savingCommentEdit,
}: {
  isEditingPost: boolean;
  postEditDirty: boolean;
  postEditBusy: boolean;
  hasEditingComment: boolean;
  commentEditDirty: boolean;
  savingCommentEdit: boolean;
}): boolean {
  const hasUnsavedPostEdit = isEditingPost && (postEditDirty || postEditBusy);
  const hasUnsavedCommentEdit =
    hasEditingComment && (commentEditDirty || savingCommentEdit);
  return hasUnsavedPostEdit || hasUnsavedCommentEdit;
}
