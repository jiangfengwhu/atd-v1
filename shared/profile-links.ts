export type ProfileFieldType = 'url' | 'text';

export interface ProfileLink {
  label: string;
  url: string;
  type?: ProfileFieldType;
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
export const MAX_PROFILE_FIELD_VALUE_LENGTH = MAX_PROFILE_LINK_URL_LENGTH;

const SCHEME_REGEX = /^[a-zA-Z][a-zA-Z0-9+.-]*:/;
const EXPLICIT_URL_PREFIX_REGEX = /^(?:https?:\/\/|www\.)/i;

function hasControlCharacter(value: string): boolean {
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code <= 0x1f || code === 0x7f) {
      return true;
    }
  }
  return false;
}
const UNSAFE_OR_UNSUPPORTED_SCHEMES = new Set([
  'javascript',
  'vbscript',
  'data',
  'file',
  'ftp',
  'ftps',
  'blob',
  'about',
  'view-source',
  'chrome',
  'edge',
]);
const ISO_TIMESTAMP_REGEX =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}:\d{2})$/;

function extractUriScheme(raw: string): string | null {
  const match = SCHEME_REGEX.exec(raw);
  if (!match) return null;
  return match[0].slice(0, -1).toLowerCase();
}

export function hasExplicitProfileUrlPrefix(raw: string): boolean {
  return EXPLICIT_URL_PREFIX_REGEX.test(raw.trim());
}

export function inferDefaultProfileFieldType(raw: string): ProfileFieldType {
  const trimmed = raw.trim();
  if (!trimmed || !EXPLICIT_URL_PREFIX_REGEX.test(trimmed)) {
    return 'text';
  }
  return normalizeProfileLinkUrl(trimmed).ok ? 'url' : 'text';
}

export function isProfileLinkUrlItem(
  item: Pick<ProfileLink, 'url' | 'type'>,
): boolean {
  if (item.type === 'text') return false;
  if (item.type === 'url') {
    return normalizeProfileLinkUrl(item.url).ok;
  }
  return (
    hasExplicitProfileUrlPrefix(item.url) &&
    normalizeProfileLinkUrl(item.url).ok
  );
}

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

type NormalizedProfileFieldItemResult =
  | { ok: true; kind: 'url'; url: string; hostname: string }
  | { ok: true; kind: 'text'; value: string }
  | { ok: false; error: string };

function normalizeProfileFieldValue(
  raw: string,
  explicitType?: ProfileFieldType,
): NormalizedProfileFieldItemResult {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: false, error: '请填写有效的资料内容或链接地址' };
  }
  if (trimmed.length > MAX_PROFILE_FIELD_VALUE_LENGTH) {
    return {
      ok: false,
      error: `字段内容长度不能超过 ${MAX_PROFILE_FIELD_VALUE_LENGTH} 个字符`,
    };
  }
  if (hasControlCharacter(trimmed)) {
    return { ok: false, error: '字段内容不能包含控制字符' };
  }
  if (trimmed.startsWith('//')) {
    return { ok: false, error: '外链仅支持 http:// 或 https:// 协议' };
  }

  const scheme = extractUriScheme(trimmed);
  if (scheme && UNSAFE_OR_UNSUPPORTED_SCHEMES.has(scheme)) {
    return { ok: false, error: '外链仅支持 http:// 或 https:// 协议' };
  }

  if (explicitType === 'text') {
    return { ok: true, kind: 'text', value: trimmed };
  }

  if (explicitType === 'url') {
    const urlResult = normalizeProfileLinkUrl(trimmed);
    if (!urlResult.ok) {
      return { ok: false, error: urlResult.error };
    }
    return {
      ok: true,
      kind: 'url',
      url: urlResult.url,
      hostname: urlResult.hostname,
    };
  }

  if (EXPLICIT_URL_PREFIX_REGEX.test(trimmed)) {
    const urlResult = normalizeProfileLinkUrl(trimmed);
    if (urlResult.ok) {
      return {
        ok: true,
        kind: 'url',
        url: urlResult.url,
        hostname: urlResult.hostname,
      };
    }

    if (scheme === 'http' || scheme === 'https') {
      return { ok: false, error: urlResult.error };
    }
  }

  return { ok: true, kind: 'text', value: trimmed };
}

export type SanitizeProfileLinksResult =
  { ok: true; links: ProfileLink[] } | { ok: false; error: string };

