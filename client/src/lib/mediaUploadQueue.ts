import {
  isDefaultImageFocus,
  normalizeImageFocus,
  type PostImageFocus,
} from '@shared/image-focus';
import {
  ApiError,
  type UploadedImageResponse,
  type UploadImageOptions,
  uploadImage,
} from '@/lib/apiClient';
import {
  compressImageFile,
  formatImageSize,
  MAX_IMAGE_EXPORT_BYTES,
} from '@/lib/image-crop';

export const MAX_POST_IMAGES = 4;
export const MAX_UPLOAD_CONCURRENCY = 2;
export const MAX_RAW_IMAGE_BYTES = 10 * 1024 * 1024;
export const MAX_IMAGE_ALT_LENGTH = 1000;

export const ALLOWED_IMAGE_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/gif',
]);

export function isSupportedImageFile(file: File): boolean {
  const mime = (file.type || '').trim().toLowerCase();
  if (mime) {
    return ALLOWED_IMAGE_TYPES.has(mime);
  }
  return /\.(png|jpe?g|webp|gif)$/i.test(file.name || '');
}

export function isGifImageFile(file: File): boolean {
  const mime = (file.type || '').trim().toLowerCase();
  if (mime === 'image/gif') return true;
  return !mime && /\.gif$/i.test(file.name || '');
}

