import { DM_MAX_IMAGES, type DmReplyToSummary } from '@shared/dm';
import { ImagePlus, Loader2, Reply, RotateCw, Send, X } from 'lucide-react';
import * as React from 'react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/input';
import { uploadImage } from '@/lib/apiClient';
import {
  clearPendingImagesByPeer,
  type DmPendingImageItem,
  type DmPendingImagesMap,
  enqueueAndUploadDmImages,
  getDmImageSubmitBlockReason,
  getPeerUploadedImageUrls,
  hasPeerFailedImages,
  isPeerUploadingImages,
  removeDmPendingImage,
  retryDmPendingImage,
  revokePendingImageItems,
} from '@/lib/dm-image-queue';
import { formatDmReplySnippet } from '@/lib/dm-state';
import { getPerfHook } from '@/lib/perfHook';
import { cn } from '@/lib/utils';

const MAX_MESSAGE_LENGTH = 2000;
const MESSAGE_LENGTH_WARNING_THRESHOLD = 1800;
const MAX_COMPOSER_HEIGHT = 136;
const SINGLE_LINE_FAST_PATH_CHARS = 24;

const SUPPORTS_FIELD_SIZING =
  typeof CSS !== 'undefined' &&
  typeof CSS.supports === 'function' &&
  CSS.supports('field-sizing', 'content');

export interface MessageComposerProps {
  activePeerId: string;
  currentUserId: string;
  isThreadReady: boolean;
  isComposerDisabled: boolean;
  sending: boolean;
  placeholder: string;
  replyTarget?: DmReplyToSummary | null;
  onCancelReply?: () => void;
  draftsByPeerRef: React.MutableRefObject<Record<string, string>>;
  pendingImagesByPeerRef: React.MutableRefObject<DmPendingImagesMap>;
  onSubmitMessage: (
    targetPeerId: string,
    text: string,
    images: string[],
  ) => Promise<boolean>;
  onError: (message: string | null) => void;
}

