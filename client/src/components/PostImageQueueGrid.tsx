import {
  hasCustomImageFocus,
  imageFocusToObjectPosition,
  type PostImageFocus,
} from '@shared/image-focus';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  Crosshair,
  X,
} from 'lucide-react';
import type * as React from 'react';
import { cn } from '@/lib/utils';

export interface PostImageQueueGridProps<
  T extends { id: string; alt: string; focus?: PostImageFocus },
> {
  items: T[];
  getImageSrc: (item: T) => string;
  getImageAlt?: (item: T, index: number) => string;
  editingAltId: string | null;
  testIdPrefix: string;
  disabled?: boolean;
  removeDisabled?: boolean;
  requireAltText?: boolean;
  highlightMissingAlt?: boolean;
  itemClassName?: string;
  singleImageClassName?: string;
  multiImageClassName?: string;
  getRemoveAriaLabel?: (index: number) => string;
  getItemUploadStatus?: (item: T) => string | undefined;
  isItemFailed?: (item: T) => boolean;
  isItemUploading?: (item: T) => boolean;
  renderTopLeft?: (item: T, index: number) => React.ReactNode;
  renderOverlay?: (item: T, index: number) => React.ReactNode;
  renderTopRightExtra?: (item: T, index: number) => React.ReactNode;
  onRemove: (id: string) => void;
  onToggleAlt: (id: string) => void;
  onEditFocus?: (id: string) => void;
  onMove: (id: string, direction: -1 | 1) => void;
}

export function PostImageQueueGrid<
  T extends { id: string; alt: string; focus?: PostImageFocus },
