import {
  formatPostSelfLabelsText,
  hasMediaSensitiveSelfLabel,
  type LabelPreferences,
  type MediaDisplayMode,
  type PostSelfLabel,
  resolvePostLabelDisplay,
  shouldBlurMediaWithSelfLabels,
} from '@shared/display-preferences';
import {
  imageFocusToObjectPosition,
  normalizeImageFocus,
} from '@shared/image-focus';
import {
  Eye,
  EyeOff,
  ImageOff,
  Pause,
  Play,
  RotateCw,
  X,
  ZoomIn,
} from 'lucide-react';
import * as React from 'react';
import { LazyDialogBoundary } from '@/components/LazyBoundaries';
import { useDismissOnOutsideClickOrEscape } from '@/hooks/useDismissOnOutsideClickOrEscape';
import { useDefaultGifAutoplay } from '@/lib/accessibilityPreferences';
import type { PostImageItem } from '@/lib/api';
import {
  useLabelPreferences,
  useMediaDisplayMode,
} from '@/lib/displayPreferences';
import {
  drawGifFirstFrameToCanvas,
  getCachedGifDetection,
  isGifUrlByPattern,
  useIsGifImage,
  useIsomorphicLayoutEffect,
} from '@/lib/gifMedia';
import { buildRetryImageUrl } from '@/lib/media';
import { getPerfHook } from '@/lib/perfHook';
import { cn } from '@/lib/utils';

const ImageLightboxDialog = React.lazy(() =>
  import('@/components/ImageLightboxDialog').then((m) => ({
    default: m.ImageLightboxDialog,
  })),
);

export function normalizePostImages(post: {
  images?: PostImageItem[];
  imageUrl?: string;
}): PostImageItem[] {
  if (Array.isArray(post.images) && post.images.length > 0) {
    return post.images
      .filter((img) => Boolean(img?.url?.trim()))
      .slice(0, 4)
      .map((img) => {
        const focus = normalizeImageFocus(img.focus);
        return {
          url: img.url.trim(),
          alt: (img.alt ?? '').trim(),
          ...(focus ? { focus } : {}),
        };
      });
  }
  const fallback = (post.imageUrl ?? '').trim();
  if (fallback) {
    return [{ url: fallback, alt: '' }];
  }
  return [];
}

interface PostImageTileProps {
  img: PostImageItem;
  index: number;
  count: number;
  fallbackAlt: string;
  tileClassName: string;
  imgClassName: string;
  isSingleDetail: boolean;
  isBlurred: boolean;
  isFailed: boolean;
  isLoaded: boolean;
  isPriorityImage: boolean;
  effectiveSrc: string;
  retryCount: number;
  defaultGifAutoplay: boolean;
  isAltOpen: boolean;
  altPopoverRef: React.MutableRefObject<HTMLDivElement | null>;
  altTriggerRef: React.MutableRefObject<HTMLButtonElement | null>;
  onOpenLightbox: (index: number, triggerEl: HTMLButtonElement | null) => void;
  onImageLoad: (index: number) => void;
  onImageError: (index: number) => void;
  onRetryImage: (index: number) => void;
  onToggleAlt: (index: number, triggerEl: HTMLButtonElement | null) => void;
  onCloseAlt: () => void;
}