export const MessageComposer = React.memo(function MessageComposer({
  activePeerId,
  currentUserId,
  isThreadReady,
  isComposerDisabled,
  sending,
  placeholder,
  replyTarget = null,
  onCancelReply,
  draftsByPeerRef,
  pendingImagesByPeerRef,
  onSubmitMessage,
  onError,
}: MessageComposerProps) {
  getPerfHook()?.onMessageComposerRender?.();

  const [draft, setDraft] = React.useState<string>(
    () => draftsByPeerRef.current[activePeerId] ?? '',
  );
  const [pendingImages, setPendingImages] = React.useState<
    DmPendingImageItem[]
  >(() => pendingImagesByPeerRef.current[activePeerId] ?? []);

  const composerRef = React.useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);
  const isComposingRef = React.useRef(false);
  const isMountedRef = React.useRef(true);
  const userGenerationRef = React.useRef(0);
  const activePeerIdRef = React.useRef(activePeerId);
  activePeerIdRef.current = activePeerId;
  const prevUserIdRef = React.useRef(currentUserId);
  const resizeRafRef = React.useRef<number | null>(null);
  const wasSingleLineRef = React.useRef(true);

  React.useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      userGenerationRef.current += 1;
      clearPendingImagesByPeer(pendingImagesByPeerRef.current);
      if (resizeRafRef.current !== null) {
        window.cancelAnimationFrame(resizeRafRef.current);
        resizeRafRef.current = null;
      }
    };
  }, [pendingImagesByPeerRef]);

  // Sync local draft & pending images when switching active peer or user account
  React.useEffect(() => {
    if (prevUserIdRef.current !== currentUserId) {
      prevUserIdRef.current = currentUserId;
      userGenerationRef.current += 1;
      draftsByPeerRef.current = {};
      clearPendingImagesByPeer(pendingImagesByPeerRef.current);
    }
    setDraft(draftsByPeerRef.current[activePeerId] ?? '');
    setPendingImages(pendingImagesByPeerRef.current[activePeerId] ?? []);
    wasSingleLineRef.current = false;
  }, [activePeerId, currentUserId, draftsByPeerRef, pendingImagesByPeerRef]);

  React.useEffect(() => {
    if (replyTarget?.id && !isComposerDisabled) {
      composerRef.current?.focus();
    }
  }, [replyTarget?.id, isComposerDisabled]);

  // Fallback non-blocking auto-resize for browsers without CSS `field-sizing: content`
  React.useEffect(() => {
    if (SUPPORTS_FIELD_SIZING) return;
    const el = composerRef.current;
    if (!el) return;

    const isShortSingleLine =
      !draft.includes('\n') && draft.length <= SINGLE_LINE_FAST_PATH_CHARS;
    if (isShortSingleLine && wasSingleLineRef.current) {
      return;
    }

    if (resizeRafRef.current !== null) {
      window.cancelAnimationFrame(resizeRafRef.current);
    }

    resizeRafRef.current = window.requestAnimationFrame(() => {
      resizeRafRef.current = null;
      const target = composerRef.current;
      if (!target) return;
      target.style.height = 'auto';
      const scrollHeight = target.scrollHeight;
      const nextHeight = Math.min(scrollHeight, MAX_COMPOSER_HEIGHT);
      target.style.height = `${nextHeight}px`;
      target.style.overflowY =
        scrollHeight > MAX_COMPOSER_HEIGHT ? 'auto' : 'hidden';
      wasSingleLineRef.current = isShortSingleLine && nextHeight <= 44;
    });

    return () => {
      if (resizeRafRef.current !== null) {
        window.cancelAnimationFrame(resizeRafRef.current);
        resizeRafRef.current = null;
      }
    };
  }, [draft]);

  const updatePeerImages = React.useCallback(
    (
      peerId: string,
      updater: (prev: DmPendingImageItem[]) => DmPendingImageItem[],
    ) => {
      const current = pendingImagesByPeerRef.current[peerId] ?? [];
      const nextList = updater(current);
      if (nextList.length === 0) {
        delete pendingImagesByPeerRef.current[peerId];
      } else {
        pendingImagesByPeerRef.current[peerId] = nextList;
      }
      if (activePeerIdRef.current === peerId) {
        setPendingImages(nextList);
      }
    },
    [pendingImagesByPeerRef],
  );

  const isCurrentPeerUploading = isPeerUploadingImages(pendingImages);
  const hasFailedImages = hasPeerFailedImages(pendingImages);
  const uploadedImageUrls = React.useMemo(
    () => getPeerUploadedImageUrls(pendingImages),
    [pendingImages],
  );

  const handleDraftChange = React.useCallback(
    (e: React.ChangeEvent<HTMLTextAreaElement>) => {
      const value = e.target.value;
      if (!value) {
        delete draftsByPeerRef.current[activePeerId];
      } else {
        draftsByPeerRef.current[activePeerId] = value;
      }
      setDraft(value);
    },
    [activePeerId, draftsByPeerRef],
  );

  const handleUploadImageFiles = React.useCallback(
    async (files: File[]) => {
      if (
        !activePeerId ||
        !isThreadReady ||
        isComposerDisabled ||
        files.length === 0
      ) {
        return;
      }
      const targetPeerId = activePeerId;
      const uploadGeneration = userGenerationRef.current;
      await enqueueAndUploadDmImages(targetPeerId, files, {
        getPeerItems: (peerId) => pendingImagesByPeerRef.current[peerId] ?? [],
        updatePeerItems: updatePeerImages,
        getActivePeerId: () => activePeerIdRef.current,
        isActiveSession: () =>
          isMountedRef.current &&
          userGenerationRef.current === uploadGeneration,
        uploadImage: (file) => uploadImage(file),
        onError,
      });
    },
    [
      activePeerId,
      isComposerDisabled,
      isThreadReady,
      onError,
      pendingImagesByPeerRef,
      updatePeerImages,
    ],
  );

  const handleRetryPendingImage = React.useCallback(
    async (itemId: string) => {
      if (!activePeerId || !isThreadReady || isComposerDisabled) return;
      const targetPeerId = activePeerId;
      const uploadGeneration = userGenerationRef.current;
      await retryDmPendingImage(targetPeerId, itemId, {
        getPeerItems: (peerId) => pendingImagesByPeerRef.current[peerId] ?? [],
        updatePeerItems: updatePeerImages,
        getActivePeerId: () => activePeerIdRef.current,
        isActiveSession: () =>
          isMountedRef.current &&
          userGenerationRef.current === uploadGeneration,
        uploadImage: (file) => uploadImage(file),
        onError,
      });
    },
    [
      activePeerId,
      isComposerDisabled,
      isThreadReady,
      onError,
      pendingImagesByPeerRef,
      updatePeerImages,
    ],
  );

  const handleRemovePendingImage = React.useCallback(
    (itemId: string) => {
      removeDmPendingImage(activePeerId, itemId, updatePeerImages);
    },
    [activePeerId, updatePeerImages],
  );

  const handleFileInputChange = React.useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const list = e.target.files ? Array.from(e.target.files) : [];
      e.target.value = '';
      if (list.length > 0) {
        void handleUploadImageFiles(list);
      }
    },
    [handleUploadImageFiles],
  );

  const handleComposerPaste = React.useCallback(
    (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      const imageFiles: File[] = [];
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        if (item.kind === 'file' && item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (file) imageFiles.push(file);
        }
      }
      if (imageFiles.length > 0) {
        e.preventDefault();
        void handleUploadImageFiles(imageFiles);
      }
    },
    [handleUploadImageFiles],
  );

  const submitDraft = React.useCallback(async () => {
    if (isComposerDisabled) return;
    const targetPeerId = activePeerId;
    const currentItems =
      pendingImagesByPeerRef.current[targetPeerId] ?? pendingImages;
    const blockReason = getDmImageSubmitBlockReason(currentItems);
    if (blockReason) {
      if (hasPeerFailedImages(currentItems)) {
        onError(blockReason);
      }
      return;
    }

    const text = draft.trim();
    const imagesToSend = getPeerUploadedImageUrls(currentItems);
    if (!text && imagesToSend.length === 0) return;

    const succeeded = await onSubmitMessage(targetPeerId, text, imagesToSend);
    if (!succeeded) return;

    revokePendingImageItems(pendingImagesByPeerRef.current[targetPeerId]);
    delete draftsByPeerRef.current[targetPeerId];
    delete pendingImagesByPeerRef.current[targetPeerId];
    if (isMountedRef.current && activePeerIdRef.current === targetPeerId) {
      setDraft('');
      setPendingImages([]);
    }
  }, [
    activePeerId,
    draft,
    draftsByPeerRef,
    isComposerDisabled,
    onError,
    onSubmitMessage,
    pendingImages,
    pendingImagesByPeerRef,
  ]);

  const handleSend = React.useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      void submitDraft();
    },
    [submitDraft],
  );

  const handleComposerKeyDown = React.useCallback(
    (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
      if (e.key === 'Escape' && replyTarget && onCancelReply) {
        e.preventDefault();
        onCancelReply();
        return;
      }
      if (e.key !== 'Enter' || e.shiftKey) return;
      if (
        e.nativeEvent.isComposing ||
        isComposingRef.current ||
        e.keyCode === 229
      ) {
        return;
      }
      e.preventDefault();
      if (isComposerDisabled || isCurrentPeerUploading) {
        return;
      }
      if (hasFailedImages) {
        onError(getDmImageSubmitBlockReason(pendingImages));
        return;
      }
      if (draft.trim() || uploadedImageUrls.length > 0) {
        void submitDraft();
      }
    },
    [
      draft,
      hasFailedImages,
      isComposerDisabled,
      isCurrentPeerUploading,
      onCancelReply,
      onError,
      pendingImages,
      replyTarget,
      submitDraft,
      uploadedImageUrls.length,
    ],
  );

  const draftLength = draft.length;
  const remainingChars = MAX_MESSAGE_LENGTH - draftLength;
  const showCharCounter = draftLength >= MESSAGE_LENGTH_WARNING_THRESHOLD;

  return (
    <>
      {replyTarget && (
        <div
          data-testid="dm-reply-preview-bar"
          className="flex shrink-0 items-center justify-between gap-2.5 border-t border-line-subtle bg-accent-soft/40 px-3.5 py-2"
        >
          <div className="flex min-w-0 flex-1 items-start gap-2 border-l-2 border-accent pl-2.5">
            <Reply
              className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent-text"
              aria-hidden="true"
            />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[11px] font-semibold text-ink-primary">
                回复 {replyTarget.senderNickname || '用户'}
              </p>
              <p className="truncate text-xs text-ink-secondary">
                {formatDmReplySnippet(replyTarget)}
              </p>
            </div>
          </div>
          {onCancelReply && (
            <button
              type="button"
              data-testid="dm-reply-preview-cancel"
              aria-label="取消引用回复"
              title="取消引用回复"
              onClick={onCancelReply}
              className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-ink-muted transition hover:bg-surface-muted hover:text-ink-primary"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      )}

      {pendingImages.length > 0 && (
        <div
          data-testid="dm-pending-images-preview"
          className="shrink-0 border-t border-line-subtle bg-surface-subtle/60 px-3.5 py-2.5"
        >
          <div className="mb-1.5 flex items-center justify-between gap-2 text-[11px] text-ink-muted">
            <span>
              已选 {pendingImages.length}/{DM_MAX_IMAGES} 张图片
            </span>
            {isCurrentPeerUploading ? (
              <span data-testid="dm-pending-images-uploading-hint">
                正在上传...
              </span>
            ) : hasFailedImages ? (
              <span
                data-testid="dm-pending-images-failed-hint"
                className="font-medium text-danger-fg"
              >
                部分图片上传失败，请重试或移除
              </span>
            ) : null}
          </div>
          <div className="flex flex-wrap gap-2">
            {pendingImages.map((item, idx) => (
              <div
                key={item.id}
                data-testid={`dm-pending-image-item-${idx}`}
                data-status={item.status}
                className={cn(
                  'relative h-16 w-16 overflow-hidden rounded-xl border bg-surface-muted',
                  item.status === 'failed'
                    ? 'border-danger-border'
                    : 'border-line-subtle',
                )}
              >
                <img
                  src={item.previewUrl || item.remoteUrl || ''}
                  alt={`待发送图片 ${idx + 1}`}
                  className={cn(
                    'h-full w-full object-cover',
                    item.status === 'uploading' && 'opacity-70',
                    item.status === 'failed' && 'opacity-50',
                  )}
                />
                {item.status === 'uploading' && (
                  <div
                    data-testid={`dm-pending-image-uploading-${idx}`}
                    className="absolute inset-0 flex items-center justify-center bg-black/45 text-white"
                  >
                    <Loader2 className="h-4 w-4 animate-spin" />
                  </div>
                )}
                {item.status === 'failed' && (
                  <div
                    data-testid={`dm-pending-image-failed-${idx}`}
                    className="absolute inset-0 flex flex-col items-center justify-center bg-black/60 p-1 text-white"
                  >
                    <button
                      type="button"
                      aria-label={`重试第 ${idx + 1} 张图片`}
                      title={item.errorMessage ?? '上传失败，点击重试'}
                      data-testid={`dm-retry-pending-image-${idx}`}
                      onClick={() => void handleRetryPendingImage(item.id)}
                      className="inline-flex items-center gap-0.5 rounded-md bg-danger px-1.5 py-0.5 text-[10px] font-medium text-danger-foreground transition hover:opacity-90"
                    >
                      <RotateCw className="h-2.5 w-2.5" />
                      重试
                    </button>
                  </div>
                )}
                <button
                  type="button"
                  aria-label={`移除第 ${idx + 1} 张图片`}
                  data-testid={`dm-remove-pending-image-${idx}`}
                  onClick={() => handleRemovePendingImage(item.id)}
                  className="absolute right-1 top-1 z-10 inline-flex h-5 w-5 items-center justify-center rounded-full bg-black/70 text-white transition hover:bg-black"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        multiple
        data-testid="dm-image-file-input"
        onChange={handleFileInputChange}
        className="hidden"
      />

      <form
        onSubmit={handleSend}
        className="shrink-0 border-t border-line-subtle bg-surface px-3.5 pt-3 pb-[calc(0.75rem+var(--safe-area-bottom))] md:py-3.5"
      >
        <div className="flex items-end gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            aria-label="添加图片"
            title={`添加图片（最多 ${DM_MAX_IMAGES} 张，单张 ≤ 2MB）`}
            data-testid="dm-image-upload-button"
            disabled={
              isComposerDisabled ||
              isCurrentPeerUploading ||
              pendingImages.length >= DM_MAX_IMAGES
            }
            onClick={() => fileInputRef.current?.click()}
            className="h-10 w-10 shrink-0 rounded-xl p-0"
          >
            {isCurrentPeerUploading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <ImagePlus className="h-4 w-4" />
            )}
          </Button>
          <Textarea
            ref={composerRef}
            rows={1}
            data-testid="messages-composer-input"
            value={draft}
            onChange={handleDraftChange}
            onPaste={handleComposerPaste}
            onKeyDown={handleComposerKeyDown}
            onCompositionStart={() => {
              isComposingRef.current = true;
            }}
            onCompositionEnd={() => {
              isComposingRef.current = false;
            }}
            placeholder={placeholder}
            maxLength={MAX_MESSAGE_LENGTH}
            disabled={isComposerDisabled}
            className="composer-field-sizing min-h-[40px] max-h-[136px] min-w-0 flex-1 resize-none overflow-y-auto py-2 leading-5"
          />
          <Button
            type="submit"
            variant="gradient"
            disabled={
              isComposerDisabled ||
              isCurrentPeerUploading ||
              hasFailedImages ||
              (!draft.trim() && uploadedImageUrls.length === 0)
            }
            className="h-10 shrink-0 rounded-xl px-4"
          >
            {sending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Send className="h-4 w-4" />
            )}
            发送
          </Button>
        </div>
        {showCharCounter && (
          <div
            data-testid="messages-char-counter"
            aria-live="polite"
            className={cn(
              'mt-1.5 flex items-center justify-end text-[11px] tabular-nums',
              remainingChars <= 50
                ? 'font-semibold text-danger-fg'
                : 'font-medium text-warning-fg',
            )}
          >
            {remainingChars === 0
              ? `已达字数上限 · ${draftLength} / ${MAX_MESSAGE_LENGTH}`
              : `还可输入 ${remainingChars} 字 · ${draftLength} / ${MAX_MESSAGE_LENGTH}`}
          </div>
        )}
      </form>
    </>
  );
});