>({
  items,
  getImageSrc,
  getImageAlt = (item) => item.alt.trim() || '配图预览',
  editingAltId,
  testIdPrefix,
  disabled = false,
  removeDisabled,
  requireAltText = false,
  highlightMissingAlt = false,
  itemClassName = 'bg-surface-subtle',
  singleImageClassName = 'max-h-56 object-cover',
  multiImageClassName = 'h-36 object-cover sm:h-40',
  getRemoveAriaLabel = () => '移除配图',
  getItemUploadStatus,
  isItemFailed,
  isItemUploading,
  renderTopLeft,
  renderOverlay,
  renderTopRightExtra,
  onRemove,
  onToggleAlt,
  onEditFocus,
  onMove,
}: PostImageQueueGridProps<T>) {
  const isRemoveDisabled = removeDisabled ?? disabled;
  return (
    <div
      data-testid={`${testIdPrefix}-images-grid`}
      className={cn(
        'grid gap-2',
        items.length === 1 ? 'grid-cols-1' : 'grid-cols-2',
      )}
    >
      {items.map((item, idx) => {
        const hasAlt = item.alt.trim().length > 0;
        const hasFocus = hasCustomImageFocus(item.focus);
        const isEditingThisAlt = editingAltId === item.id;
        const failed = isItemFailed?.(item) ?? false;
        const uploading = isItemUploading?.(item) ?? false;
        const uploadStatus = getItemUploadStatus?.(item);
        const isMissingRequiredAlt = Boolean(
          requireAltText && !hasAlt && !uploading && !failed,
        );
        return (
          <div
            key={item.id}
            data-testid={`${testIdPrefix}-image-item-${idx}`}
            data-upload-status={uploadStatus}
            data-alt-missing={isMissingRequiredAlt ? 'true' : undefined}
            className={cn(
              'relative overflow-hidden rounded-2xl border transition',
              itemClassName,
              failed
                ? 'border-danger ring-2 ring-danger/30'
                : highlightMissingAlt && isMissingRequiredAlt
                  ? 'border-warning-border ring-2 ring-warning/40'
                  : isEditingThisAlt
                    ? 'border-accent ring-2 ring-accent/25'
                    : 'border-line-subtle',
            )}
          >
            <img
              src={getImageSrc(item)}
              alt={getImageAlt(item, idx)}
              style={{
                objectPosition: imageFocusToObjectPosition(item.focus),
              }}
              className={cn(
                'w-full',
                items.length === 1 ? singleImageClassName : multiImageClassName,
              )}
            />

            {renderTopLeft?.(item, idx)}
            {renderOverlay?.(item, idx)}

            {/* Top-Right Controls */}
            <div className="absolute right-2 top-2 z-20 flex items-center gap-1">
              {renderTopRightExtra?.(item, idx)}
              <button
                type="button"
                data-testid={`${testIdPrefix}-image-remove-btn-${idx}`}
                onClick={() => onRemove(item.id)}
                disabled={isRemoveDisabled}
                aria-label={getRemoveAriaLabel(idx)}
                className="rounded-full bg-black/75 p-1.5 text-white backdrop-blur transition hover:bg-black disabled:opacity-50"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* Bottom Controls: ALT + Focus Buttons + Reorder Arrows */}
            {!uploading && !failed && (
              <div className="absolute inset-x-2 bottom-2 flex items-center justify-between gap-1.5">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    data-testid={`${testIdPrefix}-image-alt-btn-${idx}`}
                    data-alt-missing={isMissingRequiredAlt ? 'true' : undefined}
                    aria-label={`编辑第 ${idx + 1} 张图片的 Alt 描述`}
                    aria-expanded={isEditingThisAlt}
                    disabled={disabled}
                    onClick={() => onToggleAlt(item.id)}
                    className={cn(
                      'inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold tracking-wide backdrop-blur transition',
                      hasAlt
                        ? 'bg-accent text-accent-foreground shadow-sm hover:opacity-95'
                        : isMissingRequiredAlt
                          ? 'bg-warning text-warning-foreground shadow-sm hover:opacity-95'
                          : 'bg-black/80 text-white hover:bg-black',
                    )}
                  >
                    {isMissingRequiredAlt && (
                      <AlertCircle className="h-3 w-3 shrink-0" />
                    )}
                    <span>{isMissingRequiredAlt ? '缺少 ALT' : 'ALT'}</span>
                    {hasAlt && <Check className="h-3 w-3" />}
                  </button>

                  {onEditFocus && (
                    <button
                      type="button"
                      data-testid={`${testIdPrefix}-image-focus-btn-${idx}`}
                      data-has-focus={hasFocus ? 'true' : undefined}
                      aria-label={`设置第 ${idx + 1} 张图片的缩略图焦点`}
                      disabled={disabled}
                      onClick={() => onEditFocus(item.id)}
                      className={cn(
                        'inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold tracking-wide backdrop-blur transition',
                        hasFocus
                          ? 'bg-accent text-accent-foreground shadow-sm hover:opacity-95'
                          : 'bg-black/80 text-white hover:bg-black',
                      )}
                    >
                      <Crosshair
                        className="h-3 w-3 shrink-0"
                        aria-hidden="true"
                      />
                      <span>焦点</span>
                      {hasFocus && (
                        <Check className="h-3 w-3" aria-hidden="true" />
                      )}
                    </button>
                  )}
                </div>

                {items.length > 1 && (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      data-testid={`${testIdPrefix}-image-move-left-${idx}`}
                      aria-label={`将第 ${idx + 1} 张图片前移`}
                      disabled={idx === 0 || disabled}
                      onClick={() => onMove(item.id, -1)}
                      className="rounded-full bg-black/75 p-1 text-white backdrop-blur transition hover:bg-black disabled:pointer-events-none disabled:opacity-40"
                    >
                      <ArrowLeft className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      data-testid={`${testIdPrefix}-image-move-right-${idx}`}
                      aria-label={`将第 ${idx + 1} 张图片后移`}
                      disabled={idx === items.length - 1 || disabled}
                      onClick={() => onMove(item.id, 1)}
                      className="rounded-full bg-black/75 p-1 text-white backdrop-blur transition hover:bg-black disabled:pointer-events-none disabled:opacity-40"
                    >
                      <ArrowRight className="h-3 w-3" />
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
