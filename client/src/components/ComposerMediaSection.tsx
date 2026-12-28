import {
  hasCustomImageFocus,
  imageFocusToObjectPosition,
  type PostImageFocus,
} from '@shared/image-focus';
import { AlertCircle, Check, Crop, Crosshair, Loader2, X } from 'lucide-react';
import { PostImageAltEditor } from '@/components/PostImageAltEditor';
import { PostImageNoticeBanner } from '@/components/PostImageNoticeBanner';
import {
  isMediaUploadItemUploading,
  PostImageQueueSection,
} from '@/components/PostImageQueueSection';
import type { MediaUploadItem } from '@/lib/mediaUploadQueue';
import { cn } from '@/lib/utils';

export interface ComposerMediaSectionProps {
  compressingImage: boolean;
  imageNotice: string | null;
  onDismissImageNotice: () => void;
  images: MediaUploadItem[];
  editingAltId: string | null;
  requireAltText: boolean;
  highlightMissingAlt: boolean;
  altValidationError: string | null;
  onCropItem: (id: string) => void;
  onRemoveImage: (id: string) => void;
  onRetryImage: (id: string) => void;
  onEditQueueFocus: (id: string) => void;
  onToggleAlt: (id: string) => void;
  onChangeImageAlt: (id: string, nextAlt: string) => void;
  onDoneAlt: () => void;
  onMoveImage: (id: string, direction: -1 | 1) => void;
  effectiveAutoImageUrl: string;
  autoImageAlt: string;
  autoImageFocus?: PostImageFocus;
  onAutoImageError: (url: string) => void;
  onClearAutoImage: () => void;
  onEditAutoFocus: () => void;
  onChangeAutoImageAlt: (nextAlt: string) => void;
  hasComposerImages: boolean;
  isSensitive: boolean;
  submitting: boolean;
  onToggleSensitive: (checked: boolean) => void;
  uploadingImages: boolean;
  hasFailedImages: boolean;
  hasOversizedGif: boolean;
  activeFailedCount: number;
  activeUploadedCount: number;
}

