export interface ProfileLink {
  label: string;
  url: string;
  verifiedAt?: string;
}

export type ProfileLinkVerifyFailureCode =
  | 'blocked_or_unsupported_url'
  | 'dns_error'
  | 'timeout'
  | 'redirect_error'
  | 'http_error'
  | 'non_html'
  | 'missing_rel_me';

export interface ProfileLinkVerificationResult {
  url: string;
  verified: boolean;
  verifiedAt?: string;
  checked: boolean;
  failureCode?: ProfileLinkVerifyFailureCode;
  httpStatus?: number;
}

export interface ProfileLinkVerificationSummary {
  total: number;
  verified: number;
  unverified: number;
}

export const MAX_PROFILE_LINKS = 4;
export const MAX_PROFILE_LINK_LABEL_LENGTH = 30;
export const MAX_PROFILE_LINK_URL_LENGTH = 300;

const SCHEME_REGEX = /^[a-zA-Z][a-zA-Z0-9+.-]*:/;
const ISO_TIMESTAMP_REGEX =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}:\d{2})$/;

function normalizeVerifiedAt(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 40 || !ISO_TIMESTAMP_REGEX.test(trimmed)) {
    return undefined;
  }
  if (Number.isNaN(Date.parse(trimmed))) {
    return undefined;
  }
  return trimmed;
}

export type NormalizeProfileLinkUrlResult =
  { ok: true; url: string; hostname: string } | { ok: false; error: string };

export function normalizeProfileLinkUrl(
  raw: string,
): NormalizeProfileLinkUrlResult {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: false, error: '请填写有效的链接地址' };
  }
  if (trimmed.length > MAX_PROFILE_LINK_URL_LENGTH) {
    return {
      ok: false,
      error: `链接地址长度不能超过 ${MAX_PROFILE_LINK_URL_LENGTH} 个字符`,
    };
  }
  if (/\s/.test(trimmed)) {
    return { ok: false, error: '链接地址不能包含空格' };
  }
  if (trimmed.startsWith('//')) {
    return { ok: false, error: '外链仅支持 http:// 或 https:// 协议' };
  }

  const candidate = SCHEME_REGEX.test(trimmed) ? trimmed : `https://${trimmed}`;

  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    return {
      ok: false,
      error: '链接地址格式无效，请输入有效的 http/https 网址',
    };
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { ok: false, error: '外链仅支持 http:// 或 https:// 协议' };
  }

  const hostname = parsed.hostname.toLowerCase();
  if (
    !hostname ||
    !hostname.includes('.') ||
    hostname.startsWith('.') ||
    hostname.endsWith('.') ||
    hostname.includes('..')
  ) {
    return { ok: false, error: '链接地址格式无效，请输入完整的域名网址' };
  }

  const normalizedUrl = parsed.href;
  if (normalizedUrl.length > MAX_PROFILE_LINK_URL_LENGTH) {
    return {
      ok: false,
      error: `链接地址长度不能超过 ${MAX_PROFILE_LINK_URL_LENGTH} 个字符`,
    };
  }

  return { ok: true, url: normalizedUrl, hostname };
}

export type SanitizeProfileLinksResult =
  { ok: true; links: ProfileLink[] } | { ok: false; error: string };

export function sanitizeProfileLinks(raw: unknown): SanitizeProfileLinksResult {
  if (!Array.isArray(raw)) {
    return { ok: false, error: '外部链接参数必须为数组格式' };
  }
  if (raw.length > MAX_PROFILE_LINKS) {
    return {
      ok: false,
      error: `外部链接最多支持添加 ${MAX_PROFILE_LINKS} 组`,
    };
  }

  const seenUrls = new Set<string>();
  const links: ProfileLink[] = [];

  for (const item of raw) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      return { ok: false, error: '外部链接项格式无效' };
    }
    const record = item as { label?: unknown; url?: unknown };

    if (typeof record.url !== 'string') {
      return { ok: false, error: '请填写有效的链接地址' };
    }

    const urlResult = normalizeProfileLinkUrl(record.url);
    if (!urlResult.ok) {
      return { ok: false, error: urlResult.error };
    }

    let label = '';
    if (record.label !== undefined && record.label !== null) {
      if (typeof record.label !== 'string') {
        return { ok: false, error: '链接名称格式无效' };
      }
      label = record.label.trim();
      if (label.length > MAX_PROFILE_LINK_LABEL_LENGTH) {
        return {
          ok: false,
          error: `链接名称不能超过 ${MAX_PROFILE_LINK_LABEL_LENGTH} 个字符`,
        };
      }
    }

    if (!label) {
      label = urlResult.hostname
        .replace(/^www\./, '')
        .slice(0, MAX_PROFILE_LINK_LABEL_LENGTH);
    }

    const dedupKey = urlResult.url.toLowerCase();
    if (seenUrls.has(dedupKey)) {
      continue;
    }
    seenUrls.add(dedupKey);
    // Always strip any client-supplied verifiedAt to prevent verification spoofing.
    links.push({ label, url: urlResult.url });
  }

  return { ok: true, links };
}

export function parseProfileLinksJson(
  raw: string | null | undefined,
): ProfileLink[] {
  if (!raw || typeof raw !== 'string') return [];
  const trimmed = raw.trim();
  if (!trimmed || trimmed === '[]') return [];
  try {
    const parsed: unknown = JSON.parse(trimmed);
    if (!Array.isArray(parsed)) return [];
    const seenUrls = new Set<string>();
    const links: ProfileLink[] = [];
    for (const item of parsed) {
      if (links.length >= MAX_PROFILE_LINKS) break;
      if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
      const record = item as {
        label?: unknown;
        url?: unknown;
        verifiedAt?: unknown;
      };
      if (typeof record.url !== 'string') continue;
      const urlResult = normalizeProfileLinkUrl(record.url);
      if (!urlResult.ok) continue;
      const rawLabel =
        typeof record.label === 'string' ? record.label.trim() : '';
      const label = (
        rawLabel || urlResult.hostname.replace(/^www\./, '')
      ).slice(0, MAX_PROFILE_LINK_LABEL_LENGTH);
      const dedupKey = urlResult.url.toLowerCase();
      if (seenUrls.has(dedupKey)) continue;
      seenUrls.add(dedupKey);
      const verifiedAt = normalizeVerifiedAt(record.verifiedAt);
      links.push(
        verifiedAt
          ? { label, url: urlResult.url, verifiedAt }
          : { label, url: urlResult.url },
      );
    }
    return links;
  } catch {
    return [];
  }
}
