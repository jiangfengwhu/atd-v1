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

export type CommentEditDiscardReason =
  'cancel' | 'switch-target' | 'switch-sort' | 'navigate';

export function getCommentEditDiscardDescription(
  target: EditingCommentTarget | null,
  reason: CommentEditDiscardReason,
  hasDirtyPost = false,
): string {
  const targetLabel = target?.kind === 'reply' ? '回复' : '评论';
  switch (reason) {
    case 'switch-target':
      return `你对当前${targetLabel}的修改尚未保存，切换编辑目标将丢失当前未保存的内容。`;
    case 'switch-sort':
      return `你对当前${targetLabel}的修改尚未保存，切换评论排序将丢失当前未保存的内容。`;
    case 'navigate':
      return hasDirtyPost
        ? `你有尚未保存的动态与${targetLabel}修改，离开页面将丢失当前未保存的内容。`
        : `你对这条${targetLabel}的修改尚未保存，离开页面将丢失当前未保存的内容。`;
    case 'cancel':
      return `你对这条${targetLabel}的修改尚未保存，退出编辑将丢失当前未保存的内容。`;
  }
}

export interface InlineReplyTarget {
  commentId: string;
  replyToUserId?: string;
}

export function isInlineReplyDraftDirty(
  replyText: string,
  imageCount: number,
): boolean {
  return replyText.trim().length > 0 || imageCount > 0;
}

export function isSameInlineReplyTarget(
  a: InlineReplyTarget | null,
  b: InlineReplyTarget | null,
): boolean {
  if (!a || !b) return false;
  return (
    a.commentId === b.commentId &&
    (a.replyToUserId ?? null) === (b.replyToUserId ?? null)
  );
}

export function resolveInlineReplyGuardAction({
  activeTarget,
  nextTarget = null,
  isDirty,
  isSubmitting,
}: {
  activeTarget: InlineReplyTarget | null;
  nextTarget?: InlineReplyTarget | null;
  isDirty: boolean;
  isSubmitting: boolean;
}): CommentEditGuardAction {
  if (nextTarget && isSameInlineReplyTarget(activeTarget, nextTarget)) {
    return 'noop';
  }
  if (!activeTarget) {
    return 'proceed';
  }
  if (isSubmitting) {
    return 'block';
  }
  if (isDirty) {
    return 'confirm';
  }
  return 'proceed';
}

export const MISSING_ALT_ERROR =
  '已开启强制图片替代文本（Alt）偏好，请为所有图片填写替代文本后再发送';

export interface ComposerImageAltCandidate {
  id: string;
  status: string;
  alt: string;
}

export function shouldRenderOuterImageError({
  items,
  editingAltId,
  requireAltText,
  highlightMissingAlt,
  imageError,
}: {
  items: ReadonlyArray<ComposerImageAltCandidate>;
  editingAltId: string | null;
  requireAltText: boolean;
  highlightMissingAlt: boolean;
  imageError: string | null;
}): boolean {
  if (!imageError) return false;
  if (imageError !== MISSING_ALT_ERROR) return true;
  const editingAltItem = editingAltId
    ? (items.find((item) => item.id === editingAltId) ?? null)
    : null;
  const isInnerMissingAltAlertVisible = Boolean(
    editingAltItem &&
      requireAltText &&
      highlightMissingAlt &&
      !editingAltItem.alt.trim(),
  );
  return !isInnerMissingAltAlertVisible;
}

export function resolveImageErrorAfterRemove({
  currentError,
  remainingItems,
  requireAltText,
  highlightMissingAlt,
}: {
  currentError: string | null;
  remainingItems: ReadonlyArray<
    Pick<ComposerImageAltCandidate, 'status' | 'alt'>
  >;
  requireAltText: boolean;
  highlightMissingAlt: boolean;
}): string | null {
  if (!currentError) return null;
  if (currentError === MISSING_ALT_ERROR) {
    const stillMissingAlt =
      requireAltText &&
      highlightMissingAlt &&
      remainingItems.some(
        (item) => item.status === 'uploaded' && !item.alt.trim(),
      );
    return stillMissingAlt ? MISSING_ALT_ERROR : null;
  }
  return currentError;
}
