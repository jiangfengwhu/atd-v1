import {
  extractUrlsFromContent,
  getPrimaryPreviewUrl,
  normalizeExternalUrl,
  splitTextByUrls,
  stripTrailingPunctuation,
  URL_PATTERN,
  type UrlTextPart,
} from '@shared/urls';

export {
  extractUrlsFromContent,
  getPrimaryPreviewUrl,
  normalizeExternalUrl,
  splitTextByUrls,
  type UrlTextPart,
};

const IMAGE_EXT_REGEX = /\.(png|jpe?g|webp|gif)$/i;
const IMAGE_FORMAT_VALUES = new Set(['png', 'jpg', 'jpeg', 'webp', 'gif']);

export interface ParsedUrlMeta {
  url: string;
  host: string;
  pathPreview: string;
  isImage: boolean;
}

export interface UrlPreviewSummary extends ParsedUrlMeta {
  title: string;
  subtitle: string;
  siteName: string;
}

/**
 * Check whether a validated external URL likely points directly to a supported image.
 */
export function isLikelyImageUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return false;
    }
    if (IMAGE_EXT_REGEX.test(parsed.pathname)) {
      return true;
    }
    const fmt = (
      parsed.searchParams.get('format') ||
      parsed.searchParams.get('fm') ||
      ''
    ).toLowerCase();
    return IMAGE_FORMAT_VALUES.has(fmt);
  } catch {
    return false;
  }
}

/**
 * Format pasted text that contains one or more URLs so URLs are cleanly separated
 * from adjacent text without altering URL contents.
 */
export function formatPastedTextWithUrls(
  pastedText: string,
  beforeChar: string,
  afterChar: string,
): string {
  if (!pastedText) return pastedText;

  // Insert a space between non-whitespace text and a URL glued directly onto it
  let formatted = pastedText.replace(
    URL_PATTERN,
    (rawMatch, offset: number, full: string) => {
      const cleaned = stripTrailingPunctuation(rawMatch);
      const valid = normalizeExternalUrl(cleaned);
      if (!valid) return rawMatch;

      const trailing = rawMatch.slice(cleaned.length);
      const prevChar = offset > 0 ? full[offset - 1] : '';
      const nextChar = full[offset + rawMatch.length] ?? '';

      const needsLeadingSpace =
        prevChar !== '' && !/[\s([{"'「『（【《]/.test(prevChar);
      const needsTrailingSpace =
        trailing === '' &&
        nextChar !== '' &&
        !/[\s)\]}"'.,;:!?，。！？；：、）」』）】》]/.test(nextChar);

      return `${needsLeadingSpace ? ' ' : ''}${cleaned}${trailing}${needsTrailingSpace ? ' ' : ''}`;
    },
  );

  // Add boundary space when pasting a URL right next to existing non-whitespace content
  const trimmedStart = formatted.trimStart();
  if (
    beforeChar &&
    !/[\s([{"'「『（【《]/.test(beforeChar) &&
    /^https?:\/\//i.test(trimmedStart) &&
    formatted === trimmedStart
  ) {
    formatted = ` ${formatted}`;
  }

  const trimmedEnd = formatted.trimEnd();
  if (
    afterChar &&
    !/[\s)\]}"'.,;:!?，。！？；：、）」』）】》]/.test(afterChar) &&
    /https?:\/\/\S+$/i.test(trimmedEnd) &&
    formatted === trimmedEnd
  ) {
    formatted = `${formatted} `;
  }

  return formatted;
}

/**
 * Build compact display metadata for a detected URL chip.
 */
export function parseUrlMeta(url: string): ParsedUrlMeta {
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.replace(/^www\./i, '');
    const rawPath = `${parsed.pathname === '/' ? '' : parsed.pathname}${parsed.search}`;
    const pathPreview =
      rawPath.length > 36 ? `${rawPath.slice(0, 36)}…` : rawPath;
    return {
      url,
      host,
      pathPreview,
      isImage: isLikelyImageUrl(url),
    };
  } catch {
    return {
      url,
      host: url,
      pathPreview: '',
      isImage: false,
    };
  }
}

/**
 * Derive a readable preview summary synchronously from a URL for instant card rendering.
 */
export function buildUrlPreviewSummary(url: string): UrlPreviewSummary {
  const meta = parseUrlMeta(url);
  try {
    const parsed = new URL(url);
    const pathSegments = parsed.pathname
      .split('/')
      .map((seg) => {
        try {
          return decodeURIComponent(seg).trim();
        } catch {
          return seg.trim();
        }
      })
      .filter(Boolean);

    const readableTail = pathSegments
      .slice(-2)
      .join(' / ')
      .replace(/[-_]+/g, ' ')
      .trim();

    const title = readableTail
      ? `${meta.host} · ${readableTail.length > 48 ? `${readableTail.slice(0, 48)}…` : readableTail}`
      : meta.host;

    const subtitle = meta.pathPreview ? `${meta.host}${meta.pathPreview}` : url;

    return {
      ...meta,
      title,
      subtitle,
      siteName: meta.host,
    };
  } catch {
    return {
      ...meta,
      title: meta.host,
      subtitle: url,
      siteName: meta.host,
    };
  }
}