const PostImageTile = React.memo(function PostImageTile({
  img,
  index,
  count,
  fallbackAlt,
  tileClassName,
  imgClassName,
  isSingleDetail,
  isBlurred,
  isFailed,
  isLoaded,
  isPriorityImage,
  effectiveSrc,
  retryCount,
  defaultGifAutoplay,
  isAltOpen,
  altPopoverRef,
  altTriggerRef,
  onOpenLightbox,
  onImageLoad,
  onImageError,
  onRetryImage,
  onToggleAlt,
  onCloseAlt,
}: PostImageTileProps) {
  const customAlt = img.alt.trim();
  const altAttr = customAlt || fallbackAlt || '动态配图';
  const shouldDetectGif =
    !isFailed &&
    (isGifUrlByPattern(img.url) ||
      getCachedGifDetection(img.url) !== undefined ||
      isLoaded);
  const isGif = useIsGifImage(img.url, shouldDetectGif);
  const [manualPlaying, setManualPlaying] = React.useState<boolean | null>(
    null,
  );
  const [canvasReady, setCanvasReady] = React.useState(false);
  const [canvasFallback, setCanvasFallback] = React.useState(false);
  const imgRef = React.useRef<HTMLImageElement | null>(null);
  const canvasRef = React.useRef<HTMLCanvasElement | null>(null);

  React.useEffect(() => {
    void effectiveSrc;
    setManualPlaying(null);
    setCanvasReady(false);
    setCanvasFallback(false);
  }, [effectiveSrc]);

  React.useEffect(() => {
    void defaultGifAutoplay;
    setManualPlaying(null);
    setCanvasFallback(false);
  }, [defaultGifAutoplay]);

  const isPlaying = manualPlaying ?? defaultGifAutoplay;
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
  }, [shouldPauseGif, isLoaded, effectiveSrc]);

  const showStaticCanvas = shouldPauseGif && isLoaded && canvasReady;
  const focusStyle = isSingleDetail
    ? undefined
    : { objectPosition: imageFocusToObjectPosition(img.focus) };

  return (
    <div
      className={cn('relative overflow-hidden bg-surface-muted', tileClassName)}
    >
      {isFailed ? (
        <div
          role="status"
          aria-live="polite"
          data-testid="post-image-error-tile"
          data-image-index={index}
          onClick={(e) => e.stopPropagation()}
          onKeyDown={(e) => e.stopPropagation()}
          className="flex h-full w-full flex-col items-center justify-center gap-1.5 bg-surface-subtle/95 p-3 text-center text-ink-muted"
        >
          <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-surface-muted text-ink-muted ring-1 ring-line-subtle">
            <ImageOff className="h-4 w-4" aria-hidden="true" />
          </span>
          <p className="text-xs font-medium text-ink-secondary">图片加载失败</p>
          {(customAlt || fallbackAlt) && (
            <p
              data-testid="post-image-error-alt"
              className="line-clamp-2 max-w-[90%] break-words text-[11px] leading-snug text-ink-muted"
            >
              {customAlt || fallbackAlt}
            </p>
          )}
          <button
            type="button"
            data-testid="post-image-retry-button"
            aria-label={`重试加载第 ${index + 1} 张图片`}
            onClick={(e) => {
              e.stopPropagation();
              onRetryImage(index);
            }}
            className="mt-0.5 inline-flex items-center gap-1 rounded-full border border-line-subtle bg-surface px-2.5 py-1 text-xs font-medium text-ink-primary shadow-sm transition-colors hover:border-accent/50 hover:bg-accent-soft/50 hover:text-accent-text focus:outline-none focus:ring-2 focus:ring-accent"
          >
            <RotateCw className="h-3 w-3" aria-hidden="true" />
            <span>重试</span>
          </button>
        </div>
      ) : (
        <>
          <button
            type="button"
            tabIndex={isBlurred ? -1 : undefined}
            aria-hidden={isBlurred || undefined}
            data-testid={
              index === 0
                ? 'post-image-lightbox-trigger'
                : `post-image-lightbox-trigger-${index}`
            }
            aria-label={
              count > 1
                ? `放大查看第 ${index + 1} 张配图（共 ${count} 张）`
                : '放大查看配图'
            }
            onClick={(e) => {
              e.stopPropagation();
              if (isBlurred) return;
              onOpenLightbox(index, e.currentTarget);
            }}
            className={cn(
              'group/img relative block h-full w-full text-left focus:outline-none focus:ring-2 focus:ring-accent focus:ring-inset',
              isBlurred ? 'pointer-events-none' : 'cursor-zoom-in',
              isSingleDetail && isLoaded && 'bg-black/95',
            )}
          >
            {!isLoaded && (
              <div
                aria-hidden="true"
                data-testid="post-image-skeleton"
                className="pointer-events-none absolute inset-0 z-0 animate-pulse bg-surface-muted"
              />
            )}
            <img
              key={`${img.url}-${index}-${retryCount}`}
              ref={(el) => {
                imgRef.current = el;
                if (el?.complete && el.naturalWidth > 0 && !isLoaded) {
                  onImageLoad(index);
                }
              }}
              src={effectiveSrc}
              alt={altAttr}
              loading={isPriorityImage ? 'eager' : 'lazy'}
              decoding="async"
              {...(isPriorityImage
                ? ({ fetchpriority: 'high' } as Record<string, string>)
                : {})}
              referrerPolicy="no-referrer"
              onLoad={() => onImageLoad(index)}
              onError={() => onImageError(index)}
              style={focusStyle}
              className={cn(
                'relative block transition-all duration-200',
                isBlurred
                  ? 'scale-105 blur-2xl'
                  : 'group-hover/img:scale-[1.01]',
                isLoaded || isPriorityImage ? 'opacity-100' : 'opacity-0',
                showStaticCanvas && 'hidden',
                imgClassName,
              )}
            />
            {shouldPauseGif && isLoaded && (
              <canvas
                ref={canvasRef}
                role="img"
                aria-label={altAttr}
                data-testid="gif-static-canvas"
                style={focusStyle}
                className={cn(
                  'block transition-all duration-200',
                  isBlurred
                    ? 'scale-105 blur-2xl'
                    : 'group-hover/img:scale-[1.01]',
                  showStaticCanvas
                    ? 'opacity-100'
                    : 'pointer-events-none absolute inset-0 opacity-0',
                  imgClassName,
                )}
              />
            )}
            {isSingleDetail && isLoaded && !isBlurred && (
              <span className="pointer-events-none absolute bottom-3 right-3 inline-flex items-center gap-1.5 rounded-full bg-black/75 px-3 py-1.5 text-xs font-medium text-white backdrop-blur-sm transition-colors group-hover/img:bg-black/90">
                <ZoomIn className="h-3.5 w-3.5" />
                <span>点击放大查看</span>
              </span>
            )}
          </button>

          {isGif && !isBlurred && (
            <div className="absolute left-2 top-2 z-10">
              {canvasFallback ? (
                <span
                  data-testid="gif-badge"
                  className="inline-flex items-center gap-1 rounded-md bg-black/80 px-1.5 py-0.5 text-[11px] font-bold tracking-wider text-white shadow-sm backdrop-blur-sm"
                >
                  GIF
                </span>
              ) : (
                <button
                  type="button"
                  data-testid="gif-play-toggle"
                  aria-pressed={isPlaying}
                  aria-label={isPlaying ? '暂停 GIF 动图' : '播放 GIF 动图'}
                  onClick={(e) => {
                    e.stopPropagation();
                    setManualPlaying(!isPlaying);
                  }}
                  onKeyDown={(e) => {
                    e.stopPropagation();
                  }}
                  className="inline-flex items-center gap-1 rounded-md bg-black/80 px-1.5 py-0.5 text-[11px] font-bold tracking-wider text-white shadow-sm backdrop-blur-sm transition hover:bg-black focus:outline-none focus:ring-2 focus:ring-white/80"
                >
                  {isPlaying ? (
                    <Pause className="h-3 w-3" aria-hidden="true" />
                  ) : (
                    <Play className="h-3 w-3 fill-current" aria-hidden="true" />
                  )}
                  <span>GIF</span>
                </button>
              )}
            </div>
          )}

          {customAlt && !isBlurred && (
            <div className="absolute bottom-2 left-2 z-10">
              <button
                type="button"
                data-testid="image-alt-badge"
                aria-label={`查看第 ${index + 1} 张图片的替代文本`}
                aria-expanded={isAltOpen}
                onClick={(e) => {
                  e.stopPropagation();
                  altTriggerRef.current = e.currentTarget;
                  onToggleAlt(index, e.currentTarget);
                }}
                className="inline-flex items-center rounded-md bg-black/80 px-1.5 py-0.5 text-[11px] font-bold tracking-wider text-white shadow-sm backdrop-blur-sm transition hover:bg-black focus:outline-none focus:ring-2 focus:ring-white/80"
              >
                ALT
              </button>
            </div>
          )}

          {customAlt && isAltOpen && !isBlurred && (
            <div
              ref={altPopoverRef}
              role="dialog"
              aria-label="图片替代文本"
              data-testid="image-alt-popover"
              onClick={(e) => e.stopPropagation()}
              onKeyDown={(e) => e.stopPropagation()}
              className="absolute inset-x-2 bottom-9 z-20 max-h-40 overflow-y-auto rounded-xl border border-white/15 bg-black/90 p-3 text-xs leading-relaxed text-white shadow-xl backdrop-blur-md"
            >
              <div className="mb-1 flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold tracking-wider text-white/75">
                  图片描述 (ALT)
                </span>
                <button
                  type="button"
                  aria-label="关闭图片描述"
                  onClick={(e) => {
                    e.stopPropagation();
                    onCloseAlt();
                  }}
                  className="rounded-full p-0.5 text-white/75 transition hover:bg-white/15 hover:text-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
              <p className="whitespace-pre-wrap break-words text-white/95">
                {customAlt}
              </p>
            </div>
          )}
        </>
      )}
    </div>
  );
});