export function ComposerMediaSection({
  compressingImage,
  imageNotice,
  onDismissImageNotice,
  images,
  editingAltId,
  requireAltText,
  highlightMissingAlt,
  altValidationError,
  onCropItem,
  onRemoveImage,
  onRetryImage,
  onEditQueueFocus,
  onToggleAlt,
  onChangeImageAlt,
  onDoneAlt,
  onMoveImage,
  effectiveAutoImageUrl,
  autoImageAlt,
  autoImageFocus,
  onAutoImageError,
  onClearAutoImage,
  onEditAutoFocus,
  onChangeAutoImageAlt,
  hasComposerImages,
  isSensitive,
  submitting,
  onToggleSensitive,
  uploadingImages,
  hasFailedImages,
  hasOversizedGif,
  activeFailedCount,
  activeUploadedCount,
}: ComposerMediaSectionProps) {
  return (
    <>
      {compressingImage && (
        <div
          role="status"
          aria-live="polite"
          data-testid="image-compressing-indicator"
          className="flex items-center gap-2 rounded-xl border border-info-border bg-info-bg px-3 py-2 text-xs font-medium text-info-fg"
        >
          <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
          <span>正在自动压缩图片至 2MB 以内...</span>
        </div>
      )}

      {imageNotice && (
        <PostImageNoticeBanner
          notice={imageNotice}
          onDismiss={onDismissImageNotice}
          testId="composer-image-limit-notice"
        />
      )}

      {/* Multi-Image Attachment Queue Preview */}
      <PostImageQueueSection
        items={images}
        editingAltId={editingAltId}
        testIdPrefix="composer"
        requireAltText={requireAltText}
        highlightMissingAlt={highlightMissingAlt}
        altErrorMessage={altValidationError}
        renderTopRightExtra={(item, idx) =>
          item.file && !isMediaUploadItemUploading(item) ? (
            <button
              type="button"
              data-testid={`composer-image-crop-btn-${idx}`}
              onClick={() => onCropItem(item.id)}
              className="inline-flex items-center gap-1 rounded-full bg-black/80 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur transition hover:bg-black"
            >
              <Crop className="h-3 w-3" />
              <span>裁剪编辑</span>
            </button>
          ) : null
        }
        onRemove={onRemoveImage}
        onRetry={onRetryImage}
        onEditFocus={onEditQueueFocus}
        onToggleAlt={onToggleAlt}
        onChangeAlt={onChangeImageAlt}
        onDoneAlt={onDoneAlt}
        onMove={onMoveImage}
      />

      {/* Auto-Detected External Image URL Preview (when no uploaded files and no poll) */}
      {images.length === 0 && effectiveAutoImageUrl && (
        <div className="space-y-2">
          <div
            data-testid="composer-auto-image-item"
            data-alt-missing={
              requireAltText && !autoImageAlt.trim() ? 'true' : undefined
            }
            className={cn(
              'relative overflow-hidden rounded-2xl border bg-surface-subtle transition',
              highlightMissingAlt && requireAltText && !autoImageAlt.trim()
                ? 'border-warning-border ring-2 ring-warning/40'
                : editingAltId === '__auto__'
                  ? 'border-accent ring-2 ring-accent/25'
                  : 'border-line-subtle',
            )}
          >
            <img
              src={effectiveAutoImageUrl}
              alt={autoImageAlt.trim() || '配图预览'}
              style={{
                objectPosition: imageFocusToObjectPosition(autoImageFocus),
              }}
              onError={() => onAutoImageError(effectiveAutoImageUrl)}
              className="max-h-56 w-full object-cover"
            />
            <span className="absolute left-2.5 top-2.5 rounded-full bg-black/75 px-2.5 py-1 text-[11px] font-medium text-white backdrop-blur">
              已识别图片外链
            </span>
            <div className="absolute right-2.5 top-2.5 flex items-center gap-1.5">
              <button
                type="button"
                onClick={onClearAutoImage}
                aria-label="移除配图"
                className="rounded-full bg-black/75 p-1.5 text-white backdrop-blur transition hover:bg-black"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="absolute bottom-2.5 left-2.5 flex items-center gap-1.5">
              <button
                type="button"
                data-testid="composer-auto-image-alt-btn"
                data-alt-missing={
                  requireAltText && !autoImageAlt.trim() ? 'true' : undefined
                }
                onClick={() => onToggleAlt('__auto__')}
                className={cn(
                  'inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold tracking-wide backdrop-blur transition',
                  autoImageAlt.trim()
                    ? 'bg-accent text-accent-foreground shadow-sm hover:opacity-95'
                    : requireAltText
                      ? 'bg-warning text-warning-foreground shadow-sm hover:opacity-95'
                      : 'bg-black/80 text-white hover:bg-black',
                )}
              >
                {requireAltText && !autoImageAlt.trim() && (
                  <AlertCircle className="h-3 w-3 shrink-0" />
                )}
                <span>
                  {requireAltText && !autoImageAlt.trim() ? '缺少 ALT' : 'ALT'}
                </span>
                {autoImageAlt.trim() && <Check className="h-3 w-3" />}
              </button>

              <button
                type="button"
                data-testid="composer-auto-image-focus-btn"
                data-has-focus={
                  hasCustomImageFocus(autoImageFocus) ? 'true' : undefined
                }
                aria-label="设置外链配图的缩略图焦点"
                onClick={onEditAutoFocus}
                className={cn(
                  'inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold tracking-wide backdrop-blur transition',
                  hasCustomImageFocus(autoImageFocus)
                    ? 'bg-accent text-accent-foreground shadow-sm hover:opacity-95'
                    : 'bg-black/80 text-white hover:bg-black',
                )}
              >
                <Crosshair className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span>焦点</span>
                {hasCustomImageFocus(autoImageFocus) && (
                  <Check className="h-3 w-3" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>

          {editingAltId === '__auto__' && (
            <PostImageAltEditor
              inputId="composer-alt-input-auto"
              label="配图 Alt 描述"
              value={autoImageAlt}
              onChange={onChangeAutoImageAlt}
              onDone={onDoneAlt}
              required={requireAltText}
              errorMessage={
                requireAltText && !autoImageAlt.trim()
                  ? altValidationError
                  : null
              }
              editorTestId="composer-alt-editor"
              textareaTestId="composer-alt-textarea"
            />
          )}
        </div>
      )}

      {hasComposerImages && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-line-subtle bg-surface-subtle/70 px-3 py-2">
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-ink-secondary select-none">
            <input
              type="checkbox"
              data-testid="composer-sensitive-checkbox"
              checked={isSensitive}
              disabled={submitting}
              onChange={(e) => onToggleSensitive(e.target.checked)}
              className="h-3.5 w-3.5 rounded border-line-strong text-accent focus:ring-accent"
            />
            <span>标记为敏感图片（默认模糊遮罩）</span>
          </label>
        </div>
      )}

      {(uploadingImages || (hasFailedImages && !hasOversizedGif)) && (
        <div
          role="status"
          aria-live="polite"
          data-testid="composer-upload-status-hint"
          className={cn(
            'rounded-xl border px-3 py-2 text-xs font-medium',
            hasFailedImages
              ? 'border-danger-border bg-danger-bg text-danger-fg'
              : 'border-info-border bg-info-bg text-info-fg',
          )}
        >
          {hasFailedImages
            ? activeFailedCount > 0
              ? `有 ${activeFailedCount} 张图片上传失败，请点击卡片上的「重试」或移除后再发布`
              : '其他串联动态存在上传失败的图片，请切换处理后再发布'
            : images.length > 0
              ? `正在上传图片（已完成 ${activeUploadedCount}/${images.length}），上传完成后即可发布`
              : '其他串联动态的图片正在上传中，上传完成后即可发布'}
        </div>
      )}
    </>
  );
}
