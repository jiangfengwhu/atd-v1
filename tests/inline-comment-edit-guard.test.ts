import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  canSubmitInlineCommentDraft,
  type EditingCommentTarget,
  getCommentEditDiscardDescription,
  isInlineCommentDraftDirty,
  isInlineReplyDraftDirty,
  isSameCommentEditTarget,
  isSameInlineReplyTarget,
  MISSING_ALT_ERROR,
  resolveCommentEditGuardAction,
  resolveImageErrorAfterRemove,
  resolveInlineReplyGuardAction,
  resolvePostDetailNavigationGuard,
  shouldRenderOuterImageError,
  shouldTriggerEscapeCancel,
  shouldWarnBeforeUnload,
} from '@/lib/inlineCommentEditGuard';

describe('inline comment draft dirty & submit validation', () => {
  it('treats unchanged content and leading/trailing whitespace-only changes as clean', () => {
    assert.equal(isInlineCommentDraftDirty('原始评论', '原始评论'), false);
    assert.equal(
      isInlineCommentDraftDirty('  原始评论  \n', '原始评论'),
      false,
    );
    assert.equal(isInlineCommentDraftDirty('原始评论', '  原始评论  '), false);
    assert.equal(
      canSubmitInlineCommentDraft({
        draft: '  原始评论  ',
        initialContent: '原始评论',
        submitting: false,
      }),
      false,
    );
  });

  it('allows submit only when content changed, length is within 1..1000, and not submitting', () => {
    assert.equal(isInlineCommentDraftDirty('修改后的评论', '原始评论'), true);
    assert.equal(
      canSubmitInlineCommentDraft({
        draft: '修改后的评论',
        initialContent: '原始评论',
        submitting: false,
      }),
      true,
    );
    assert.equal(
      canSubmitInlineCommentDraft({
        draft: '   ',
        initialContent: '原始评论',
        submitting: false,
      }),
      false,
    );
    assert.equal(
      canSubmitInlineCommentDraft({
        draft: '字'.repeat(1001),
        initialContent: '原始评论',
        submitting: false,
      }),
      false,
    );
    assert.equal(
      canSubmitInlineCommentDraft({
        draft: '修改后的评论',
        initialContent: '原始评论',
        submitting: true,
      }),
      false,
    );
  });

  it('allows saving empty content when allowEmpty is true (comment/reply with images)', () => {
    assert.equal(
      canSubmitInlineCommentDraft({
        draft: '   ',
        initialContent: '原始带图评论',
        submitting: false,
        allowEmpty: true,
      }),
      true,
    );
    assert.equal(
      canSubmitInlineCommentDraft({
        draft: '',
        initialContent: '',
        submitting: false,
        allowEmpty: true,
      }),
      false,
    );
    assert.equal(
      canSubmitInlineCommentDraft({
        draft: '字'.repeat(1001),
        initialContent: '原始带图评论',
        submitting: false,
        allowEmpty: true,
      }),
      false,
    );
  });
});

describe('shouldTriggerEscapeCancel (MentionTextarea Escape priority)', () => {
  it('triggers onEscape only when Escape is pressed with no popover open and not composing', () => {
    assert.equal(
      shouldTriggerEscapeCancel({
        key: 'Escape',
        isAnyPopoverOpen: false,
        isComposing: false,
        keyCode: 27,
        disabled: false,
        hasOnEscape: true,
      }),
      true,
    );
  });

  it('does not trigger onEscape when @/# autocomplete popover is open', () => {
    assert.equal(
      shouldTriggerEscapeCancel({
        key: 'Escape',
        isAnyPopoverOpen: true,
        isComposing: false,
        keyCode: 27,
        disabled: false,
        hasOnEscape: true,
      }),
      false,
    );
  });

  it('does not trigger onEscape during IME composition or when disabled/unbound', () => {
    assert.equal(
      shouldTriggerEscapeCancel({
        key: 'Escape',
        isAnyPopoverOpen: false,
        isComposing: true,
        keyCode: 27,
        disabled: false,
        hasOnEscape: true,
      }),
      false,
    );
    assert.equal(
      shouldTriggerEscapeCancel({
        key: 'Escape',
        isAnyPopoverOpen: false,
        isComposing: false,
        keyCode: 229,
        disabled: false,
        hasOnEscape: true,
      }),
      false,
    );
    assert.equal(
      shouldTriggerEscapeCancel({
        key: 'Escape',
        isAnyPopoverOpen: false,
        isComposing: false,
        keyCode: 27,
        disabled: true,
        hasOnEscape: true,
      }),
      false,
    );
    assert.equal(
      shouldTriggerEscapeCancel({
        key: 'Escape',
        isAnyPopoverOpen: false,
        isComposing: false,
        keyCode: 27,
        disabled: false,
        hasOnEscape: false,
      }),
      false,
    );
    assert.equal(
      shouldTriggerEscapeCancel({
        key: 'Enter',
        isAnyPopoverOpen: false,
        isComposing: false,
        keyCode: 13,
        disabled: false,
        hasOnEscape: true,
      }),
      false,
    );
  });
});

