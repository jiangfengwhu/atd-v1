import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  canSubmitInlineCommentDraft,
  type EditingCommentTarget,
  isInlineCommentDraftDirty,
  isSameCommentEditTarget,
  resolveCommentEditGuardAction,
  resolvePostDetailNavigationGuard,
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
