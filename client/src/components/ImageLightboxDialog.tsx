import { ExternalLink, Maximize2, Minimize2, X } from 'lucide-react';
import * as React from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog';
import { cn } from '@/lib/utils';

export interface ImageLightboxDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  src: string;
  alt: string;
  returnFocusRef?: React.MutableRefObject<HTMLElement | null>;
}

export function ImageLightboxDialog({
  open,
  onOpenChange,
  src,
  alt,
  returnFocusRef,
}: ImageLightboxDialogProps) {
  const [actualSize, setActualSize] = React.useState(false);

  React.useEffect(() => {
    if (!open) {
      setActualSize(false);
    }
  }, [open]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        hideClose
        data-testid="image-lightbox-dialog"
        onCloseAutoFocus={(e) => {
          if (returnFocusRef?.current) {
            e.preventDefault();
            returnFocusRef.current.focus();
          }
        }}
        className="w-[calc(100vw-1.5rem)] max-w-5xl max-h-[92vh] overflow-hidden rounded-2xl border border-white/15 bg-black/95 p-0 text-white shadow-2xl"
      >
        <DialogTitle className="sr-only">
          {alt ? `图片预览：${alt}` : '图片预览'}
        </DialogTitle>
        <DialogDescription className="sr-only">
          查看高清原图，可切换适应屏幕与原始尺寸，或按 Escape 键关闭。
        </DialogDescription>

        {/* Top Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-black/80 px-4 py-2.5 backdrop-blur-sm">
          <div className="flex items-center gap-2">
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
              href={src}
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
        <div
          className={cn(
            'flex max-h-[calc(92vh-54px)] w-full bg-black/95',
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
              'focus:outline-none focus:ring-2 focus:ring-white/60 rounded-lg',
              actualSize ? 'cursor-zoom-out' : 'cursor-zoom-in',
            )}
          >
            <img
              src={src}
              alt={alt || '高清原图'}
              data-testid="lightbox-image"
              data-zoom-mode={actualSize ? 'actual' : 'fit'}
              className={cn(
                'block select-none rounded-lg transition-all',
                actualSize
                  ? 'h-auto w-auto max-w-none max-h-none'
                  : 'max-h-[calc(92vh-94px)] max-w-full object-contain',
              )}
            />
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
