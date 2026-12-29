import { DM_MAX_IMAGES } from '@shared/dm';
import { ApiError } from '@/lib/apiClient';

export const MAX_DM_IMAGE_BYTES = 2 * 1024 * 1024;
export const DM_IMAGE_UPLOAD_CONCURRENCY = 2;
export const ALLOWED_DM_IMAGE_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
]);

export type DmPendingImageStatus = 'uploading' | 'uploaded' | 'failed';

export interface DmPendingImageItem {
  id: string;
  status: DmPendingImageStatus;
  previewUrl: string;
  remoteUrl: string | null;
  file: File | null;
  errorMessage: string | null;
}

export type DmPendingImagesMap = Record<string, DmPendingImageItem[]>;

let nextDmImageId = 1;

export function createDmPendingImageId(): string {
  const id = nextDmImageId++;
  return `dm-img-${id}-${Date.now()}`;
}

export function createPendingImagePreviewUrl(file: File): string {
  if (typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
    try {
      return URL.createObjectURL(file);
    } catch {
      return '';
    }
  }
  return '';
}

export function revokePendingImageUrl(url: string | null | undefined): void {
  if (!url?.startsWith('blob:')) return;
  if (typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
    try {
      URL.revokeObjectURL(url);
    } catch {
      // ignore revoke errors
    }
  }
}

export function revokePendingImageItems(
  items: readonly DmPendingImageItem[] | undefined,
): void {
  if (!items || items.length === 0) return;
  for (const item of items) {
    revokePendingImageUrl(item.previewUrl);
  }
}

export function clearPendingImagesByPeer(map: DmPendingImagesMap): void {
  for (const peerId of Object.keys(map)) {
    revokePendingImageItems(map[peerId]);
    delete map[peerId];
  }
}

export function validateDmImageFiles(
  existingCount: number,
  files: readonly File[],
): string | null {
  if (existingCount + files.length > DM_MAX_IMAGES) {
    return `单条私信最多发送 ${DM_MAX_IMAGES} 张图片`;
  }
  for (const file of files) {
    if (!ALLOWED_DM_IMAGE_TYPES.has(file.type.toLowerCase())) {
      return '仅支持 PNG、JPEG、WEBP 或 GIF 格式图片';
    }
    if (file.size > MAX_DM_IMAGE_BYTES) {
      return '图片大小不能超过 2MB';
    }
  }
  return null;
}

export function isPeerUploadingImages(
  items: readonly DmPendingImageItem[],
): boolean {
  return items.some((item) => item.status === 'uploading');
}

export function hasPeerFailedImages(
  items: readonly DmPendingImageItem[],
): boolean {
  return items.some((item) => item.status === 'failed');
}

export function getPeerUploadedImageUrls(
  items: readonly DmPendingImageItem[],
): string[] {
  const urls: string[] = [];
  for (const item of items) {
    if (item.status === 'uploaded' && item.remoteUrl) {
      urls.push(item.remoteUrl);
    }
  }
  return urls;
}

export function getDmImageSubmitBlockReason(
  items: readonly DmPendingImageItem[],
): string | null {
  if (isPeerUploadingImages(items)) {
    return '图片正在上传中，请稍候再发送';
  }
  if (hasPeerFailedImages(items)) {
    return '存在上传失败的图片，请先重试或移除后再发送';
  }
  return null;
}

export function extractDmImageUploadError(err: unknown): string {
  if (err instanceof ApiError) {
    return err.message;
  }
  if (err instanceof Error && err.message) {
    return err.message;
  }
  return '图片上传失败，请重试';
}

export interface DmImageQueueUploadContext {
  getPeerItems: (peerId: string) => DmPendingImageItem[];
  updatePeerItems: (
    peerId: string,
    updater: (prev: DmPendingImageItem[]) => DmPendingImageItem[],
  ) => void;
  getActivePeerId: () => string;
  isActiveSession: () => boolean;
  uploadImage: (file: File) => Promise<{ url: string }>;
  onError: (message: string | null) => void;
  createPreviewUrl?: (file: File) => string;
  maxConcurrency?: number;
}