export function sanitizeProfileLinks(raw: unknown): SanitizeProfileLinksResult {
  if (!Array.isArray(raw)) {
    return { ok: false, error: '自定义资料字段参数必须为数组格式' };
  }
  if (raw.length > MAX_PROFILE_LINKS) {
    return {
      ok: false,
      error: `自定义资料字段最多支持添加 ${MAX_PROFILE_LINKS} 组`,
    };
  }

  const seenKeys = new Set<string>();
  const links: ProfileLink[] = [];

  for (const item of raw) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      return { ok: false, error: '自定义资料字段项格式无效' };
    }
    const record = item as {
      label?: unknown;
      url?: unknown;
      value?: unknown;
      type?: unknown;
    };

    let explicitType: ProfileFieldType | undefined;
    if (record.type !== undefined && record.type !== null) {
      if (record.type !== 'url' && record.type !== 'text') {
        return { ok: false, error: '自定义资料字段类型无效' };
      }
      explicitType = record.type;
    }

    const rawValue = record.url !== undefined ? record.url : record.value;
    if (typeof rawValue !== 'string') {
      return { ok: false, error: '请填写有效的资料内容或链接地址' };
    }

    const valueResult = normalizeProfileFieldValue(rawValue, explicitType);
    if (!valueResult.ok) {
      return { ok: false, error: valueResult.error };
    }

    let label = '';
    if (record.label !== undefined && record.label !== null) {
      if (typeof record.label !== 'string') {
        return { ok: false, error: '字段标签格式无效' };
      }
      label = record.label.trim();
      if (hasControlCharacter(label)) {
        return { ok: false, error: '字段标签不能包含控制字符' };
      }
      if (label.length > MAX_PROFILE_LINK_LABEL_LENGTH) {
        return {
          ok: false,
          error: `字段标签不能超过 ${MAX_PROFILE_LINK_LABEL_LENGTH} 个字符`,
        };
      }
    }

    if (valueResult.kind === 'url') {
      if (!label) {
        label = valueResult.hostname
          .replace(/^www\./, '')
          .slice(0, MAX_PROFILE_LINK_LABEL_LENGTH);
      }

      const dedupKey = `url:${valueResult.url.toLowerCase()}`;
      if (seenKeys.has(dedupKey)) {
        continue;
      }
      seenKeys.add(dedupKey);
      // Always strip any client-supplied verifiedAt to prevent verification spoofing.
      links.push({ label, url: valueResult.url });
    } else {
      if (!label) {
        return { ok: false, error: '纯文本资料字段请填写标签名称' };
      }
      const dedupKey = `text:${label.toLowerCase()}\u0000${valueResult.value.toLowerCase()}`;
      if (seenKeys.has(dedupKey)) {
        continue;
      }
      seenKeys.add(dedupKey);
      // Plain-text fields never carry verifiedAt.
      links.push({ label, url: valueResult.value, type: 'text' });
    }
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
    const seenKeys = new Set<string>();
    const links: ProfileLink[] = [];
    for (const item of parsed) {
      if (links.length >= MAX_PROFILE_LINKS) break;
      if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
      const record = item as {
        label?: unknown;
        url?: unknown;
        value?: unknown;
        type?: unknown;
        verifiedAt?: unknown;
      };
      const rawValue = record.url !== undefined ? record.url : record.value;
      if (typeof rawValue !== 'string') continue;

      const explicitType: ProfileFieldType | undefined =
        record.type === 'text' || record.type === 'url'
          ? record.type
          : undefined;
      const valueResult = normalizeProfileFieldValue(rawValue, explicitType);
      if (!valueResult.ok) continue;

      const rawLabel =
        typeof record.label === 'string' ? record.label.trim() : '';
      if (hasControlCharacter(rawLabel)) continue;

      if (valueResult.kind === 'url' && record.type !== 'text') {
        const label = (
          rawLabel || valueResult.hostname.replace(/^www\./, '')
        ).slice(0, MAX_PROFILE_LINK_LABEL_LENGTH);
        const dedupKey = `url:${valueResult.url.toLowerCase()}`;
        if (seenKeys.has(dedupKey)) continue;
        seenKeys.add(dedupKey);
        const verifiedAt = normalizeVerifiedAt(record.verifiedAt);
        links.push(
          verifiedAt
            ? { label, url: valueResult.url, verifiedAt }
            : { label, url: valueResult.url },
        );
      } else {
        const textValue =
          valueResult.kind === 'text' ? valueResult.value : rawValue.trim();
        const label = rawLabel.slice(0, MAX_PROFILE_LINK_LABEL_LENGTH);
        if (!label || !textValue) continue;
        const dedupKey = `text:${label.toLowerCase()}\u0000${textValue.toLowerCase()}`;
        if (seenKeys.has(dedupKey)) continue;
        seenKeys.add(dedupKey);
        links.push({ label, url: textValue, type: 'text' });
      }
    }
    return links;
  } catch {
    return [];
  }
}
