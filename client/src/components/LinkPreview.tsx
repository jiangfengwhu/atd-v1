import { ArrowUpRight, Globe, Link2 } from 'lucide-react';
import * as React from 'react';
import { buildUrlPreviewSummary } from '@/lib/urlParser';
import { cn } from '@/lib/utils';

interface LinkPreviewMeta {
  title: string;
  description: string;
  imageUrl: string;
  siteName: string;
  host: string;
  resolved: boolean;
}

const clientPreviewCache = new Map<string, LinkPreviewMeta>();
const inFlightRequests = new Map<string, Promise<LinkPreviewMeta | null>>();

function fetchLinkPreviewMeta(url: string): Promise<LinkPreviewMeta | null> {
  const cached = clientPreviewCache.get(url);
  if (cached) return Promise.resolve(cached);

  const existing = inFlightRequests.get(url);
  if (existing) return existing;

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
      clientPreviewCache.set(url, meta);
      return meta;
    })
    .catch(() => null)
    .finally(() => {
      inFlightRequests.delete(url);
    });

  inFlightRequests.set(url, promise);
  return promise;
}

interface LinkPreviewProps {
  url: string;
  className?: string;
  compact?: boolean;
}

export function LinkPreview({
  url,
  className,
  compact = false,
}: LinkPreviewProps) {
  const summary = React.useMemo(() => buildUrlPreviewSummary(url), [url]);
  const [remoteMeta, setRemoteMeta] = React.useState<LinkPreviewMeta | null>(
    () => clientPreviewCache.get(url) ?? null,
  );
  const [imgError, setImgError] = React.useState(false);

  React.useEffect(() => {
    setImgError(false);
    const cached = clientPreviewCache.get(url);
    if (cached) {
      setRemoteMeta(cached);
      return;
    }
    setRemoteMeta(null);

    if (summary.isImage) return;

    let cancelled = false;
    fetchLinkPreviewMeta(url).then((meta) => {
      if (!cancelled && meta) {
        setRemoteMeta(meta);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [url, summary.isImage]);

  const coverImageUrl = !imgError
    ? summary.isImage
      ? url
      : remoteMeta?.imageUrl || ''
    : '';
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

  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      onClick={(e) => e.stopPropagation()}
      data-testid="link-preview-card"
      data-preview-url={url}
      className={cn(
        'group/link block w-full overflow-hidden rounded-xl border border-line-subtle bg-surface-subtle text-left transition-all duration-150 hover:border-accent/50 hover:bg-accent-soft/40',
        className,
      )}
    >
      {coverImageUrl ? (
        <div className="flex flex-col">
          <div className="relative overflow-hidden border-b border-line-subtle bg-surface-muted">
            <img
              src={coverImageUrl}
              alt={displayTitle}
              loading="lazy"
              onError={() => setImgError(true)}
              className={cn(
                'w-full object-cover transition-transform duration-300 group-hover/link:scale-[1.01]',
                compact ? 'max-h-48' : 'max-h-60',
              )}
            />
            <span className="absolute bottom-2 left-2.5 inline-flex items-center gap-1 rounded-full bg-black/75 px-2.5 py-0.5 text-[11px] font-medium text-white backdrop-blur-sm">
              <Globe className="h-3 w-3 text-info-fg" />
              <span className="max-w-[280px] truncate">{displaySite}</span>
            </span>
          </div>

          <div className="flex items-center justify-between gap-3 px-3.5 py-2.5">
            <div className="min-w-0 flex-1 space-y-0.5">
              <p className="line-clamp-1 text-sm font-semibold text-ink-primary transition-colors group-hover/link:text-accent-text">
                {displayTitle}
              </p>
              <p className="line-clamp-1 text-xs text-ink-muted">
                {displayDescription}
              </p>
            </div>
            <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-line-subtle bg-surface text-ink-muted transition-colors group-hover/link:border-accent/40 group-hover/link:bg-accent-soft group-hover/link:text-accent-text">
              <ArrowUpRight className="h-3.5 w-3.5" />
            </span>
          </div>
        </div>
      ) : (
        <div className="flex items-stretch">
          <div className="flex w-20 shrink-0 flex-col items-center justify-center gap-1.5 border-r border-line-subtle bg-surface-muted/80 px-2 py-3 text-accent-text sm:w-24">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-surface shadow-sm ring-1 ring-line-subtle">
              <Link2 className="h-4 w-4" />
            </span>
            <span className="max-w-full truncate text-[10px] font-semibold uppercase tracking-wide text-ink-muted">
              链接
            </span>
          </div>

          <div className="flex min-w-0 flex-1 items-center justify-between gap-2.5 px-3.5 py-3">
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-ink-muted">
                <Globe className="h-3 w-3 shrink-0 text-accent-text" />
                <span className="truncate">{displaySite}</span>
              </div>
              <p className="line-clamp-1 text-sm font-semibold text-ink-primary transition-colors group-hover/link:text-accent-text">
                {displayTitle}
              </p>
              <p className="line-clamp-1 break-all text-xs text-ink-muted">
                {displayDescription}
              </p>
            </div>
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-line-subtle bg-surface text-ink-muted transition-colors group-hover/link:border-accent/40 group-hover/link:bg-accent-soft group-hover/link:text-accent-text">
              <ArrowUpRight className="h-4 w-4" />
            </span>
          </div>
        </div>
      )}
    </a>
  );
}
