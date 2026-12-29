import type { PostImageItem } from '@/lib/api';

export interface CommentComposerDirtyState {
  hasText: boolean;
  hasImages: boolean;
  hasUploadingImages: boolean;
  hasFailedImages: boolean;
  isDirty: boolean;
}

export const INITIAL_COMMENT_COMPOSER_DIRTY_STATE: CommentComposerDirtyState = {
  hasText: false,
  hasImages: false,
  hasUploadingImages: false,
  hasFailedImages: false,
  isDirty: false,
};

export type QuickReplyCloseAction = 'close' | 'open-detail';

export type QuickReplyCloseDecision = 'block' | 'confirm' | 'allow';

export function computeCommentComposerDirtyState(params: {
  commentText: string;
  imageCount: number;
  hasUploadingImages: boolean;
  hasFailedImages: boolean;
}): CommentComposerDirtyState {
  const hasText = params.commentText.trim().length > 0;
  const hasImages = params.imageCount > 0;
  const hasUploadingImages = hasImages && params.hasUploadingImages;
  const hasFailedImages = hasImages && params.hasFailedImages;
  return {
    hasText,
    hasImages,
    hasUploadingImages,
    hasFailedImages,
    isDirty: hasText || hasImages,
  };
}

export function resolveQuickReplyCloseDecision(params: {
  submitting: boolean;
  discardConfirmOpen: boolean;
  isDirty: boolean;
}): QuickReplyCloseDecision {
  if (params.submitting || params.discardConfirmOpen) {
    return 'block';
  }
  if (params.isDirty) {
    return 'confirm';
  }
  return 'allow';
}

export function buildQuickReplyDiscardCopy(
  dirtyState: CommentComposerDirtyState,
  action: QuickReplyCloseAction,
): {
  title: string;
  description: string;
  confirmLabel: string;
} {
  const isOpenDetail = action === 'open-detail';
  const title = isOpenDetail
    ? '放弃未保存回复并查看详情？'
    : '放弃未保存的快速回复？';
  const confirmLabel = isOpenDetail ? '放弃并查看详情' : '放弃并关闭';

  if (dirtyState.hasUploadingImages) {
    return {
      title,
      description: isOpenDetail
        ? '当前仍有图片正在上传，前往详情页将中止上传并放弃未发送的回复内容与配图。'
        : '当前仍有图片正在上传，关闭弹窗将中止上传并放弃未发送的回复内容与配图。',
      confirmLabel,
    };
  }

  const targetActionText = isOpenDetail ? '前往详情页' : '关闭弹窗';
  if (dirtyState.hasText && dirtyState.hasImages) {
    return {
      title,
      description: `${targetActionText}将放弃当前未发送的评论正文与已添加的配图。`,
      confirmLabel,
    };
  }

  if (dirtyState.hasImages) {
    return {
      title,
      description: `${targetActionText}将放弃当前已添加的评论配图。`,
      confirmLabel,
    };
  }

  return {
    title,
    description: `${targetActionText}将放弃当前未发送的评论内容。`,
    confirmLabel,
  };
}

export function buildAddCommentOptions(
  images?: PostImageItem[],
): { images: PostImageItem[] } | undefined {
  if (!images || images.length === 0) {
    return undefined;
  }
  return { images };
}