export interface PostImagesGridProps {
  images: PostImageItem[];
  fallbackAlt: string;
  variant: 'card' | 'detail' | 'compact';
  className?: string;
  isSensitive?: boolean;
  selfLabels?: readonly PostSelfLabel[];
  mediaDisplayMode?: MediaDisplayMode;
  labelPreferences?: LabelPreferences;
  isPriorityLcp?: boolean;
  onAllImagesError?: () => void;
}

export const PostImagesGrid = React.memo(function PostImagesGrid({
  images,
  fallbackAlt,
  variant,
  className,
  isSensitive = false,
  selfLabels,
  mediaDisplayMode,
  labelPreferences,
  isPriorityLcp = false,
  onAllImagesError,
}: PostImagesGridProps) {
  getPerfHook()?.onPostImagesGridRender?.();
  const subscribedMediaDisplayMode = useMediaDisplayMode();
  const subscribedLabelPreferences = useLabelPreferences();
  const defaultGifAutoplay = useDefaultGifAutoplay();
  const effectiveMediaDisplayMode =
    mediaDisplayMode ?? subscribedMediaDisplayMode;
  const effectiveLabelPreferences =
    labelPreferences ?? subscribedLabelPreferences;
  const labelDisplay = resolvePostLabelDisplay(
    selfLabels,
    effectiveLabelPreferences,
  );
  const defaultBlurred = shouldBlurMediaWithSelfLabels({
    isSensitive: Boolean(isSensitive),
    selfLabels,
    mediaDisplayMode: effectiveMediaDisplayMode,
    labelPreferences: effectiveLabelPreferences,
  });
  const imagesKey = React.useMemo(
    () => images.map((img) => img.url).join('|'),
    [images],
  );
  const [failedIndices, setFailedIndices] = React.useState<Set<number>>(
    () => new Set(),
  );
  const [loadedIndices, setLoadedIndices] = React.useState<Set<number>>(
    () => new Set(),
  );
  const [retryCounts, setRetryCounts] = React.useState<Record<number, number>>(
    {},
  );
  const [lightboxOpen, setLightboxOpen] = React.useState(false);
  const [lightboxIndex, setLightboxIndex] = React.useState(0);
  const [activeAltIndex, setActiveAltIndex] = React.useState<number | null>(
    null,
  );
  const [blurOverride, setBlurOverride] = React.useState<{
    key: string;
    blurred: boolean;
  } | null>(null);
  const activeTriggerRef = React.useRef<HTMLElement | null>(null);
  const wasLightboxOpenRef = React.useRef(false);
  const altPopoverRef = React.useRef<HTMLDivElement | null>(null);
  const altTriggerRef = React.useRef<HTMLButtonElement | null>(null);
  const onAllImagesErrorRef = React.useRef(onAllImagesError);
  onAllImagesErrorRef.current = onAllImagesError;

  React.useEffect(() => {
    void defaultBlurred;
    setBlurOverride(null);
  }, [defaultBlurred]);

  const isBlurred =
    blurOverride?.key === imagesKey ? blurOverride.blurred : defaultBlurred;
  const hasMediaSelfLabels = hasMediaSensitiveSelfLabel(selfLabels);
  const mediaLabelBlurActive =
    hasMediaSelfLabels &&
    (labelDisplay.mediaAction === 'warn' ||
      labelDisplay.mediaAction === 'hide');
  const mediaLabelText = mediaLabelBlurActive
    ? formatPostSelfLabelsText(
        labelDisplay.mediaAction === 'hide'
          ? labelDisplay.mediaHiddenLabels
          : labelDisplay.mediaWarnedLabels,
      )
    : '';
  const isHiddenByPreferenceOnly =
    !isSensitive && !mediaLabelBlurActive && defaultBlurred;
  const hideReason = mediaLabelBlurActive
    ? 'self_label'
    : isHiddenByPreferenceOnly
      ? 'hide_all_preference'
      : 'sensitive';

  // Reset per-image error/load/retry/alt state whenever the images list changes
  React.useEffect(() => {
    void imagesKey;
    setFailedIndices(new Set());
    setLoadedIndices(new Set());
    setRetryCounts({});
    setActiveAltIndex(null);
    setLightboxOpen(false);
    setBlurOverride(null);
  }, [imagesKey]);

  React.useEffect(() => {
    if (images.length > 0 && failedIndices.size >= images.length) {
      onAllImagesErrorRef.current?.();
    }
  }, [images.length, failedIndices.size]);

  const closeAltPopover = React.useCallback(() => {
    setActiveAltIndex(null);
  }, []);

  const handleToggleAlt = React.useCallback(
    (index: number, triggerEl: HTMLButtonElement | null) => {
      altTriggerRef.current = triggerEl;
      setActiveAltIndex((prev) => (prev === index ? null : index));
    },
    [],
  );

  useDismissOnOutsideClickOrEscape({
    open: activeAltIndex !== null,
    onClose: closeAltPopover,
    containerRef: altPopoverRef,
    triggerRef: altTriggerRef,
  });

  React.useEffect(() => {
    if (wasLightboxOpenRef.current && !lightboxOpen) {
      const triggerEl = activeTriggerRef.current;
      if (triggerEl?.isConnected) {
        triggerEl.focus();
      }
    }
    wasLightboxOpenRef.current = lightboxOpen;
  }, [lightboxOpen]);

  if (images.length === 0) {
    return null;
  }

  const count = images.length;

  const openLightboxAt = (
    index: number,
    triggerEl: HTMLButtonElement | null,
  ) => {
    if (isBlurred) return;
    activeTriggerRef.current = triggerEl;
    setActiveAltIndex(null);
    setLightboxIndex(index);
    setLightboxOpen(true);
  };

  const handleImageLoad = (index: number) => {
    setLoadedIndices((prev) => {
      if (prev.has(index)) return prev;
      const next = new Set(prev);
      next.add(index);
      return next;
    });
    setFailedIndices((prev) => {
      if (!prev.has(index)) return prev;
      const next = new Set(prev);
      next.delete(index);
      return next;
    });
  };

  const handleImageError = (index: number) => {
    setFailedIndices((prev) => {
      if (prev.has(index)) return prev;
      const next = new Set(prev);
      next.add(index);
      return next;
    });
  };

  const handleRetryImage = (index: number) => {
    setFailedIndices((prev) => {
      if (!prev.has(index)) return prev;
      const next = new Set(prev);
      next.delete(index);
      return next;
    });
    setLoadedIndices((prev) => {
      if (!prev.has(index)) return prev;
      const next = new Set(prev);
      next.delete(index);
      return next;
    });
    setRetryCounts((prev) => ({
      ...prev,
      [index]: (prev[index] ?? 0) + 1,
    }));
  };

  const renderTile = (
    img: PostImageItem,
    index: number,
    tileClassName: string,
    imgClassName: string,
    isSingleDetail = false,
  ) => {
    const isAltOpen = activeAltIndex === index;
    const isFailed = failedIndices.has(index);
    const isLoaded = loadedIndices.has(index);
    const retryCount = retryCounts[index] ?? 0;
    const effectiveSrc = buildRetryImageUrl(img.url, retryCount);
    const isPriorityImage =
      (variant === 'detail' || isPriorityLcp) && index === 0 && !isBlurred;

    return (
      <PostImageTile
        key={`${img.url}-${index}`}
        img={img}
        index={index}
        count={count}
        fallbackAlt={fallbackAlt}
        tileClassName={tileClassName}
        imgClassName={imgClassName}
        isSingleDetail={isSingleDetail}
        isBlurred={isBlurred}
        isFailed={isFailed}
        isLoaded={isLoaded}
        isPriorityImage={isPriorityImage}
        effectiveSrc={effectiveSrc}
        retryCount={retryCount}
        defaultGifAutoplay={defaultGifAutoplay}
        isAltOpen={isAltOpen}
        altPopoverRef={altPopoverRef}
        altTriggerRef={altTriggerRef}
        onOpenLightbox={openLightboxAt}
        onImageLoad={handleImageLoad}
        onImageError={handleImageError}
        onRetryImage={handleRetryImage}
        onToggleAlt={handleToggleAlt}
        onCloseAlt={closeAltPopover}
      />
    );
  };

  const gridContent =
    count === 1 ? (
      <div
        data-testid="post-images-grid"
        data-image-count="1"
        className={cn(
          'overflow-hidden border border-line-subtle',
          variant === 'detail' ? 'rounded-2xl' : 'rounded-xl',
        )}
      >
        {renderTile(
          images[0],
          0,
          variant === 'detail'
            ? 'w-full aspect-[16/10] max-h-[560px]'
            : variant === 'compact'
              ? 'w-full aspect-[16/10] max-h-[240px]'
              : 'w-full aspect-[16/10] max-h-[400px]',
          variant === 'detail'
            ? 'h-full w-full object-contain'
            : 'h-full w-full object-cover',
          variant === 'detail',
        )}
      </div>
    ) : count === 2 ? (
      <div
        data-testid="post-images-grid"
        data-image-count="2"
        className={cn(
          'grid grid-cols-2 gap-1 overflow-hidden border border-line-subtle bg-line-subtle',
          variant === 'detail' ? 'rounded-2xl' : 'rounded-xl',
        )}
      >
        {images.map((img, idx) =>
          renderTile(
            img,
            idx,
            variant === 'detail'
              ? 'aspect-[4/3] max-h-[360px]'
              : variant === 'compact'
                ? 'aspect-[4/3] max-h-[160px]'
                : 'aspect-[4/3] max-h-[260px]',
            'h-full w-full object-cover',
          ),
        )}
      </div>
    ) : count === 3 ? (
      <div
        data-testid="post-images-grid"
        data-image-count="3"
        className={cn(
          'grid grid-cols-2 grid-rows-2 gap-1 overflow-hidden border border-line-subtle bg-line-subtle',
          variant === 'detail'
            ? 'h-[320px] sm:h-[380px] rounded-2xl'
            : variant === 'compact'
              ? 'h-[180px] sm:h-[210px] rounded-xl'
              : 'h-[240px] sm:h-[280px] rounded-xl',
        )}
      >
        {renderTile(
          images[0],
          0,
          'row-span-2 h-full',
          'h-full w-full object-cover',
        )}
        {renderTile(images[1], 1, 'h-full', 'h-full w-full object-cover')}
        {renderTile(images[2], 2, 'h-full', 'h-full w-full object-cover')}
      </div>
    ) : (
      <div
        data-testid="post-images-grid"
        data-image-count="4"
        className={cn(
          'grid grid-cols-2 gap-1 overflow-hidden border border-line-subtle bg-line-subtle',
          variant === 'detail' ? 'rounded-2xl' : 'rounded-xl',
        )}
      >
        {images.map((img, idx) =>
          renderTile(
            img,
            idx,
            variant === 'detail'
              ? 'aspect-[4/3] max-h-[260px]'
              : variant === 'compact'
                ? 'aspect-[4/3] max-h-[140px]'
                : 'aspect-[4/3] max-h-[200px]',
            'h-full w-full object-cover',
          ),
        )}
      </div>
    );

  return (
    <>
      <div
        className={cn(
          'relative',
          variant === 'detail' ? 'rounded-2xl' : 'rounded-xl',
          className,
        )}
      >
        {gridContent}

        {isBlurred && (
          <div
            data-testid="sensitive-media-overlay"
            data-hide-reason={hideReason}
            className={cn(
              'absolute inset-0 z-20 flex items-center justify-center bg-black/55 backdrop-blur-xl',
              variant === 'detail' ? 'rounded-2xl' : 'rounded-xl',
            )}
          >
            <button
              type="button"
              data-testid="sensitive-media-reveal-btn"
              aria-expanded={false}
              aria-label={
                mediaLabelBlurActive
                  ? `含「${mediaLabelText}」敏感媒体，点击查看图片`
                  : isHiddenByPreferenceOnly
                    ? '已按偏好隐藏媒体，点击查看图片'
                    : '敏感内容，点击查看图片'
              }
              onClick={(e) => {
                e.stopPropagation();
                setBlurOverride({ key: imagesKey, blurred: false });
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.stopPropagation();
                }
              }}
              className="flex h-full w-full items-center justify-center p-4 text-center focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white/80"
            >
              <span className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-black/75 px-4 py-2 text-xs font-semibold text-white shadow-lg backdrop-blur-md transition hover:bg-black/90">
                <EyeOff className="h-4 w-4 shrink-0" />
                <span>
                  {mediaLabelBlurActive
                    ? `含「${mediaLabelText}」媒体，点击查看`
                    : isHiddenByPreferenceOnly
                      ? '已按偏好隐藏媒体，点击查看'
                      : '敏感内容，点击查看'}
                </span>
              </span>
            </button>
          </div>
        )}

        {defaultBlurred && !isBlurred && (
          <button
            type="button"
            data-testid="sensitive-media-hide-btn"
            aria-expanded={true}
            aria-label={
              isHiddenByPreferenceOnly ? '重新隐藏图片' : '重新隐藏敏感图片'
            }
            onClick={(e) => {
              e.stopPropagation();
              setActiveAltIndex(null);
              setBlurOverride({ key: imagesKey, blurred: true });
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.stopPropagation();
              }
            }}
            className="absolute right-2.5 top-2.5 z-20 inline-flex items-center gap-1 rounded-full bg-black/75 px-2.5 py-1 text-[11px] font-semibold text-white shadow-sm backdrop-blur-sm transition hover:bg-black/90 focus:outline-none focus:ring-2 focus:ring-white/80"
          >
            <Eye className="h-3.5 w-3.5" />
            <span>重新隐藏</span>
          </button>
        )}
      </div>

      {lightboxOpen && (
        <LazyDialogBoundary
          resetKeys={[lightboxOpen, lightboxIndex, images.length]}
          onClose={() => setLightboxOpen(false)}
          title="图片预览加载失败"
          description="图片灯箱暂时无法加载，当前动态列表仍可正常浏览。"
        >
          <ImageLightboxDialog
            open={lightboxOpen}
            onOpenChange={setLightboxOpen}
            images={images}
            initialIndex={lightboxIndex}
            fallbackAlt={fallbackAlt}
            returnFocusRef={activeTriggerRef}
          />
        </LazyDialogBoundary>
      )}
    </>
  );
});