describe('resolveCommentEditGuardAction (target switch, cancel, sort switch)', () => {
  const commentA: EditingCommentTarget = { kind: 'comment', commentId: 'c1' };
  const commentB: EditingCommentTarget = { kind: 'comment', commentId: 'c2' };
  const replyA: EditingCommentTarget = {
    kind: 'reply',
    commentId: 'c1',
    replyId: 'r1',
  };
  const replyB: EditingCommentTarget = {
    kind: 'reply',
    commentId: 'c1',
    replyId: 'r2',
  };

  it('treats clicking edit on the same active target as noop even when dirty or saving', () => {
    assert.equal(isSameCommentEditTarget(commentA, { ...commentA }), true);
    assert.equal(isSameCommentEditTarget(replyA, { ...replyA }), true);
    assert.equal(isSameCommentEditTarget(commentA, replyA), false);
    assert.equal(isSameCommentEditTarget(replyA, replyB), false);

    assert.equal(
      resolveCommentEditGuardAction({
        activeTarget: commentA,
        nextTarget: { kind: 'comment', commentId: 'c1' },
        isDirty: true,
        isSaving: false,
      }),
      'noop',
    );
    assert.equal(
      resolveCommentEditGuardAction({
        activeTarget: replyA,
        nextTarget: { kind: 'reply', commentId: 'c1', replyId: 'r1' },
        isDirty: true,
        isSaving: true,
      }),
      'noop',
    );
  });

  it('blocks switching target, cancelling, or sorting while saving', () => {
    assert.equal(
      resolveCommentEditGuardAction({
        activeTarget: commentA,
        nextTarget: commentB,
        isDirty: true,
        isSaving: true,
      }),
      'block',
    );
    assert.equal(
      resolveCommentEditGuardAction({
        activeTarget: commentA,
        nextTarget: null,
        isDirty: false,
        isSaving: true,
      }),
      'block',
    );
  });

  it('requires confirmation when dirty and switching target, cancelling, or changing sort', () => {
    assert.equal(
      resolveCommentEditGuardAction({
        activeTarget: commentA,
        nextTarget: commentB,
        isDirty: true,
        isSaving: false,
      }),
      'confirm',
    );
    assert.equal(
      resolveCommentEditGuardAction({
        activeTarget: commentA,
        nextTarget: replyA,
        isDirty: true,
        isSaving: false,
      }),
      'confirm',
    );
    assert.equal(
      resolveCommentEditGuardAction({
        activeTarget: replyA,
        nextTarget: null,
        isDirty: true,
        isSaving: false,
      }),
      'confirm',
    );
  });

  it('proceeds immediately when clean or no target is active', () => {
    assert.equal(
      resolveCommentEditGuardAction({
        activeTarget: null,
        nextTarget: commentA,
        isDirty: false,
        isSaving: false,
      }),
      'proceed',
    );
    assert.equal(
      resolveCommentEditGuardAction({
        activeTarget: commentA,
        nextTarget: commentB,
        isDirty: false,
        isSaving: false,
      }),
      'proceed',
    );
    assert.equal(
      resolveCommentEditGuardAction({
        activeTarget: commentA,
        nextTarget: null,
        isDirty: false,
        isSaving: false,
      }),
      'proceed',
    );
  });
});

