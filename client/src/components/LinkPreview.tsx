import { ArrowUpRight, Globe, Link2, Loader2, X } from 'lucide-react';
import * as React from 'react';
import { buildUrlPreviewSummary } from '@/lib/urlParser';
import { cn } from '@/lib/utils';

export interface LinkPreviewMeta {
  title: string;
  description: string;
  imageUrl: string;
  siteName: string;
  host: string;
  resolved: boolean;
}

interface ClientPreviewCacheEntry {
  meta: LinkPreviewMeta;
  expiresAt: number;
}

const MAX_CONCURRENT_LINK_PREVIEWS = 4;
const LINK_PREVIEW_ROOT_MARGIN = '200px 0px';

export const CLIENT_PREVIEW_CACHE_MAX = 200;
export const CLIENT_PREVIEW_CACHE_TTL_MS = 10 * 60 * 1000;
export const CLIENT_PREVIEW_FALLBACK_CACHE_TTL_MS = 60 * 1000;

const clientPreviewCache = new Map<string, ClientPreviewCacheEntry>();
const inFlightRequests = new Map<string, Promise<LinkPreviewMeta | null>>();

export function getCachedLinkPreview(
  url: string,
  now = Date.now(),
): LinkPreviewMeta | null {
  const entry = clientPreviewCache.get(url);
  if (!entry) return null;
  if (entry.expiresAt <= now) {
    clientPreviewCache.delete(url);
    return null;
  }
  clientPreviewCache.delete(url);
  clientPreviewCache.set(url, entry);
  return entry.meta;
}

export function setCachedLinkPreview(
  url: string,
  meta: LinkPreviewMeta,
  now = Date.now(),
): void {
  const ttlMs = meta.resolved
    ? CLIENT_PREVIEW_CACHE_TTL_MS
    : CLIENT_PREVIEW_FALLBACK_CACHE_TTL_MS;
  if (clientPreviewCache.has(url)) {
    clientPreviewCache.delete(url);
  }
  clientPreviewCache.set(url, {
    meta,
    expiresAt: now + ttlMs,
  });
  while (clientPreviewCache.size > CLIENT_PREVIEW_CACHE_MAX) {
    const oldestKey = clientPreviewCache.keys().next().value;
    if (oldestKey === undefined) break;
    clientPreviewCache.delete(oldestKey);
  }
}

export function clearClientLinkPreviewCache(): void {
  clientPreviewCache.clear();
}

export function getClientLinkPreviewCacheSize(): number {
  return clientPreviewCache.size;
}

interface PreviewSubscriber {
  cancelled: boolean;
  resolve: (meta: LinkPreviewMeta | null) => void;
}

interface QueuedPreviewTask {
  url: string;
  subscribers: Set<PreviewSubscriber>;
}

interface PreviewRequestHandle {
  cancel: () => void;
  cancelIfQueued: () => boolean;
}

const pendingQueue: QueuedPreviewTask[] = [];
const pendingByUrl = new Map<string, QueuedPreviewTask>();
let activeRequestCount = 0;

const observerListeners = new Map<Element, (isIntersecting: boolean) => void>();
let sharedObserver: IntersectionObserver | null = null;

function getSharedObserver(): IntersectionObserver | null {
  if (typeof IntersectionObserver === 'undefined') {
    return null;
  }
  if (!sharedObserver) {
    sharedObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const listener = observerListeners.get(entry.target);
          if (listener) {
            listener(entry.isIntersecting);
          }
        }
      },
      { rootMargin: LINK_PREVIEW_ROOT_MARGIN },
    );
  }
  return sharedObserver;
}

function observeLinkPreviewElement(
  el: Element,
  listener: (isIntersecting: boolean) => void,
): boolean {
  const observer = getSharedObserver();
  if (!observer) return false;
  observerListeners.set(el, listener);
  observer.observe(el);
  return true;
}

function unobserveLinkPreviewElement(el: Element): void {
  observerListeners.delete(el);
  sharedObserver?.unobserve(el);
}