export function makeMediaItemId(): string {
  if (
    typeof crypto !== 'undefined' &&
    typeof crypto.randomUUID === 'function'
  ) {
    return crypto.randomUUID();
  }
  return `media_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

export type MediaUploadStatus =
  'queued' | 'compressing' | 'uploading' | 'uploaded' | 'error' | 'aborted';

export interface MediaUploadItem {
  id: string;
  file: File | null;
  previewUrl: string;
  isObjectUrl: boolean;
  uploadedUrl?: string;
  alt: string;
  focus?: PostImageFocus;
  status: MediaUploadStatus;
  progress: number;
  errorMessage: string | null;
  autoCompressedSize: string | null;
  oversizedGif: boolean;
}

export interface InitialMediaImage {
  url: string;
  alt: string;
  focus?: PostImageFocus;
}

export interface EnqueueFilesResult {
  addedIds: string[];
  rejectedOversizedCount: number;
  oversizedGifMessages: string[];
  truncatedCount: number;
}

export interface MediaUploadQueueOptions {
  maxImages?: number;
  maxConcurrency?: number;
  initialImages?: InitialMediaImage[];
  uploadFn?: (
    file: File,
    options?: UploadImageOptions,
  ) => Promise<UploadedImageResponse>;
  compressFn?: (
    file: File,
    maxBytes?: number,
  ) => Promise<{ file: File; compressed: boolean }>;
  createObjectUrl?: (file: File) => string;
  revokeObjectUrl?: (url: string) => void;
}

type QueueListener = () => void;

export function createInitialMediaItems(
  images: InitialMediaImage[] = [],
  maxImages = MAX_POST_IMAGES,
): MediaUploadItem[] {
  return images.slice(0, maxImages).map((img) => {
    const focus = normalizeImageFocus(img.focus);
    return {
      id: makeMediaItemId(),
      file: null,
      previewUrl: img.url,
      isObjectUrl: false,
      uploadedUrl: img.url,
      alt: img.alt,
      ...(focus && !isDefaultImageFocus(focus) ? { focus } : {}),
      status: 'uploaded',
      progress: 100,
      errorMessage: null,
      autoCompressedSize: null,
      oversizedGif: false,
    };
  });
}

export class MediaUploadQueueController {
  private items: MediaUploadItem[];
  private readonly maxImages: number;
  private readonly maxConcurrency: number;
  private readonly uploadFn: (
    file: File,
    options?: UploadImageOptions,
  ) => Promise<UploadedImageResponse>;
  private readonly compressFn: (
    file: File,
    maxBytes?: number,
  ) => Promise<{ file: File; compressed: boolean }>;
  private readonly createObjectUrl: (file: File) => string;
  private readonly revokeObjectUrl: (url: string) => void;

  private readonly activeUploads = new Map<string, AbortController>();
  private readonly activeTasks = new Map<string, number>();
  private readonly trackedObjectUrls = new Set<string>();
  private readonly listeners = new Set<QueueListener>();
  private taskSeq = 0;
  private disposed = false;

  constructor(options: MediaUploadQueueOptions = {}) {
    this.maxImages = options.maxImages ?? MAX_POST_IMAGES;
    this.maxConcurrency = Math.max(
      1,
      options.maxConcurrency ?? MAX_UPLOAD_CONCURRENCY,
    );
    this.uploadFn = options.uploadFn ?? uploadImage;
    this.compressFn = options.compressFn ?? compressImageFile;
    this.createObjectUrl =
      options.createObjectUrl ?? ((file: File) => URL.createObjectURL(file));
    this.revokeObjectUrl =
      options.revokeObjectUrl ?? ((url: string) => URL.revokeObjectURL(url));
    this.items = createInitialMediaItems(options.initialImages, this.maxImages);
  }

  subscribe = (listener: QueueListener): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getSnapshot = (): MediaUploadItem[] => {
    return this.items;
  };

  getActiveUploadCount(): number {
    return this.activeUploads.size;
  }

  private emit(): void {
    for (const listener of this.listeners) {
      listener();
    }
  }

  private setItems(next: MediaUploadItem[]): void {
    this.items = next;
    this.emit();
  }

  private updateItem(
    id: string,
    updater: (item: MediaUploadItem) => MediaUploadItem,
  ): void {
    const index = this.items.findIndex((item) => item.id === id);
    if (index === -1) return;
    const current = this.items[index];
    const updated = updater(current);
    if (updated === current) return;
    const next = this.items.slice();
    next[index] = updated;
    this.setItems(next);
  }

  private trackObjectUrl(file: File): string {
    const url = this.createObjectUrl(file);
    this.trackedObjectUrls.add(url);
    return url;
  }

  private releaseObjectUrl(url: string): void {
    if (this.trackedObjectUrls.has(url)) {
      this.trackedObjectUrls.delete(url);
      this.revokeObjectUrl(url);
    }
  }

  private nextTaskToken(id: string): number {
    this.taskSeq += 1;
    const token = this.taskSeq;
    this.activeTasks.set(id, token);
    return token;
  }

  private isCurrentTask(id: string, token: number): boolean {
    return !this.disposed && this.activeTasks.get(id) === token;
  }

  enqueueFiles(files: File[]): EnqueueFilesResult {
    if (this.disposed || files.length === 0) {
      return {
        addedIds: [],
        rejectedOversizedCount: 0,
        oversizedGifMessages: [],
        truncatedCount: 0,
      };
    }

    const remainingSlots = Math.max(0, this.maxImages - this.items.length);
    if (remainingSlots === 0) {
      return {
        addedIds: [],
        rejectedOversizedCount: 0,
        oversizedGifMessages: [],
        truncatedCount: files.length,
      };
    }

    const candidateFiles = files.slice(0, remainingSlots);
    const truncatedCount = Math.max(0, files.length - remainingSlots);
    const addedItems: MediaUploadItem[] = [];
    const itemsToCompress: Array<{ id: string; file: File }> = [];
    const oversizedGifMessages: string[] = [];
    let rejectedOversizedCount = 0;

    for (const file of candidateFiles) {
      if (file.size > MAX_RAW_IMAGE_BYTES) {
        rejectedOversizedCount += 1;
        continue;
      }

      const id = makeMediaItemId();
      const previewUrl = this.trackObjectUrl(file);

      if (isGifImageFile(file) && file.size > MAX_IMAGE_EXPORT_BYTES) {
        const msg = `GIF 动图超过 2MB 限制（当前 ${formatImageSize(file.size)}），为保留动图效果不会自动压缩。请选择 2MB 以内的 GIF，或点击「裁剪编辑」转为静态图片后发布。`;
        oversizedGifMessages.push(msg);
        addedItems.push({
          id,
          file,
          previewUrl,
          isObjectUrl: true,
          alt: '',
          status: 'error',
          progress: 0,
          errorMessage: msg,
          autoCompressedSize: null,
          oversizedGif: true,
        });
        continue;
      }

      const needsCompression = file.size > MAX_IMAGE_EXPORT_BYTES;
      addedItems.push({
        id,
        file,
        previewUrl,
        isObjectUrl: true,
        alt: '',
        status: needsCompression ? 'compressing' : 'queued',
        progress: 0,
        errorMessage: null,
        autoCompressedSize: null,
        oversizedGif: false,
      });

      if (needsCompression) {
        itemsToCompress.push({ id, file });
      }
    }

    if (addedItems.length > 0) {
      this.setItems([...this.items, ...addedItems]);
      for (const task of itemsToCompress) {
        void this.runCompression(task.id, task.file);
      }
      this.pumpQueue();
    }

    return {
      addedIds: addedItems.map((i) => i.id),
      rejectedOversizedCount,
      oversizedGifMessages,
      truncatedCount,
    };
  }

  addExternalUrl(url: string, alt = ''): MediaUploadItem | null {
    if (this.disposed || this.items.length >= this.maxImages) {
      return null;
    }
    const item: MediaUploadItem = {
      id: makeMediaItemId(),
      file: null,
      previewUrl: url,
      isObjectUrl: false,
      uploadedUrl: url,
      alt: alt.slice(0, MAX_IMAGE_ALT_LENGTH),
      status: 'uploaded',
      progress: 100,
      errorMessage: null,
      autoCompressedSize: null,
      oversizedGif: false,
    };
    this.setItems([...this.items, item]);
    return item;
  }

  private async runCompression(id: string, sourceFile: File): Promise<void> {
    const token = this.nextTaskToken(id);
    try {
      const { file: compressedFile, compressed } = await this.compressFn(
        sourceFile,
        MAX_IMAGE_EXPORT_BYTES,
      );
      if (!this.isCurrentTask(id, token)) return;

      const current = this.items.find((item) => item.id === id);
      if (!current) return;

      if (compressedFile.size > MAX_IMAGE_EXPORT_BYTES) {
        this.updateItem(id, (item) => ({
          ...item,
          status: 'error',
          progress: 0,
          errorMessage:
            '图片体积过大，自动压缩后仍超过 2MB，请选择更小的图片或尝试裁剪',
        }));
        return;
      }

      const nextPreviewUrl = this.trackObjectUrl(compressedFile);
      if (current.isObjectUrl) {
        this.releaseObjectUrl(current.previewUrl);
      }

      this.updateItem(id, (item) => ({
        ...item,
        file: compressedFile,
        previewUrl: nextPreviewUrl,
        isObjectUrl: true,
        autoCompressedSize: compressed
          ? formatImageSize(compressedFile.size)
          : null,
        status: 'queued',
        progress: 0,
        errorMessage: null,
      }));
      this.pumpQueue();
    } catch (err) {
      if (!this.isCurrentTask(id, token)) return;
      this.updateItem(id, (item) => ({
        ...item,
        status: 'error',
        progress: 0,
        errorMessage:
          err instanceof Error
            ? err.message
            : '图片自动压缩失败，请选择 2MB 以内的图片后重试',
      }));
    }
  }

  private pumpQueue(): void {
    if (this.disposed) return;

    while (this.activeUploads.size < this.maxConcurrency) {
      const nextItem = this.items.find(
        (item) =>
          item.status === 'queued' &&
          item.file !== null &&
          !this.activeUploads.has(item.id),
      );
      if (!nextItem?.file) break;
      void this.startUpload(nextItem.id, nextItem.file);
    }
  }

  private async startUpload(id: string, file: File): Promise<void> {
    const token = this.nextTaskToken(id);
    const controller = new AbortController();
    this.activeUploads.set(id, controller);

    this.updateItem(id, (item) => ({
      ...item,
      status: 'uploading',
      progress: 0,
      errorMessage: null,
    }));

    try {
      const res = await this.uploadFn(file, {
        signal: controller.signal,
        onProgress: (percent) => {
          if (!this.isCurrentTask(id, token)) return;
          this.updateItem(id, (item) =>
            item.status === 'uploading' && item.progress !== percent
              ? { ...item, progress: percent }
              : item,
          );
        },
      });

      if (!this.isCurrentTask(id, token)) return;
      this.activeUploads.delete(id);
      this.updateItem(id, (item) => ({
        ...item,
        status: 'uploaded',
        progress: 100,
        uploadedUrl: res.url,
        errorMessage: null,
      }));
    } catch (err) {
      if (this.activeUploads.get(id) === controller) {
        this.activeUploads.delete(id);
      }
      if (!this.isCurrentTask(id, token)) {
        this.pumpQueue();
        return;
      }

      const isAborted =
        controller.signal.aborted ||
        (err instanceof ApiError && err.kind === 'aborted');

      if (isAborted) {
        this.updateItem(id, (item) => ({
          ...item,
          status: 'aborted',
          errorMessage: '已取消上传',
        }));
      } else {
        const message =
          err instanceof ApiError
            ? err.message
            : err instanceof Error
              ? err.message
              : '图片上传失败，请稍后重试';
        this.updateItem(id, (item) => ({
          ...item,
          status: 'error',
          errorMessage: message,
        }));
      }
    } finally {
      if (this.activeUploads.get(id) === controller) {
        this.activeUploads.delete(id);
      }
      this.pumpQueue();
    }
  }

  cancelItem(id: string): void {
    const target = this.items.find((item) => item.id === id);
    if (!target) return;

    this.nextTaskToken(id);
    const controller = this.activeUploads.get(id);
    if (controller) {
      this.activeUploads.delete(id);
      controller.abort();
    }

    if (
      target.status === 'queued' ||
      target.status === 'compressing' ||
      target.status === 'uploading'
    ) {
      this.updateItem(id, (item) => ({
        ...item,
        status: 'aborted',
        errorMessage: '已取消上传',
      }));
    }
    this.pumpQueue();
  }

  removeItem(id: string): void {
    const target = this.items.find((item) => item.id === id);
    if (!target) return;

    this.activeTasks.delete(id);
    const controller = this.activeUploads.get(id);
    if (controller) {
      this.activeUploads.delete(id);
      controller.abort();
    }

    if (target.isObjectUrl) {
      this.releaseObjectUrl(target.previewUrl);
    }

    this.setItems(this.items.filter((item) => item.id !== id));
    this.pumpQueue();
  }

  retryItem(id: string): void {
    if (this.disposed) return;
    const target = this.items.find((item) => item.id === id);
    if (!target?.file || target.oversizedGif) return;
    if (target.status !== 'error' && target.status !== 'aborted') return;

    const needsCompression = target.file.size > MAX_IMAGE_EXPORT_BYTES;
    this.updateItem(id, (item) => ({
      ...item,
      status: needsCompression ? 'compressing' : 'queued',
      progress: 0,
      errorMessage: null,
    }));

    if (needsCompression) {
      void this.runCompression(id, target.file);
    } else {
      this.pumpQueue();
    }
  }

  replaceItemFile(id: string, newFile: File): void {
    if (this.disposed) return;
    const target = this.items.find((item) => item.id === id);
    if (!target) return;

    this.nextTaskToken(id);
    const controller = this.activeUploads.get(id);
    if (controller) {
      this.activeUploads.delete(id);
      controller.abort();
    }

    const nextPreviewUrl = this.trackObjectUrl(newFile);
    if (target.isObjectUrl) {
      this.releaseObjectUrl(target.previewUrl);
    }

    const needsCompression =
      !isGifImageFile(newFile) && newFile.size > MAX_IMAGE_EXPORT_BYTES;

    this.updateItem(id, (item) => ({
      ...item,
      file: newFile,
      previewUrl: nextPreviewUrl,
      isObjectUrl: true,
      uploadedUrl: undefined,
      focus: undefined,
      autoCompressedSize: null,
      oversizedGif: false,
      status: needsCompression ? 'compressing' : 'queued',
      progress: 0,
      errorMessage: null,
    }));

    if (needsCompression) {
      void this.runCompression(id, newFile);
    } else {
      this.pumpQueue();
    }
  }

  moveItem(id: string, delta: -1 | 1): void {
    const idx = this.items.findIndex((item) => item.id === id);
    const targetIdx = idx + delta;
    if (idx < 0 || targetIdx < 0 || targetIdx >= this.items.length) return;
    const next = [...this.items];
    const [moved] = next.splice(idx, 1);
    next.splice(targetIdx, 0, moved);
    this.setItems(next);
  }

  updateItemAlt(id: string, nextAlt: string): void {
    const clamped = nextAlt.slice(0, MAX_IMAGE_ALT_LENGTH);
    this.updateItem(id, (item) => ({ ...item, alt: clamped }));
  }

  updateItemFocus(id: string, nextFocus: PostImageFocus | undefined): void {
    const normalized = normalizeImageFocus(nextFocus);
    const resolved =
      normalized && !isDefaultImageFocus(normalized) ? normalized : undefined;
    this.updateItem(id, (item) => ({ ...item, focus: resolved }));
  }

  abortAll(): void {
    for (const [id, controller] of this.activeUploads.entries()) {
      this.nextTaskToken(id);
      controller.abort();
    }
    this.activeUploads.clear();

    let changed = false;
    const next = this.items.map((item) => {
      if (
        item.status === 'queued' ||
        item.status === 'compressing' ||
        item.status === 'uploading'
      ) {
        this.nextTaskToken(item.id);
        changed = true;
        return {
          ...item,
          status: 'aborted' as const,
          errorMessage: '已取消上传',
        };
      }
      return item;
    });
    if (changed) {
      this.setItems(next);
    }
  }

  reset(initialImages: InitialMediaImage[] = []): void {
    for (const controller of this.activeUploads.values()) {
      controller.abort();
    }
    this.activeUploads.clear();
    this.activeTasks.clear();

    for (const url of this.trackedObjectUrls) {
      this.revokeObjectUrl(url);
    }
    this.trackedObjectUrls.clear();

    this.setItems(createInitialMediaItems(initialImages, this.maxImages));
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    for (const controller of this.activeUploads.values()) {
      controller.abort();
    }
    this.activeUploads.clear();
    this.activeTasks.clear();
    for (const url of this.trackedObjectUrls) {
      this.revokeObjectUrl(url);
    }
    this.trackedObjectUrls.clear();
    this.listeners.clear();
  }
}
