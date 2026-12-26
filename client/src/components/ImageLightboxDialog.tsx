import {
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  ImageOff,
  Loader2,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCw,
  X,
} from 'lucide-react';
import * as React from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  useAccessibilityPreferences,
  useEffectiveReduceMotion,
} from '@/lib/accessibilityPreferences';
import type { PostImageItem } from '@/lib/api';
import {
  drawGifFirstFrameToCanvas,
  useIsGifImage,
  useIsomorphicLayoutEffect,
} from '@/lib/gifMedia';
import { buildRetryImageUrl } from '@/lib/media';
import { cn } from '@/lib/utils';

type LightboxImageStatus = 'loading' | 'loaded' | 'error';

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
  const [loadStatus, setLoadStatus] =
    React.useState<LightboxImageStatus>('loading');
  const [retryCounts, setRetryCounts] = React.useState<Record<number, number>>(
    {},
  );
  const accessibilityPrefs = useAccessibilityPreferences();
  const effectiveReduceMotion = useEffectiveReduceMotion();
  const defaultGifAutoplay =
    accessibilityPrefs.autoplayGifs && !effectiveReduceMotion;
  const [manualPlaying, setManualPlaying] = React.useState<boolean | null>(
    null,
  );
  const [canvasReady, setCanvasReady] = React.useState(false);
  const [canvasFallback, setCanvasFallback] = React.useState(false);
  const imgRef = React.useRef<HTMLImageElement | null>(null);
  const canvasRef = React.useRef<HTMLCanvasElement | null>(null);

  React.useEffect(() => {
    if (open) {
      const clamped = Math.max(
        0,
        Math.min(initialIndex, Math.max(0, normalizedImages.length - 1)),
      );
      setCurrentIndex(clamped);
      setActualSize(false);
      setRetryCounts({});
    } else {
      setActualSize(false);
    }
  }, [open, initialIndex, normalizedImages.length]);

  const total = normalizedImages.length;
  const activeImage = normalizedImages[currentIndex] ?? normalizedImages[0];
  const activeSrc = activeImage?.url ?? src;
  const activeCustomAlt = activeImage?.alt?.trim() ?? '';
  const activeAltAttr = activeCustomAlt || alt || fallbackAlt || '高清原图';
  const activeRetryCount = retryCounts[currentIndex] ?? 0;
  const effectiveSrc = buildRetryImageUrl(activeSrc, activeRetryCount);
  const isActiveGif = useIsGifImage(
    activeSrc,
    open && loadStatus !== 'error' && Boolean(activeSrc),
  );
  const isPlaying = manualPlaying ?? defaultGifAutoplay;
  const shouldPauseGif = isActiveGif && !isPlaying && !canvasFallback;

  React.useEffect(() => {
    if (!open || !activeSrc) return;
    void effectiveSrc;
    void currentIndex;
    setLoadStatus('loading');
    setManualPlaying(null);
    setCanvasReady(false);
    setCanvasFallback(false);
  }, [open, activeSrc, effectiveSrc, currentIndex]);

  React.useEffect(() => {
    void defaultGifAutoplay;
    setManualPlaying(null);
  }, [defaultGifAutoplay]);

  useIsomorphicLayoutEffect(() => {
    if (!open || !shouldPauseGif || loadStatus !== 'loaded') {
      setCanvasReady(false);
      return;
    }
    const result = drawGifFirstFrameToCanvas(imgRef.current, canvasRef.current);
    if (result.ok) {
      setCanvasReady(true);
    } else if (result.securityError) {
      setCanvasReady(false);
      setCanvasFallback(true);
    } else {
      setCanvasReady(false);
    }
  }, [open, shouldPauseGif, loadStatus, effectiveSrc]);

  const showStaticCanvas =
    shouldPauseGif && loadStatus === 'loaded' && canvasReady;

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

  const handleRetryCurrent = React.useCallback(() => {
    setLoadStatus('loading');
    setRetryCounts((prev) => ({
      ...prev,
      [currentIndex]: (prev[currentIndex] ?? 0) + 1,
    }));
  }, [currentIndex]);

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
        className="w-[calc(100vw-1.5rem)] max-w-5xl max-h-dvh-92 overflow-hidden rounded-2xl border border-white/15 bg-black/95 p-0 text-white shadow-2xl"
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
              disabled={loadStatus === 'error'}
              onClick={() => setActualSize((prev) => !prev)}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-white/20 focus:outline-none focus:ring-2 focus:ring-white/60 disabled:cursor-not-allowed disabled:opacity-45"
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
              data-testid="lightbox-open-new-tab"
              className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-white/20 focus:outline-none focus:ring-2 focus:ring-white/60"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span>新标签页打开</span>
            </a>

            {isActiveGif &&
              loadStatus !== 'error' &&
              (canvasFallback ? (
                <span
                  data-testid="lightbox-gif-badge"
                  className="inline-flex items-center rounded-full border border-white/20 bg-white/10 px-2.5 py-1 text-xs font-semibold tracking-wider text-white"
                >
                  GIF
                </span>
              ) : (
                <button
                  type="button"
                  data-testid="lightbox-gif-toggle"
                  aria-pressed={isPlaying}
                  aria-label={isPlaying ? '暂停 GIF 动图' : '播放 GIF 动图'}
                  onClick={(e) => {
                    e.stopPropagation();
                    setManualPlaying(!isPlaying);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-white/20 focus:outline-none focus:ring-2 focus:ring-white/60"
                >
                  {isPlaying ? (
                    <>
                      <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>暂停 GIF</span>
                    </>
                  ) : (
                    <>
                      <Play
                        className="h-3.5 w-3.5 fill-current"
                        aria-hidden="true"
                      />
                      <span>播放 GIF</span>
                    </>
                  )}
                </button>
              ))}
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
              'relative flex min-h-[280px] w-full bg-black/95',
              activeCustomAlt
                ? 'lightbox-stage-alt-max-h'
                : 'lightbox-stage-max-h',
              actualSize && loadStatus === 'loaded'
                ? 'items-start justify-start overflow-auto p-4'
                : 'items-center justify-center overflow-hidden p-3 sm:p-5',
            )}
          >
            {loadStatus === 'loading' && (
              <div
                role="status"
                aria-live="polite"
                data-testid="lightbox-loading"
                className="pointer-events-none absolute inset-0 z-10 flex flex-col items-center justify-center gap-2.5 text-white/85"
              >
                <Loader2
                  className="h-7 w-7 animate-spin text-white/90"
                  aria-hidden="true"
                />
                <span className="text-xs font-medium tracking-wide text-white/80">
                  正在加载原图...
                </span>
              </div>
            )}

            {loadStatus === 'error' ? (
              <div
                role="alert"
                data-testid="lightbox-error"
                className="flex max-w-md flex-col items-center justify-center gap-3 rounded-2xl border border-white/15 bg-white/5 px-6 py-7 text-center"
              >
                <span className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-white/10 text-white/85">
                  <ImageOff className="h-6 w-6" aria-hidden="true" />
                </span>
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-white">
                    原图加载失败
                  </p>
                  <p className="text-xs text-white/70">
                    网络波动或图片地址暂时不可用，请重试或在新标签页打开。
                  </p>
                </div>
                {activeAltAttr && (
                  <p
                    data-testid="lightbox-error-alt"
                    className="max-h-24 w-full overflow-y-auto rounded-lg border border-white/10 bg-black/40 px-3 py-2 text-xs leading-relaxed text-white/85"
                  >
                    {activeAltAttr}
                  </p>
                )}
                <div className="mt-1 flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    data-testid="lightbox-retry-button"
                    aria-label="重试加载当前图片"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleRetryCurrent();
                    }}
                    className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-1.5 text-xs font-semibold text-black transition-colors hover:bg-white/90 focus:outline-none focus:ring-2 focus:ring-white/80"
                  >
                    <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>重新加载</span>
                  </button>
                  <a
                    href={activeSrc}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => e.stopPropagation()}
                    className="inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-white/10 px-4 py-1.5 text-xs font-medium text-white transition-colors hover:bg-white/20 focus:outline-none focus:ring-2 focus:ring-white/60"
                  >
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>新标签页打开</span>
                  </a>
                </div>
              </div>
            ) : (
              <button
                type="button"
                aria-label={actualSize ? '切换为适应屏幕' : '切换为原始尺寸'}
                onClick={() => setActualSize((prev) => !prev)}
                className={cn(
                  'relative rounded-lg focus:outline-none focus:ring-2 focus:ring-white/60',
                  actualSize ? 'cursor-zoom-out' : 'cursor-zoom-in',
                )}
              >
                <img
                  key={`${currentIndex}-${effectiveSrc}`}
                  ref={(el) => {
                    imgRef.current = el;
                    if (
                      el?.complete &&
                      el.naturalWidth > 0 &&
                      loadStatus === 'loading'
                    ) {
                      setLoadStatus('loaded');
                    }
                  }}
                  src={effectiveSrc}
                  alt={activeAltAttr}
                  referrerPolicy="no-referrer"
                  data-testid="lightbox-image"
                  data-zoom-mode={actualSize ? 'actual' : 'fit'}
                  onLoad={() => setLoadStatus('loaded')}
                  onError={() => setLoadStatus('error')}
                  className={cn(
                    'block select-none rounded-lg transition-opacity duration-200',
                    loadStatus === 'loaded' ? 'opacity-100' : 'opacity-0',
                    showStaticCanvas && 'hidden',
                    actualSize
                      ? 'h-auto w-auto max-w-none max-h-none'
                      : activeCustomAlt
                        ? 'lightbox-img-alt-max-h max-w-full object-contain'
                        : 'lightbox-img-max-h max-w-full object-contain',
                  )}
                />
                {shouldPauseGif && loadStatus === 'loaded' && (
                  <canvas
                    ref={canvasRef}
                    role="img"
                    aria-label={activeAltAttr}
                    data-testid="lightbox-gif-static-canvas"
                    className={cn(
                      'block select-none rounded-lg transition-opacity duration-200',
                      showStaticCanvas
                        ? 'opacity-100'
                        : 'pointer-events-none absolute inset-0 opacity-0',
                      actualSize
                        ? 'h-auto w-auto max-w-none max-h-none'
                        : activeCustomAlt
                          ? 'lightbox-img-alt-max-h max-w-full object-contain'
                          : 'lightbox-img-max-h max-w-full object-contain',
                    )}
                  />
                )}
              </button>
            )}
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
