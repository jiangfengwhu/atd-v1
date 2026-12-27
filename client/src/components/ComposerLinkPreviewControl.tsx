import { extractHashtagsFromContent } from '@shared/hashtags';
import { ArrowUpRight, Globe, Hash, Link2 } from 'lucide-react';
import * as React from 'react';
import { getCachedLinkPreview, LinkPreview } from '@/components/LinkPreview';
import {
  getPrimaryPreviewUrl,
  isLikelyImageUrl,
  parseUrlMeta,
} from '@/lib/urlParser';

export const COMPOSER_LINK_PREVIEW_DEBOUNCE_MS = 400;

export function shouldSkipLinkPreviewDebounce(url: string | null): boolean {
  if (!url) return true;
  if (isLikelyImageUrl(url)) return true;
  return getCachedLinkPreview(url) !== null;
}

export interface LinkPreviewDebouncer {
  schedule: (url: string | null) => void;
  cancel: () => void;
}

export function createLinkPreviewDebouncer(
  onCommit: (url: string | null) => void,
  delayMs = COMPOSER_LINK_PREVIEW_DEBOUNCE_MS,
): LinkPreviewDebouncer {
  let timer: ReturnType<typeof setTimeout> | null = null;

  const cancel = () => {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
  };

  return {
    schedule(url: string | null) {
      cancel();
      if (shouldSkipLinkPreviewDebounce(url)) {
        onCommit(url);
        return;
      }
      timer = setTimeout(() => {
        timer = null;
        onCommit(url);
      }, delayMs);
    },
    cancel,
  };
}

export interface ComposerLinkPreviewControlProps {
  detectedUrls?: string[];
  showExtractedTags?: boolean;
  content?: string;
  canShowLinkPreview?: boolean;
  url?: string | null;
  hidden: boolean;
  disabled?: boolean;
  onDismiss?: () => void;
  onRestore?: () => void;
  onHideChange?: (hidden: boolean) => void;
  previewTestId?: string;
  dismissedTestId?: string;
  restoreTestId?: string;
  dismissedText?: string;
  className?: string;
}

export function ComposerLinkPreviewControl({
  detectedUrls,
  showExtractedTags = false,
  content,
  canShowLinkPreview = true,
  url,
  hidden,
  disabled = false,
  onDismiss,
  onRestore,
  onHideChange,
  previewTestId = 'composer-link-preview',
  dismissedTestId = 'composer-link-preview-dismissed',
  restoreTestId = 'composer-restore-link-preview',
  dismissedText = '已关闭链接预览卡片',
  className,
}: ComposerLinkPreviewControlProps) {
  const handleDismiss = () => {
    if (disabled) return;
    if (onDismiss) {
      onDismiss();
    } else {
      onHideChange?.(true);
    }
  };
  const handleRestore = () => {
    if (disabled) return;
    if (onRestore) {
      onRestore();
    } else {
      onHideChange?.(false);
    }
  };
  const extractedTags = React.useMemo(
    () =>
      showExtractedTags && content ? extractHashtagsFromContent(content) : [],
    [showExtractedTags, content],
  );
  const detectedUrlMetas = React.useMemo(
    () => (detectedUrls ?? []).map((item) => parseUrlMeta(item)),
    [detectedUrls],
  );
  const resolvedUrl = React.useMemo(() => {
    if (!canShowLinkPreview) return null;
    if (url !== undefined) return url;
    return content ? getPrimaryPreviewUrl(content) : null;
  }, [canShowLinkPreview, url, content]);

  const skipDebounce = shouldSkipLinkPreviewDebounce(resolvedUrl);
  const [debouncedUrl, setDebouncedUrl] = React.useState<string | null>(() =>
    skipDebounce ? resolvedUrl : null,
  );

  React.useEffect(() => {
    const debouncer = createLinkPreviewDebouncer((committedUrl) => {
      setDebouncedUrl(committedUrl);
    });
    debouncer.schedule(resolvedUrl);
    return () => {
      debouncer.cancel();
    };
  }, [resolvedUrl]);

  const effectiveDebouncedUrl = skipDebounce ? resolvedUrl : debouncedUrl;
  const isDebouncing =
    Boolean(resolvedUrl) &&
    !skipDebounce &&
    effectiveDebouncedUrl !== resolvedUrl;
  const previewUrl = effectiveDebouncedUrl ?? resolvedUrl;

  if (
    extractedTags.length === 0 &&
    detectedUrlMetas.length === 0 &&
    !resolvedUrl
  ) {
    return null;
  }

  return (
    <div className={className}>
      {extractedTags.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          {extractedTags.map((tag) => (
            <span
              key={tag}
              className="inline-flex items-center gap-0.5 rounded-full bg-accent-soft px-2.5 py-0.5 text-[11px] font-semibold text-accent-text"
            >
              <Hash className="h-2.5 w-2.5" />
              {tag}
            </span>
          ))}
        </div>
      )}

      {detectedUrlMetas.length > 0 && (
        <div
          data-testid="composer-detected-links"
          className={
            extractedTags.length > 0
              ? 'mt-2 flex flex-wrap items-center gap-1.5'
              : 'flex flex-wrap items-center gap-1.5'
          }
        >
          {detectedUrlMetas.map((meta) => (
            <a
              key={meta.url}
              href={meta.url}
              target="_blank"
              rel="noopener noreferrer"
              title={meta.url}
              className="inline-flex max-w-full items-center gap-1.5 rounded-xl border border-info-border bg-info-bg px-2.5 py-1 text-xs font-medium text-info-fg transition hover:opacity-90"
            >
              <Globe className="h-3.5 w-3.5 shrink-0 text-info" />
              <span className="truncate">
                {meta.host}
                {meta.pathPreview ? (
                  <span className="opacity-80">{meta.pathPreview}</span>
                ) : null}
              </span>
              <ArrowUpRight className="h-3 w-3 shrink-0 opacity-75" />
            </a>
          ))}
        </div>
      )}

      {resolvedUrl && (
        <div
          className={
            extractedTags.length > 0 || detectedUrlMetas.length > 0
              ? 'mt-2'
              : undefined
          }
        >
          {hidden ? (
            <div
              data-testid={dismissedTestId}
              className="flex items-center justify-between gap-2 rounded-xl border border-dashed border-line-subtle bg-surface-subtle/70 px-3 py-2 text-xs text-ink-muted"
            >
              <span className="inline-flex min-w-0 items-center gap-1.5 truncate">
                <Link2 className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{dismissedText}</span>
              </span>
              <button
                type="button"
                data-testid={restoreTestId}
                disabled={disabled}
                onClick={handleRestore}
                className="shrink-0 font-semibold text-accent-text hover:underline disabled:cursor-not-allowed disabled:opacity-50"
              >
                恢复链接预览卡片
              </button>
            </div>
          ) : (
            <div data-testid={previewTestId}>
              {previewUrl && (
                <LinkPreview
                  url={previewUrl}
                  compact
                  deferFetch={isDebouncing}
                  onDismiss={handleDismiss}
                  dismissDisabled={disabled}
                  dismissLabel="关闭链接预览卡片"
                />
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
