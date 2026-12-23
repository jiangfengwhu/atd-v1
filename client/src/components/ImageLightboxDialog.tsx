import {
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Maximize2,
  Minimize2,
  X,
} from 'lucide-react';
import * as React from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog';
import type { PostImageItem } from '@/lib/api';
import { cn } from '@/lib/utils';

export interface ImageLightboxDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  src?: string;
  alt?: string;
  images?: PostImageItem[];
  initialIndex?: number;
  fallbackAlt?: string;
  returnFocusRef?: React.MutableRefObject<HTMLElement | null>;
}

export function ImageLightboxDialog({
  open,
  onOpenChange,
  src = '',
  alt = '',
  images,
  initialIndex = 0,
  fallbackAlt = '高清原图',
  returnFocusRef,
}: ImageLightboxDialogProps) {
  const normalizedImages = React.useMemo<PostImageItem[]>(() => {
    if (images && images.length > 0) {
      return images;
    }
    if (src) {
      return [{ url: src, alt }];
    }
    return [];
  }, [images, src, alt]);

  const [currentIndex, setCurrentIndex] = React.useState(0);
  const [actualSize, setActualSize] = React.useState(false);

  React.useEffect(() => {
    if (open) {
      const clamped = Math.max(
        0,
        Math.min(initialIndex, Math.max(0, normalizedImages.length - 1)),
      );
      setCurrentIndex(clamped);
      setActualSize(false);
    } else {
      setActualSize(false);
    }
  }, [open, initialIndex, normalizedImages.length]);

  const total = normalizedImages.length;
  const activeImage = normalizedImages[currentIndex] ?? normalizedImages[0];
  const activeSrc = activeImage?.url ?? src;
  const activeCustomAlt = activeImage?.alt?.trim() ?? '';
  const activeAltAttr = activeCustomAlt || alt || fallbackAlt || '高清原图';

  const goPrev = React.useCallback(() => {
    if (total <= 1) return;
    setActualSize(false);
    setCurrentIndex((prev) => (prev - 1 + total) % total);
  }, [total]);

  const goNext = React.useCallback(() => {
    if (total <= 1) return;
    setActualSize(false);
    setCurrentIndex((prev) => (prev + 1) % total);
  }, [total]);

  React.useEffect(() => {
    if (!open || total <= 1) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        goPrev();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        goNext();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, total, goPrev, goNext]);

  if (!activeSrc) {
    return null;
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        hideClose
        data-testid="image-lightbox-dialog"
        onClick={(e) => e.stopPropagation()}
        onCloseAutoFocus={(e) => {
          if (returnFocusRef?.current) {
            e.preventDefault();
            returnFocusRef.current.focus();
          }
        }}
        className="w-[calc(100vw-1.5rem)] max-w-5xl max-h-[92vh] overflow-hidden rounded-2xl border border-white/15 bg-black/95 p-0 text-white shadow-2xl"
      >
        <DialogTitle className="sr-only">
          {activeAltAttr ? `图片预览：${activeAltAttr}` : '图片预览'}
        </DialogTitle>
        <DialogDescription className="sr-only">
          查看高清原图，可切换适应屏幕与原始尺寸
          {total > 1 ? '，按左右方向键切换图片' : ''}
          ，或按 Escape 键关闭。
        </DialogDescription>

        {/* Top Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-black/80 px-4 py-2.5 backdrop-blur-sm">
          <div className="flex items-center gap-2">
            {total > 1 && (
              <span
                data-testid="lightbox-counter"
                className="inline-flex items-center rounded-full border border-white/20 bg-white/10 px-2.5 py-1 text-xs font-semibold tabular-nums text-white"
              >
                {currentIndex + 1} / {total}
              </span>
            )}

            <button
              type="button"
              data-testid="lightbox-zoom-toggle"
              onClick={() => setActualSize((prev) => !prev)}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-white/20 focus:outline-none focus:ring-2 focus:ring-white/60"
            >
              {actualSize ? (
                <>
                  <Minimize2 className="h-3.5 w-3.5" />
                  <span>适应屏幕</span>
                </>
              ) : (
                <>
                  <Maximize2 className="h-3.5 w-3.5" />
                  <span>原始尺寸</span>
                </>
              )}
            </button>

            <a
              href={activeSrc}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-white/20 focus:outline-none focus:ring-2 focus:ring-white/60"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span>新标签页打开</span>
            </a>
          </div>

          <button
            type="button"
            aria-label="关闭图片预览"
            data-testid="lightbox-close-button"
            onClick={() => onOpenChange(false)}
            className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/20 bg-white/10 text-white transition-colors hover:bg-white/25 focus:outline-none focus:ring-2 focus:ring-white/60"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Image Viewport */}
        <div className="relative">
          {total > 1 && (
            <>
              <button
                type="button"
                aria-label="上一张图片"
                data-testid="lightbox-prev-button"
                onClick={goPrev}
                className="absolute left-3 top-1/2 z-20 inline-flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-white/20 bg-black/70 text-white backdrop-blur-sm transition-colors hover:bg-black/90 focus:outline-none focus:ring-2 focus:ring-white/60"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
              <button
                type="button"
                aria-label="下一张图片"
                data-testid="lightbox-next-button"
                onClick={goNext}
                className="absolute right-3 top-1/2 z-20 inline-flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-white/20 bg-black/70 text-white backdrop-blur-sm transition-colors hover:bg-black/90 focus:outline-none focus:ring-2 focus:ring-white/60"
              >
                <ChevronRight className="h-5 w-5" />
              </button>
            </>
          )}

          <div
            className={cn(
              'flex min-h-[240px] w-full bg-black/95',
              activeCustomAlt
                ? 'max-h-[calc(92vh-124px)]'
                : 'max-h-[calc(92vh-54px)]',
              actualSize
                ? 'items-start justify-start overflow-auto p-4'
                : 'items-center justify-center overflow-hidden p-3 sm:p-5',
            )}
          >
            <button
              type="button"
              aria-label={actualSize ? '切换为适应屏幕' : '切换为原始尺寸'}
              onClick={() => setActualSize((prev) => !prev)}
              className={cn(
                'rounded-lg focus:outline-none focus:ring-2 focus:ring-white/60',
                actualSize ? 'cursor-zoom-out' : 'cursor-zoom-in',
              )}
            >
              <img
                src={activeSrc}
                alt={activeAltAttr}
                data-testid="lightbox-image"
                data-zoom-mode={actualSize ? 'actual' : 'fit'}
                className={cn(
                  'block select-none rounded-lg transition-all',
                  actualSize
                    ? 'h-auto w-auto max-w-none max-h-none'
                    : activeCustomAlt
                      ? 'max-h-[calc(92vh-164px)] max-w-full object-contain'
                      : 'max-h-[calc(92vh-94px)] max-w-full object-contain',
                )}
              />
            </button>
          </div>
        </div>

        {/* Bottom Alt Caption */}
        {activeCustomAlt && (
          <div
            data-testid="lightbox-alt-text"
            className="max-h-28 overflow-y-auto border-t border-white/15 bg-black/90 px-4 py-3 text-xs leading-relaxed text-white/90"
          >
            <span className="mr-2 inline-flex items-center rounded bg-white/20 px-1.5 py-0.5 text-[10px] font-bold tracking-wider text-white">
              ALT
            </span>
            <span className="whitespace-pre-wrap break-words">
              {activeCustomAlt}
            </span>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