describe('resolvePostDetailNavigationGuard and shouldWarnBeforeUnload', () => {
  it('protects navigation and beforeunload when comment edit is dirty or saving', () => {
    assert.equal(
      resolvePostDetailNavigationGuard({
        isEditingPost: false,
        postEditDirty: false,
        postEditBusy: false,
        hasEditingComment: true,
        commentEditDirty: false,
        savingCommentEdit: false,
      }),
      'proceed',
    );
    assert.equal(
      resolvePostDetailNavigationGuard({
        isEditingPost: false,
        postEditDirty: false,
        postEditBusy: false,
        hasEditingComment: true,
        commentEditDirty: true,
        savingCommentEdit: false,
      }),
      'confirm',
    );
    assert.equal(
      resolvePostDetailNavigationGuard({
        isEditingPost: false,
        postEditDirty: false,
        postEditBusy: false,
        hasEditingComment: true,
        commentEditDirty: true,
        savingCommentEdit: true,
      }),
      'block',
    );

    assert.equal(
      shouldWarnBeforeUnload({
        isEditingPost: false,
        postEditDirty: false,
        postEditBusy: false,
        hasEditingComment: true,
        commentEditDirty: false,
        savingCommentEdit: false,
      }),
      false,
    );
    assert.equal(
      shouldWarnBeforeUnload({
        isEditingPost: false,
        postEditDirty: false,
        postEditBusy: false,
        hasEditingComment: true,
        commentEditDirty: true,
        savingCommentEdit: false,
      }),
      true,
    );
    assert.equal(
      shouldWarnBeforeUnload({
        isEditingPost: false,
        postEditDirty: false,
        postEditBusy: false,
        hasEditingComment: true,
        commentEditDirty: false,
        savingCommentEdit: true,
      }),
      true,
    );
  });

  it('continues to protect post editing and combined post+comment editing states', () => {
    assert.equal(
      resolvePostDetailNavigationGuard({
        isEditingPost: true,
        postEditDirty: true,
        postEditBusy: false,
        hasEditingComment: false,
        commentEditDirty: false,
        savingCommentEdit: false,
      }),
      'confirm',
    );
    assert.equal(
      resolvePostDetailNavigationGuard({
        isEditingPost: true,
        postEditDirty: false,
        postEditBusy: true,
        hasEditingComment: true,
        commentEditDirty: true,
        savingCommentEdit: false,
      }),
      'block',
    );
    assert.equal(
      shouldWarnBeforeUnload({
        isEditingPost: true,
        postEditDirty: true,
        postEditBusy: false,
        hasEditingComment: false,
        commentEditDirty: false,
        savingCommentEdit: false,
      }),
      true,
    );
  });
});

describe('getCommentEditDiscardDescription (comment vs reply copy)', () => {
  const commentTarget: EditingCommentTarget = {
    kind: 'comment',
    commentId: 'c1',
  };
  const replyTarget: EditingCommentTarget = {
    kind: 'reply',
    commentId: 'c1',
    replyId: 'r1',
  };

  it('uses 评论 copy for comment targets and 回复 copy for reply targets', () => {
    assert.equal(
      getCommentEditDiscardDescription(commentTarget, 'cancel'),
      '你对这条评论的修改尚未保存，退出编辑将丢失当前未保存的内容。',
    );
    assert.equal(
      getCommentEditDiscardDescription(replyTarget, 'cancel'),
      '你对这条回复的修改尚未保存，退出编辑将丢失当前未保存的内容。',
    );
    assert.equal(
      getCommentEditDiscardDescription(commentTarget, 'switch-target'),
      '你对当前评论的修改尚未保存，切换编辑目标将丢失当前未保存的内容。',
    );
    assert.equal(
      getCommentEditDiscardDescription(replyTarget, 'switch-target'),
      '你对当前回复的修改尚未保存，切换编辑目标将丢失当前未保存的内容。',
    );
    assert.equal(
      getCommentEditDiscardDescription(replyTarget, 'switch-sort'),
      '你对当前回复的修改尚未保存，切换评论排序将丢失当前未保存的内容。',
    );
    assert.equal(
      getCommentEditDiscardDescription(replyTarget, 'navigate', false),
      '你对这条回复的修改尚未保存，离开页面将丢失当前未保存的内容。',
    );
    assert.equal(
      getCommentEditDiscardDescription(replyTarget, 'navigate', true),
      '你有尚未保存的动态与回复修改，离开页面将丢失当前未保存的内容。',
    );
  });
});

