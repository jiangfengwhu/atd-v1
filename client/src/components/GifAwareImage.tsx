import * as React from 'react';
import {
  useAccessibilityPreferences,
  useEffectiveReduceMotion,
} from '@/lib/accessibilityPreferences';
import {
  drawGifFirstFrameToCanvas,
  getCachedGifDetection,
  isGifUrlByPattern,
  useIsGifImage,
  useIsomorphicLayoutEffect,
} from '@/lib/gifMedia';
import { cn } from '@/lib/utils';

export interface GifAwareImageProps {
  src: string;
  alt: string;
  className?: string;
  canvasClassName?: string;
  style?: React.CSSProperties;
  isBlurred?: boolean;
  blurClassName?: string;
  showGifBadge?: boolean;
  gifBadgeTestId?: string;
  gifBadgeClassName?: string;
  playingOverride?: boolean | null;
  onLoad?: React.ReactEventHandler<HTMLImageElement>;
  onError?: React.ReactEventHandler<HTMLImageElement>;
  loading?: 'eager' | 'lazy';
  decoding?: 'async' | 'sync' | 'auto';
  referrerPolicy?: React.HTMLAttributeReferrerPolicy;
  testId?: string;
}

export const GifAwareImage = React.memo(function GifAwareImage({
  src,
  alt,
  className,
  canvasClassName,
  style,
  isBlurred = false,
  blurClassName = 'scale-110 blur-xl',
  showGifBadge = false,
  gifBadgeTestId = 'gif-badge',
  gifBadgeClassName,
  playingOverride,
  onLoad,
  onError,
  loading = 'lazy',
  decoding = 'async',
  referrerPolicy = 'no-referrer',
  testId = 'gif-static-canvas',
}: GifAwareImageProps) {
  const accessibilityPrefs = useAccessibilityPreferences();
  const effectiveReduceMotion = useEffectiveReduceMotion();
  const defaultGifAutoplay =
    accessibilityPrefs.autoplayGifs && !effectiveReduceMotion;

  const isPlaying = playingOverride ?? defaultGifAutoplay;
  const [isLoaded, setIsLoaded] = React.useState(false);
  const [canvasReady, setCanvasReady] = React.useState(false);
  const [canvasFallback, setCanvasFallback] = React.useState(false);
  const imgRef = React.useRef<HTMLImageElement | null>(null);
  const canvasRef = React.useRef<HTMLCanvasElement | null>(null);

  const shouldDetectGif =
    !isPlaying &&
    (isGifUrlByPattern(src) ||
      getCachedGifDetection(src) !== undefined ||
      isLoaded);
  const isGif = useIsGifImage(src, shouldDetectGif);

  useIsomorphicLayoutEffect(() => {
    void src;
    const el = imgRef.current;
    const alreadyLoaded = Boolean(el?.complete && el.naturalWidth > 0);
    setIsLoaded(alreadyLoaded);
    setCanvasReady(false);
    setCanvasFallback(false);
  }, [src]);

  const shouldPauseGif = isGif && !isPlaying && !canvasFallback;

  useIsomorphicLayoutEffect(() => {
    if (!shouldPauseGif || !isLoaded) {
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
  }, [shouldPauseGif, isLoaded, src]);

  const showStaticCanvas = shouldPauseGif && isLoaded && canvasReady;
  const appliedBlurClass = isBlurred ? blurClassName : undefined;
  const showPausedBadge = showGifBadge && isGif && !isPlaying && !isBlurred;

  return (
    <>
      <img
        ref={imgRef}
        src={src}
        alt={alt}
        loading={loading}
        decoding={decoding}
        referrerPolicy={referrerPolicy}
        style={style}
        onLoad={(event) => {
          setIsLoaded(true);
          onLoad?.(event);
        }}
        onError={(event) => {
          setIsLoaded(false);
          setCanvasReady(false);
          onError?.(event);
        }}
        className={cn(
          className,
          appliedBlurClass,
          showStaticCanvas && 'hidden',
        )}
      />
      {shouldPauseGif && isLoaded && (
        <canvas
          ref={canvasRef}
          role="img"
          aria-label={alt}
          data-testid={testId}
          style={style}
          className={cn(
            canvasClassName ?? className,
            appliedBlurClass,
            showStaticCanvas
              ? 'opacity-100'
              : 'pointer-events-none absolute inset-0 opacity-0',
          )}
        />
      )}
      {showPausedBadge && (
        <span
          data-testid={gifBadgeTestId}
          aria-hidden="true"
          className={cn(
            'pointer-events-none absolute z-10 inline-flex items-center rounded bg-black/80 px-1.5 py-0.5 text-[10px] font-bold tracking-wider text-white shadow-sm backdrop-blur-sm',
            gifBadgeClassName,
          )}
        >
          GIF
        </span>
      )}
    </>
  );
});
