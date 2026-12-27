import * as React from 'react';

const gifDetectionCache = new Map<string, boolean>();
const gifDetectionInFlight = new Map<string, Promise<boolean>>();

export function normalizeGifCacheKey(url: string): string {
  const trimmed = url.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('data:') || trimmed.startsWith('blob:')) {
    return trimmed;
  }
  try {
    const baseOrigin =
      typeof window !== 'undefined' && window.location?.origin
        ? window.location.origin
        : 'http://localhost';
    const parsed = new URL(trimmed, baseOrigin);
    parsed.searchParams.delete('_retry');
    parsed.hash = '';
    return parsed.toString();
  } catch {
    return trimmed;
  }
}

export function isGifUrlByPattern(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (/^data:image\/gif[;,]/i.test(trimmed)) {
    return true;
  }
  if (trimmed.startsWith('data:') || trimmed.startsWith('blob:')) {
    return false;
  }
  try {
    const parsed = new URL(trimmed, 'http://localhost');
    return /\.gif$/i.test(parsed.pathname);
  } catch {
    const withoutQuery = trimmed.split(/[?#]/, 1)[0] ?? '';
    return /\.gif$/i.test(withoutQuery);
  }
}

const KNOWN_UPLOAD_IMAGE_EXTENSION_REGEX = /\.(?:png|jpe?g|webp|gif)$/i;

function hasKnownUploadImageExtension(pathname: string): boolean {
  return KNOWN_UPLOAD_IMAGE_EXTENSION_REGEX.test(pathname);
}

export function shouldProbeGifContentType(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed || trimmed.startsWith('data:') || trimmed.startsWith('blob:')) {
    return false;
  }
  if (trimmed.startsWith('/api/uploads/')) {
    try {
      const parsed = new URL(trimmed, 'http://localhost');
      return (
        parsed.pathname.startsWith('/api/uploads/') &&
        !hasKnownUploadImageExtension(parsed.pathname)
      );
    } catch {
      const withoutQuery = trimmed.split(/[?#]/, 1)[0] ?? '';
      return !hasKnownUploadImageExtension(withoutQuery);
    }
  }
  if (typeof window === 'undefined' || !window.location?.origin) {
    return false;
  }
  try {
    const parsed = new URL(trimmed, window.location.origin);
    return (
      parsed.origin === window.location.origin &&
      parsed.pathname.startsWith('/api/uploads/') &&
      !hasKnownUploadImageExtension(parsed.pathname)
    );
  } catch {
    return false;
  }
}

export function getCachedGifDetection(url: string): boolean | undefined {
  const key = normalizeGifCacheKey(url);
  if (!key) return undefined;
  return gifDetectionCache.get(key);
}

export function resetGifDetectionCacheForTests(): void {
  gifDetectionCache.clear();
  gifDetectionInFlight.clear();
}

export async function detectGifUrl(
  url: string,
  fetchImpl?: typeof fetch,
): Promise<boolean> {
  const trimmed = url.trim();
  if (!trimmed) return false;

  const key = normalizeGifCacheKey(trimmed);
  if (isGifUrlByPattern(trimmed)) {
    gifDetectionCache.set(key, true);
    return true;
  }

  const cached = gifDetectionCache.get(key);
  if (cached !== undefined) {
    return cached;
  }

  if (!shouldProbeGifContentType(trimmed)) {
    return false;
  }

  const inFlight = gifDetectionInFlight.get(key);
  if (inFlight) {
    return inFlight;
  }

  const fetcher =
    fetchImpl ?? (typeof fetch === 'function' ? fetch : undefined);
  if (!fetcher) {
    return false;
  }

  const probePromise = (async () => {
    try {
      const response = await fetcher(trimmed, {
        method: 'HEAD',
        credentials: 'same-origin',
      });
      if (!response.ok) {
        return false;
      }
      const contentType = response.headers.get('content-type') ?? '';
      const isGif = contentType.toLowerCase().includes('image/gif');
      gifDetectionCache.set(key, isGif);
      return isGif;
    } catch {
      return false;
    } finally {
      gifDetectionInFlight.delete(key);
    }
  })();

  gifDetectionInFlight.set(key, probePromise);
  return probePromise;
}

export function useIsGifImage(url: string, enabled = true): boolean {
  const [isGif, setIsGif] = React.useState<boolean>(
    () =>
      enabled &&
      (isGifUrlByPattern(url) || getCachedGifDetection(url) === true),
  );

  React.useEffect(() => {
    if (!enabled || !url.trim()) {
      setIsGif(false);
      return;
    }
    if (isGifUrlByPattern(url)) {
      setIsGif(true);
      return;
    }
    const cached = getCachedGifDetection(url);
    if (cached !== undefined) {
      setIsGif(cached);
      return;
    }
    setIsGif(false);
    if (!shouldProbeGifContentType(url)) {
      return;
    }
    let cancelled = false;
    void detectGifUrl(url).then((detected) => {
      if (!cancelled) {
        setIsGif(detected);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [url, enabled]);

  return isGif;
}

export interface DrawGifFrameResult {
  ok: boolean;
  securityError?: boolean;
}

export function drawGifFirstFrameToCanvas(
  img: HTMLImageElement | null,
  canvas: HTMLCanvasElement | null,
): DrawGifFrameResult {
  if (!img || !canvas) {
    return { ok: false };
  }
  const width = img.naturalWidth;
  const height = img.naturalHeight;
  if (!width || !height) {
    return { ok: false };
  }
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return { ok: false };
  }
  try {
    ctx.clearRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);
    return { ok: true };
  } catch (err) {
    const errorName =
      err instanceof Error
        ? err.name
        : typeof err === 'object' && err !== null && 'name' in err
          ? String((err as { name?: unknown }).name)
          : '';
    return {
      ok: false,
      securityError: errorName === 'SecurityError',
    };
  }
}

export const useIsomorphicLayoutEffect =
  typeof window !== 'undefined' ? React.useLayoutEffect : React.useEffect;