describe('inline reply draft dirty & guard action', () => {
  it('treats non-empty text or any queued/uploading/failed image as dirty', () => {
    assert.equal(isInlineReplyDraftDirty('', 0), false);
    assert.equal(isInlineReplyDraftDirty('   \n\t ', 0), false);
    assert.equal(isInlineReplyDraftDirty('回复内容', 0), true);
    assert.equal(isInlineReplyDraftDirty('', 1), true);
    assert.equal(isInlineReplyDraftDirty('   ', 2), true);
  });

  it('resolves noop, block, confirm, and proceed for reply target switching and cancelling', () => {
    const targetA = { commentId: 'c1' };
    const targetAReplyToUser = { commentId: 'c1', replyToUserId: 'u2' };
    const targetB = { commentId: 'c2' };

    assert.equal(isSameInlineReplyTarget(targetA, { commentId: 'c1' }), true);
    assert.equal(isSameInlineReplyTarget(targetA, targetAReplyToUser), false);
    assert.equal(
      resolveInlineReplyGuardAction({
        activeTarget: targetA,
        nextTarget: { commentId: 'c1' },
        isDirty: true,
        isSubmitting: false,
      }),
      'noop',
    );
    assert.equal(
      resolveInlineReplyGuardAction({
        activeTarget: targetA,
        nextTarget: targetB,
        isDirty: true,
        isSubmitting: true,
      }),
      'block',
    );
    assert.equal(
      resolveInlineReplyGuardAction({
        activeTarget: targetA,
        nextTarget: targetAReplyToUser,
        isDirty: true,
        isSubmitting: false,
      }),
      'confirm',
    );
    assert.equal(
      resolveInlineReplyGuardAction({
        activeTarget: targetA,
        nextTarget: null,
        isDirty: true,
        isSubmitting: false,
      }),
      'confirm',
    );
    assert.equal(
      resolveInlineReplyGuardAction({
        activeTarget: targetA,
        nextTarget: targetB,
        isDirty: false,
        isSubmitting: false,
      }),
      'proceed',
    );
  });
});

describe('ComposerImageAttachments Alt alert deduplication & remove re-evaluation', () => {
  it('skips outer MISSING_ALT_ERROR when inner Alt editor already displays it, and shows outer alert when closed', () => {
    const items = [
      { id: 'img-1', status: 'uploaded', alt: '' },
      { id: 'img-2', status: 'uploaded', alt: '' },
    ];
    // Alt editor open on missing-alt image -> inner alert visible, skip outer duplicate
    assert.equal(
      shouldRenderOuterImageError({
        items,
        editingAltId: 'img-1',
        requireAltText: true,
        highlightMissingAlt: true,
        imageError: MISSING_ALT_ERROR,
      }),
      false,
    );
    // Alt editor closed -> outer alert must be visible
    assert.equal(
      shouldRenderOuterImageError({
        items,
        editingAltId: null,
        requireAltText: true,
        highlightMissingAlt: true,
        imageError: MISSING_ALT_ERROR,
      }),
      true,
    );
    // Edited image now has alt filled, while second image still lacks alt -> outer alert visible
    assert.equal(
      shouldRenderOuterImageError({
        items: [
          { id: 'img-1', status: 'uploaded', alt: '第一张图描述' },
          { id: 'img-2', status: 'uploaded', alt: '' },
        ],
        editingAltId: 'img-1',
        requireAltText: true,
        highlightMissingAlt: true,
        imageError: MISSING_ALT_ERROR,
      }),
      true,
    );
    // Non-Alt upload error is not suppressed even when Alt editor is open
    assert.equal(
      shouldRenderOuterImageError({
        items,
        editingAltId: 'img-1',
        requireAltText: true,
        highlightMissingAlt: true,
        imageError: '仅支持 PNG、JPEG、WebP 或 GIF 格式图片',
      }),
      true,
    );
  });

  it('re-evaluates imageError on remove without clearing valid remaining errors', () => {
    // Remaining image still lacks Alt -> keep MISSING_ALT_ERROR
    assert.equal(
      resolveImageErrorAfterRemove({
        currentError: MISSING_ALT_ERROR,
        remainingItems: [{ status: 'uploaded', alt: '' }],
        requireAltText: true,
        highlightMissingAlt: true,
      }),
      MISSING_ALT_ERROR,
    );
    // All remaining images have Alt -> clear MISSING_ALT_ERROR
    assert.equal(
      resolveImageErrorAfterRemove({
        currentError: MISSING_ALT_ERROR,
        remainingItems: [{ status: 'uploaded', alt: '已有描述' }],
        requireAltText: true,
        highlightMissingAlt: true,
      }),
      null,
    );
    // No remaining images -> clear MISSING_ALT_ERROR
    assert.equal(
      resolveImageErrorAfterRemove({
        currentError: MISSING_ALT_ERROR,
        remainingItems: [],
        requireAltText: true,
        highlightMissingAlt: true,
      }),
      null,
    );
    // Non-Alt error is preserved when removing an image
    assert.equal(
      resolveImageErrorAfterRemove({
        currentError: '部分图片超过大小限制，已跳过',
        remainingItems: [{ status: 'uploaded', alt: '已有描述' }],
        requireAltText: true,
        highlightMissingAlt: false,
      }),
      '部分图片超过大小限制，已跳过',
    );
  });
});
