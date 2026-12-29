import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildAddCommentOptions,
  buildQuickReplyDiscardCopy,
  computeCommentComposerDirtyState,
  INITIAL_COMMENT_COMPOSER_DIRTY_STATE,
  resolveQuickReplyCloseDecision,
} from '@/lib/quickReplyGuard';

describe('computeCommentComposerDirtyState', () => {
  it('treats empty or whitespace-only text without images as clean', () => {
    assert.deepEqual(
      computeCommentComposerDirtyState({
        commentText: '',
        imageCount: 0,
        hasUploadingImages: false,
        hasFailedImages: false,
      }),
      INITIAL_COMMENT_COMPOSER_DIRTY_STATE,
    );
    assert.deepEqual(
      computeCommentComposerDirtyState({
        commentText: '   \n\t  ',
        imageCount: 0,
        hasUploadingImages: true,
        hasFailedImages: true,
      }),
      INITIAL_COMMENT_COMPOSER_DIRTY_STATE,
    );
  });

  it('marks text-only draft as dirty', () => {
    assert.deepEqual(
      computeCommentComposerDirtyState({
        commentText: '一条快速回复草稿',
        imageCount: 0,
        hasUploadingImages: false,
        hasFailedImages: false,
      }),
      {
        hasText: true,
        hasImages: false,
        hasUploadingImages: false,
        hasFailedImages: false,
        isDirty: true,
      },
    );
  });

  it('marks uploaded, uploading, and failed image queues as dirty', () => {
    assert.deepEqual(
      computeCommentComposerDirtyState({
        commentText: '',
        imageCount: 1,
        hasUploadingImages: false,
        hasFailedImages: false,
      }),
      {
        hasText: false,
        hasImages: true,
        hasUploadingImages: false,
        hasFailedImages: false,
        isDirty: true,
      },
    );

    assert.deepEqual(
      computeCommentComposerDirtyState({
        commentText: '',
        imageCount: 1,
        hasUploadingImages: true,
        hasFailedImages: false,
      }),
      {
        hasText: false,
        hasImages: true,
        hasUploadingImages: true,
        hasFailedImages: false,
        isDirty: true,
      },
    );

    assert.deepEqual(
      computeCommentComposerDirtyState({
        commentText: '正文',
        imageCount: 2,
        hasUploadingImages: false,
        hasFailedImages: true,
      }),
      {
        hasText: true,
        hasImages: true,
        hasUploadingImages: false,
        hasFailedImages: true,
        isDirty: true,
      },
    );
  });
});

describe('resolveQuickReplyCloseDecision', () => {
  it('blocks closing while submitting regardless of dirty state', () => {
    assert.equal(
      resolveQuickReplyCloseDecision({
        submitting: true,
        discardConfirmOpen: false,
        isDirty: false,
      }),
      'block',
    );
    assert.equal(
      resolveQuickReplyCloseDecision({
        submitting: true,
        discardConfirmOpen: false,
        isDirty: true,
      }),
      'block',
    );
  });

  it('blocks closing underlying dialog while discard confirmation is open', () => {
    assert.equal(
      resolveQuickReplyCloseDecision({
        submitting: false,
        discardConfirmOpen: true,
        isDirty: true,
      }),
      'block',
    );
    assert.equal(
      resolveQuickReplyCloseDecision({
        submitting: false,
        discardConfirmOpen: true,
        isDirty: false,
      }),
      'block',
    );
  });

  it('requires confirmation when draft is dirty and not submitting', () => {
    assert.equal(
      resolveQuickReplyCloseDecision({
        submitting: false,
        discardConfirmOpen: false,
        isDirty: true,
      }),
      'confirm',
    );
  });

  it('allows immediate close when clean and not submitting', () => {
    assert.equal(
      resolveQuickReplyCloseDecision({
        submitting: false,
        discardConfirmOpen: false,
        isDirty: false,
      }),
      'allow',
    );
  });
});

describe('buildQuickReplyDiscardCopy', () => {
  it('tailors title, description, and confirm label for close vs open-detail and uploading state', () => {
    const closeText = buildQuickReplyDiscardCopy(
      computeCommentComposerDirtyState({
        commentText: '未发送正文',
        imageCount: 0,
        hasUploadingImages: false,
        hasFailedImages: false,
      }),
      'close',
    );
    assert.equal(closeText.confirmLabel, '放弃并关闭');
    assert.match(closeText.description, /关闭弹窗.*评论内容/);

    const openDetailImages = buildQuickReplyDiscardCopy(
      computeCommentComposerDirtyState({
        commentText: '',
        imageCount: 1,
        hasUploadingImages: false,
        hasFailedImages: false,
      }),
      'open-detail',
    );
    assert.equal(openDetailImages.confirmLabel, '放弃并查看详情');
    assert.match(openDetailImages.description, /前往详情页.*评论配图/);

    const uploadingClose = buildQuickReplyDiscardCopy(
      computeCommentComposerDirtyState({
        commentText: '配图文字',
        imageCount: 1,
        hasUploadingImages: true,
        hasFailedImages: false,
      }),
      'close',
    );
    assert.match(uploadingClose.description, /正在上传/);
  });
});

describe('buildAddCommentOptions', () => {
  it('returns undefined when images are missing or empty', () => {
    assert.equal(buildAddCommentOptions(undefined), undefined);
    assert.equal(buildAddCommentOptions([]), undefined);
  });

  it('passes uploaded images array as third argument options object', () => {
    const images = [
      { url: '/api/uploads/img_1', alt: '第一张图' },
      { url: '/api/uploads/img_2', alt: '' },
    ];
    assert.deepEqual(buildAddCommentOptions(images), { images });
  });
});