export async function enqueueAndUploadDmImages(
  targetPeerId: string,
  files: readonly File[],
  ctx: DmImageQueueUploadContext,
): Promise<boolean> {
  if (!targetPeerId || files.length === 0) return false;
  const existing = ctx.getPeerItems(targetPeerId);
  if (isPeerUploadingImages(existing)) {
    return false;
  }
  const validationError = validateDmImageFiles(existing.length, files);
  if (validationError) {
    if (ctx.getActivePeerId() === targetPeerId) {
      ctx.onError(validationError);
    }
    return false;
  }

  const createPreview = ctx.createPreviewUrl ?? createPendingImagePreviewUrl;
  const newItems: DmPendingImageItem[] = files.map((file) => ({
    id: createDmPendingImageId(),
    status: 'uploading',
    previewUrl: createPreview(file),
    remoteUrl: null,
    file,
    errorMessage: null,
  }));

  ctx.updatePeerItems(targetPeerId, (prev) =>
    [...prev, ...newItems].slice(0, DM_MAX_IMAGES),
  );
  if (ctx.getActivePeerId() === targetPeerId) {
    ctx.onError(null);
  }

  const rawConcurrency = ctx.maxConcurrency ?? DM_IMAGE_UPLOAD_CONCURRENCY;
  const concurrency = Number.isFinite(rawConcurrency)
    ? Math.max(1, Math.floor(rawConcurrency))
    : DM_IMAGE_UPLOAD_CONCURRENCY;

  let nextIndex = 0;
  let sessionActive = true;

  const runWorker = async (): Promise<void> => {
    while (sessionActive) {
      if (!ctx.isActiveSession()) {
        sessionActive = false;
        return;
      }

      const currentIndex = nextIndex;
      if (currentIndex >= newItems.length) {
        return;
      }
      nextIndex += 1;

      const item = newItems[currentIndex];
      const stillQueued = ctx
        .getPeerItems(targetPeerId)
        .some((entry) => entry.id === item.id);
      if (!stillQueued || !item.file) {
        continue;
      }

      try {
        const res = await ctx.uploadImage(item.file);
        if (!ctx.isActiveSession()) {
          sessionActive = false;
          return;
        }
        ctx.updatePeerItems(targetPeerId, (prev) => {
          if (!prev.some((entry) => entry.id === item.id)) {
            return prev;
          }
          return prev.map((entry) =>
            entry.id === item.id
              ? {
                  ...entry,
                  status: 'uploaded',
                  remoteUrl: res.url,
                  file: null,
                  errorMessage: null,
                }
              : entry,
          );
        });
      } catch (err) {
        if (!ctx.isActiveSession()) {
          sessionActive = false;
          return;
        }
        const errorMessage = extractDmImageUploadError(err);
        let itemStillExists = false;
        ctx.updatePeerItems(targetPeerId, (prev) => {
          if (!prev.some((entry) => entry.id === item.id)) {
            return prev;
          }
          itemStillExists = true;
          return prev.map((entry) =>
            entry.id === item.id
              ? {
                  ...entry,
                  status: 'failed',
                  remoteUrl: null,
                  errorMessage,
                }
              : entry,
          );
        });
        if (itemStillExists && ctx.getActivePeerId() === targetPeerId) {
          ctx.onError(errorMessage);
        }
      }
    }
  };

  const workerCount = Math.min(concurrency, newItems.length);
  await Promise.all(Array.from({ length: workerCount }, () => runWorker()));

  return sessionActive && ctx.isActiveSession();
}

export async function retryDmPendingImage(
  targetPeerId: string,
  itemId: string,
  ctx: DmImageQueueUploadContext,
): Promise<boolean> {
  if (!targetPeerId || !itemId) return false;
  const target = ctx
    .getPeerItems(targetPeerId)
    .find((entry) => entry.id === itemId);
  if (target?.status !== 'failed' || !target.file) {
    return false;
  }

  const fileToUpload = target.file;
  ctx.updatePeerItems(targetPeerId, (prev) =>
    prev.map((entry) =>
      entry.id === itemId
        ? {
            ...entry,
            status: 'uploading',
            errorMessage: null,
          }
        : entry,
    ),
  );
  if (ctx.getActivePeerId() === targetPeerId) {
    ctx.onError(null);
  }

  try {
    const res = await ctx.uploadImage(fileToUpload);
    if (!ctx.isActiveSession()) return false;
    let updated = false;
    ctx.updatePeerItems(targetPeerId, (prev) => {
      if (!prev.some((entry) => entry.id === itemId)) {
        return prev;
      }
      updated = true;
      return prev.map((entry) =>
        entry.id === itemId
          ? {
              ...entry,
              status: 'uploaded',
              remoteUrl: res.url,
              file: null,
              errorMessage: null,
            }
          : entry,
      );
    });
    return updated;
  } catch (err) {
    if (!ctx.isActiveSession()) return false;
    const errorMessage = extractDmImageUploadError(err);
    let itemStillExists = false;
    ctx.updatePeerItems(targetPeerId, (prev) => {
      if (!prev.some((entry) => entry.id === itemId)) {
        return prev;
      }
      itemStillExists = true;
      return prev.map((entry) =>
        entry.id === itemId
          ? {
              ...entry,
              status: 'failed',
              remoteUrl: null,
              errorMessage,
            }
          : entry,
      );
    });
    if (itemStillExists && ctx.getActivePeerId() === targetPeerId) {
      ctx.onError(errorMessage);
    }
    return false;
  }
}

export function removeDmPendingImage(
  targetPeerId: string,
  itemId: string,
  updatePeerItems: (
    peerId: string,
    updater: (prev: DmPendingImageItem[]) => DmPendingImageItem[],
  ) => void,
): void {
  updatePeerItems(targetPeerId, (prev) => {
    const target = prev.find((entry) => entry.id === itemId);
    if (target) {
      revokePendingImageUrl(target.previewUrl);
    }
    return prev.filter((entry) => entry.id !== itemId);
  });
}
