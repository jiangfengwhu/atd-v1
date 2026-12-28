import { AlertCircle, Crop, Loader2, RotateCw, X } from 'lucide-react';
import type { MediaUploadItem } from '@/lib/mediaUploadQueue';

interface MediaUploadStatusOverlayProps {
  item: MediaUploadItem;
  index: number;
  testIdPrefix: 'composer-image' | 'edit-image';
  onCancel: (id: string) => void;
  onRetry: (id: string) => void;
  onCrop?: (id: string) => void;
}

export function MediaUploadStatusOverlay({
  item,
  index,
  testIdPrefix,
  onCancel,
  onRetry,
  onCrop,
}: MediaUploadStatusOverlayProps) {
  if (item.status === 'uploaded') {
    return null;
  }

  if (
    item.status === 'compressing' ||
    item.status === 'queued' ||
    item.status === 'uploading'
  ) {
    const label =
      item.status === 'compressing'
        ? '压缩中...'
        : item.status === 'queued'
          ? '等待上传...'
          : `上传中 ${item.progress}%`;

    return (
      <div
        data-testid={`${testIdPrefix}-uploading-overlay-${index}`}
        className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 bg-black/60 px-3 text-white backdrop-blur-[1px]"
      >
        <div className="flex items-center gap-1.5 text-xs font-semibold tabular-nums">
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
          <span data-testid={`${testIdPrefix}-status-text-${index}`}>
            {label}
          </span>
        </div>

        <div
          role="progressbar"
          aria-label={`第 ${index + 1} 张图片上传进度`}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={item.status === 'uploading' ? item.progress : 0}
          data-testid={`${testIdPrefix}-progress-${index}`}
          className="h-1.5 w-full max-w-[140px] overflow-hidden rounded-full bg-white/25"
        >
          <div
            className="h-full rounded-full bg-accent transition-[width] duration-150"
            style={{
              width:
                item.status === 'uploading'
                  ? `${Math.max(4, item.progress)}%`
                  : '25%',
            }}
          />
        </div>

        <button
          type="button"
          data-testid={`${testIdPrefix}-cancel-btn-${index}`}
          onClick={() => onCancel(item.id)}
          aria-label={`取消第 ${index + 1} 张图片上传`}
          className="inline-flex items-center gap-1 rounded-full border border-white/30 bg-black/60 px-2.5 py-0.5 text-[11px] font-medium text-white transition hover:bg-black/85"
        >
          <X className="h-3 w-3" />
          <span>取消</span>
        </button>
      </div>
    );
  }

  const errorText =
    item.errorMessage ||
    (item.status === 'aborted' ? '已取消上传' : '上传失败，请重试');

  return (
    <div
      data-testid={`${testIdPrefix}-error-overlay-${index}`}
      className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-1.5 bg-black/75 px-3 py-2 text-center text-white backdrop-blur-[1px]"
    >
      <AlertCircle className="h-4 w-4 shrink-0 text-danger" />
      <p
        data-testid={`${testIdPrefix}-error-${index}`}
        title={errorText}
        className="line-clamp-2 max-w-[200px] text-[11px] font-medium leading-snug text-white/95"
      >
        {errorText}
      </p>

      <div className="flex flex-wrap items-center justify-center gap-1.5 pt-0.5">
        {!item.oversizedGif && item.file && (
          <button
            type="button"
            data-testid={`${testIdPrefix}-retry-btn-${index}`}
            onClick={() => onRetry(item.id)}
            className="inline-flex items-center gap-1 rounded-full bg-accent px-2.5 py-1 text-[11px] font-semibold text-accent-foreground transition hover:opacity-95"
          >
            <RotateCw className="h-3 w-3" />
            <span>重试</span>
          </button>
        )}
        {item.oversizedGif && onCrop && (
          <button
            type="button"
            data-testid={`${testIdPrefix}-crop-fallback-btn-${index}`}
            onClick={() => onCrop(item.id)}
            className="inline-flex items-center gap-1 rounded-full bg-danger px-2.5 py-1 text-[11px] font-semibold text-danger-foreground transition hover:opacity-90"
          >
            <Crop className="h-3 w-3" />
            <span>裁剪为静态图</span>
          </button>
        )}
      </div>
    </div>
  );
}