function startLinkPreviewFetch(url: string): Promise<LinkPreviewMeta | null> {
  const existing = inFlightRequests.get(url);
  if (existing) return existing;

  activeRequestCount += 1;
  const promise = fetch(`/api/link-preview?url=${encodeURIComponent(url)}`, {
    credentials: 'same-origin',
  })
    .then(async (res) => {
      if (!res.ok) return null;
      const data = (await res.json().catch(() => null)) as {
        ok?: boolean;
        resolved?: boolean;
        title?: string;
        description?: string;
        imageUrl?: string;
        siteName?: string;
        host?: string;
      } | null;
      if (!data?.ok) return null;
      const meta: LinkPreviewMeta = {
        resolved: Boolean(data.resolved),
        title: typeof data.title === 'string' ? data.title : '',
        description:
          typeof data.description === 'string' ? data.description : '',
        imageUrl: typeof data.imageUrl === 'string' ? data.imageUrl : '',
        siteName: typeof data.siteName === 'string' ? data.siteName : '',
        host: typeof data.host === 'string' ? data.host : '',
      };
      setCachedLinkPreview(url, meta);
      return meta;
    })
    .catch(() => null)
    .finally(() => {
      inFlightRequests.delete(url);
      activeRequestCount = Math.max(0, activeRequestCount - 1);
      pumpLinkPreviewQueue();
    });

  inFlightRequests.set(url, promise);
  return promise;
}

function pumpLinkPreviewQueue(): void {
  while (
    activeRequestCount < MAX_CONCURRENT_LINK_PREVIEWS &&
    pendingQueue.length > 0
  ) {
    const task = pendingQueue.shift();
    if (!task) break;
    pendingByUrl.delete(task.url);

    if (task.subscribers.size === 0) continue;

    const cached = getCachedLinkPreview(task.url);
    if (cached) {
      for (const subscriber of task.subscribers) {
        if (!subscriber.cancelled) {
          subscriber.resolve(cached);
        }
      }
      continue;
    }

    startLinkPreviewFetch(task.url).then((meta) => {
      for (const subscriber of task.subscribers) {
        if (!subscriber.cancelled) {
          subscriber.resolve(meta);
        }
      }
    });
  }
}

function removeSubscriberFromPendingTask(
  url: string,
  subscriber: PreviewSubscriber,
): boolean {
  const task = pendingByUrl.get(url);
  if (!task?.subscribers.has(subscriber)) {
    return false;
  }
  task.subscribers.delete(subscriber);
  if (task.subscribers.size === 0) {
    pendingByUrl.delete(url);
    const idx = pendingQueue.indexOf(task);
    if (idx !== -1) {
      pendingQueue.splice(idx, 1);
    }
  }
  return true;
}

export function enqueueLinkPreviewMeta(
  url: string,
  onSettled: (meta: LinkPreviewMeta | null) => void,
): PreviewRequestHandle {
  const cached = getCachedLinkPreview(url);
  if (cached) {
    onSettled(cached);
    return {
      cancel: () => {},
      cancelIfQueued: () => false,
    };
  }

  const subscriber: PreviewSubscriber = {
    cancelled: false,
    resolve: onSettled,
  };

  const existingInFlight = inFlightRequests.get(url);
  if (existingInFlight) {
    existingInFlight.then((meta) => {
      if (!subscriber.cancelled) {
        subscriber.resolve(meta);
      }
    });
    return {
      cancel: () => {
        subscriber.cancelled = true;
      },
      cancelIfQueued: () => false,
    };
  }

  let task = pendingByUrl.get(url);
  if (!task) {
    task = { url, subscribers: new Set() };
    pendingByUrl.set(url, task);
    pendingQueue.push(task);
  }
  task.subscribers.add(subscriber);

  pumpLinkPreviewQueue();

  return {
    cancel: () => {
      subscriber.cancelled = true;
      removeSubscriberFromPendingTask(url, subscriber);
    },
    cancelIfQueued: () => {
      const removed = removeSubscriberFromPendingTask(url, subscriber);
      if (removed) {
        subscriber.cancelled = true;
      }
      return removed;
    },
  };
}

