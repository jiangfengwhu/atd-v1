import { DM_MAX_IMAGES } from '@shared/dm';
import { ImagePlus, Loader2, Send, X } from 'lucide-react';
import * as React from 'react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/input';
import { ApiError, api } from '@/lib/api';
import { getPerfHook } from '@/lib/perfHook';
import { cn } from '@/lib/utils';

const MAX_DM_IMAGE_BYTES = 2 * 1024 * 1024;
const ALLOWED_DM_IMAGE_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
]);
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
  draftsByPeerRef: React.MutableRefObject<Record<string, string>>;
  pendingImagesByPeerRef: React.MutableRefObject<Record<string, string[]>>;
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
  draftsByPeerRef,
  pendingImagesByPeerRef,
  onSubmitMessage,
  onError,
}: MessageComposerProps) {
  getPerfHook()?.onMessageComposerRender?.();

  const [draft, setDraft] = React.useState<string>(
    () => draftsByPeerRef.current[activePeerId] ?? '',
  );
  const [pendingImages, setPendingImages] = React.useState<string[]>(
    () => pendingImagesByPeerRef.current[activePeerId] ?? [],
  );
  const [uploadingImages, setUploadingImages] = React.useState(false);

  const composerRef = React.useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);
  const isComposingRef = React.useRef(false);
  const isMountedRef = React.useRef(true);
  const activePeerIdRef = React.useRef(activePeerId);
  activePeerIdRef.current = activePeerId;
  const prevUserIdRef = React.useRef(currentUserId);
  const resizeRafRef = React.useRef<number | null>(null);
  const wasSingleLineRef = React.useRef(true);

  React.useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (resizeRafRef.current !== null) {
        window.cancelAnimationFrame(resizeRafRef.current);
        resizeRafRef.current = null;
      }
    };
  }, []);

  // Sync local draft & pending images when switching active peer or user account
  React.useEffect(() => {
    if (prevUserIdRef.current !== currentUserId) {
      prevUserIdRef.current = currentUserId;
      draftsByPeerRef.current = {};
      pendingImagesByPeerRef.current = {};
    }
    setDraft(draftsByPeerRef.current[activePeerId] ?? '');
    setPendingImages(pendingImagesByPeerRef.current[activePeerId] ?? []);
    wasSingleLineRef.current = false;
  }, [activePeerId, currentUserId, draftsByPeerRef, pendingImagesByPeerRef]);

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
    (peerId: string, updater: (prev: string[]) => string[]) => {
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
        uploadingImages ||
        files.length === 0
      ) {
        return;
      }
      const targetPeerId = activePeerId;
      const existing = pendingImagesByPeerRef.current[targetPeerId] ?? [];
      if (existing.length + files.length > DM_MAX_IMAGES) {
        onError(`单条私信最多发送 ${DM_MAX_IMAGES} 张图片`);
        return;
      }
      for (const file of files) {
        if (!ALLOWED_DM_IMAGE_TYPES.has(file.type.toLowerCase())) {
          onError('仅支持 PNG、JPEG、WEBP 或 GIF 格式图片');
          return;
        }
        if (file.size > MAX_DM_IMAGE_BYTES) {
          onError('图片大小不能超过 2MB');
          return;
        }
      }

      setUploadingImages(true);
      onError(null);
      try {
        const uploadedUrls: string[] = [];
        for (const file of files) {
          const res = await api.uploadImage(file);
          if (!isMountedRef.current) return;
          uploadedUrls.push(res.url);
        }
        if (!isMountedRef.current) return;
        updatePeerImages(targetPeerId, (prev) =>
          [...prev, ...uploadedUrls].slice(0, DM_MAX_IMAGES),
        );
      } catch (err) {
        if (!isMountedRef.current) return;
        onError(err instanceof ApiError ? err.message : '图片上传失败，请重试');
      } finally {
        if (isMountedRef.current) {
          setUploadingImages(false);
        }
      }
    },
    [
      activePeerId,
      isComposerDisabled,
      isThreadReady,
      onError,
      pendingImagesByPeerRef,
      updatePeerImages,
      uploadingImages,
    ],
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
    if (isComposerDisabled || uploadingImages) return;
    const targetPeerId = activePeerId;
    const text = draft.trim();
    const imagesToSend = pendingImages;
    if (!text && imagesToSend.length === 0) return;

    const succeeded = await onSubmitMessage(targetPeerId, text, imagesToSend);
    if (!succeeded) return;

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
    onSubmitMessage,
    pendingImages,
    pendingImagesByPeerRef,
    uploadingImages,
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
      if (e.key !== 'Enter' || e.shiftKey) return;
      if (
        e.nativeEvent.isComposing ||
        isComposingRef.current ||
        e.keyCode === 229
      ) {
        return;
      }
      e.preventDefault();
      if (
        !isComposerDisabled &&
        !uploadingImages &&
        (draft.trim() || pendingImages.length > 0)
      ) {
        void submitDraft();
      }
    },
    [
      draft,
      isComposerDisabled,
      pendingImages.length,
      submitDraft,
      uploadingImages,
    ],
  );

  const draftLength = draft.length;
  const remainingChars = MAX_MESSAGE_LENGTH - draftLength;
  const showCharCounter = draftLength >= MESSAGE_LENGTH_WARNING_THRESHOLD;

  return (
    <>
      {pendingImages.length > 0 && (
        <div
          data-testid="dm-pending-images-preview"
          className="shrink-0 border-t border-line-subtle bg-surface-subtle/60 px-3.5 py-2.5"
        >
          <div className="mb-1.5 flex items-center justify-between text-[11px] text-ink-muted">
            <span>
              已选 {pendingImages.length}/{DM_MAX_IMAGES} 张图片
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            {pendingImages.map((url, idx) => (
              <div
                key={url}
                className="relative h-16 w-16 overflow-hidden rounded-xl border border-line-subtle bg-surface-muted"
              >
                <img
                  src={url}
                  alt={`待发送图片 ${idx + 1}`}
                  className="h-full w-full object-cover"
                />
                <button
                  type="button"
                  aria-label={`移除第 ${idx + 1} 张图片`}
                  data-testid={`dm-remove-pending-image-${idx}`}
                  onClick={() =>
                    updatePeerImages(activePeerId, (prev) =>
                      prev.filter((_, i) => i !== idx),
                    )
                  }
                  className="absolute right-1 top-1 inline-flex h-5 w-5 items-center justify-center rounded-full bg-black/70 text-white transition hover:bg-black"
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
              uploadingImages ||
              pendingImages.length >= DM_MAX_IMAGES
            }
            onClick={() => fileInputRef.current?.click()}
            className="h-10 w-10 shrink-0 rounded-xl p-0"
          >
            {uploadingImages ? (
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
              uploadingImages ||
              (!draft.trim() && pendingImages.length === 0)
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