export interface LinkPreviewProps {
  url: string;
  className?: string;
  compact?: boolean;
  onDismiss?: () => void;
  dismissLabel?: string;
  dismissDisabled?: boolean;
  deferFetch?: boolean;
}

export function LinkPreview({
  url,
  className,
  compact = false,
  onDismiss,
  dismissLabel = '关闭链接预览卡片',
  dismissDisabled = false,
  deferFetch = false,
}: LinkPreviewProps) {
  const anchorRef = React.useRef<HTMLAnchorElement | null>(null);
  const summary = React.useMemo(() => buildUrlPreviewSummary(url), [url]);
  const [remoteMeta, setRemoteMeta] = React.useState<LinkPreviewMeta | null>(
    () => getCachedLinkPreview(url),
  );
  const [isFetching, setIsFetching] = React.useState(false);
  const [imgError, setImgError] = React.useState(false);
  const [imgLoaded, setImgLoaded] = React.useState(false);

  React.useEffect(() => {
    setImgError(false);
    setImgLoaded(false);
    const cached = getCachedLinkPreview(url);
    if (cached) {
      setRemoteMeta(cached);
      setIsFetching(false);
      return;
    }
    setRemoteMeta(null);

    if (summary.isImage || deferFetch) {
      setIsFetching(false);
      return;
    }

    let unmounted = false;
    let hasLoaded = false;
    let activeHandle: PreviewRequestHandle | null = null;
    const el = anchorRef.current;

    const triggerLoad = () => {
      if (unmounted || hasLoaded || activeHandle) return;
      const handle = enqueueLinkPreviewMeta(url, (meta) => {
        hasLoaded = true;
        activeHandle = null;
        if (el) {
          unobserveLinkPreviewElement(el);
        }
        if (!unmounted) {
          setIsFetching(false);
          if (meta) {
            setRemoteMeta(meta);
          }
        }
      });
      if (!hasLoaded) {
        activeHandle = handle;
        setIsFetching(true);
      }
    };

    const observed =
      el !== null &&
      observeLinkPreviewElement(el, (isIntersecting) => {
        if (isIntersecting) {
          triggerLoad();
        } else if (activeHandle?.cancelIfQueued()) {
          activeHandle = null;
          setIsFetching(false);
        }
      });

    if (!observed) {
      triggerLoad();
    }

    return () => {
      unmounted = true;
      activeHandle?.cancel();
      activeHandle = null;
      if (el) {
        unobserveLinkPreviewElement(el);
      }
    };
  }, [url, summary.isImage, deferFetch]);

  const showLoading = !summary.isImage && (deferFetch || isFetching);

  const coverImageUrl = !imgError
    ? summary.isImage
      ? url
      : remoteMeta?.imageUrl || ''
    : '';

  React.useEffect(() => {
    void coverImageUrl;
    setImgLoaded(false);
  }, [coverImageUrl]);

  const displaySite =
    remoteMeta?.siteName &&
    remoteMeta.siteName.toLowerCase() !== summary.host.toLowerCase()
      ? `${remoteMeta.siteName} · ${summary.host}`
      : summary.host;
  const displayTitle =
    remoteMeta?.resolved && remoteMeta.title ? remoteMeta.title : summary.title;
  const displayDescription =
    remoteMeta?.resolved && remoteMeta.description
      ? remoteMeta.description
      : summary.subtitle;

  const cardElement = (
    <a
      ref={anchorRef}
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      onClick={(e) => e.stopPropagation()}
      data-testid="link-preview-card"
      data-preview-url={url}
      aria-busy={showLoading || undefined}
      className={cn(
        'group/link block w-full overflow-hidden rounded-xl border border-line-subtle bg-surface-subtle text-left transition-colors duration-150 hover:border-accent/50 hover:bg-accent-soft/40',
        compact ? 'h-[96px]' : 'h-[112px]',
        !onDismiss && className,
      )}
    >
      <div className="flex h-full items-stretch">
        <div
          data-testid="link-preview-media-slot"
          className={cn(
            'relative flex h-full shrink-0 flex-col items-center justify-center gap-1.5 overflow-hidden border-r border-line-subtle bg-surface-muted/80 px-2 text-accent-text',
            compact ? 'w-24 sm:w-28' : 'w-28 sm:w-36',
          )}
        >
          <span
            aria-hidden={Boolean(coverImageUrl && imgLoaded)}
            className={cn(
              'flex h-9 w-9 items-center justify-center rounded-xl bg-surface shadow-sm ring-1 ring-line-subtle transition-opacity duration-200',
              coverImageUrl && imgLoaded ? 'opacity-0' : 'opacity-100',
            )}
          >
            <Link2 className="h-4 w-4" />
          </span>
          <span
            aria-hidden={Boolean(coverImageUrl && imgLoaded)}
            className={cn(
              'max-w-full truncate text-[10px] font-semibold uppercase tracking-wide text-ink-muted transition-opacity duration-200',
              coverImageUrl && imgLoaded ? 'opacity-0' : 'opacity-100',
            )}
          >
            链接
          </span>

          {coverImageUrl && (
            <img
              key={coverImageUrl}
              ref={(el) => {
                if (el?.complete && el.naturalWidth > 0 && !imgLoaded) {
                  setImgLoaded(true);
                }
              }}
              src={coverImageUrl}
              alt={displayTitle}
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
              onLoad={() => setImgLoaded(true)}
              onError={() => {
                setImgLoaded(false);
                setImgError(true);
              }}
              className={cn(
                'absolute inset-0 h-full w-full object-cover transition-all duration-300 group-hover/link:scale-[1.03]',
                imgLoaded ? 'opacity-100' : 'opacity-0',
              )}
            />
          )}
        </div>

        <div
          className={cn(
            'flex min-w-0 flex-1 items-center justify-between gap-2.5 px-3.5 py-2.5',
            onDismiss && 'pr-11',
          )}
        >
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-ink-muted">
              <Globe className="h-3 w-3 shrink-0 text-accent-text" />
              <span className="truncate">{displaySite}</span>
              {showLoading && (
                <span
                  data-testid="link-preview-loading"
                  aria-live="polite"
                  className="inline-flex shrink-0 items-center gap-1 text-[10px] font-medium text-accent-text"
                >
                  <Loader2
                    className="h-3 w-3 animate-spin"
                    aria-hidden="true"
                  />
                  <span>解析中…</span>
                </span>
              )}
            </div>
            <p className="line-clamp-1 text-sm font-semibold text-ink-primary transition-colors group-hover/link:text-accent-text">
              {displayTitle}
            </p>
            <p className="line-clamp-1 break-all text-xs text-ink-muted">
              {displayDescription}
            </p>
          </div>
          {!onDismiss && (
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-line-subtle bg-surface text-ink-muted transition-colors group-hover/link:border-accent/40 group-hover/link:bg-accent-soft group-hover/link:text-accent-text">
              <ArrowUpRight className="h-4 w-4" />
            </span>
          )}
        </div>
      </div>
    </a>
  );

  if (!onDismiss) {
    return cardElement;
  }

  return (
    <div
      data-testid="link-preview-wrapper"
      className={cn('relative w-full', className)}
    >
      {cardElement}
      <button
        type="button"
        data-testid="link-preview-dismiss-button"
        aria-label={dismissLabel}
        title={dismissLabel}
        disabled={dismissDisabled}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          if (dismissDisabled) return;
          onDismiss();
        }}
        className="absolute right-2 top-2 z-10 inline-flex h-7 w-7 items-center justify-center rounded-full border border-line-subtle bg-surface/95 text-ink-muted shadow-sm transition-colors hover:border-line-strong hover:bg-surface-muted hover:text-ink-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:cursor-not-allowed disabled:opacity-50"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
