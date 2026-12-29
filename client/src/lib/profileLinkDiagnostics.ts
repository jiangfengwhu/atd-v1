import {
  isProfileLinkUrlItem,
  normalizeProfileLinkUrl,
  type ProfileFieldType,
  type ProfileLink,
  type ProfileLinkVerificationResult,
  type ProfileLinkVerificationSummary,
  type ProfileLinkVerifyFailureCode,
} from '@shared/profile-links';

export interface EditableProfileLinkRow {
  key: string;
  label: string;
  url: string;
  type?: ProfileFieldType;
  typeLocked?: boolean;
  savedUrl?: string;
  savedType?: ProfileFieldType;
  verifiedAt?: string;
}

export interface ProfileLinkDiagnosticMessage {
  title: string;
  suggestion: string;
}

export interface ProfileLinkNoticeState {
  tone: 'success' | 'warning';
  message: string;
}

export function getNormalizedProfileLinkKey(rawUrl: string): string | null {
  const normalized = normalizeProfileLinkUrl(rawUrl);
  return normalized.ok ? normalized.url.toLowerCase() : null;
}

export function isEditableLinkRowUnchanged(
  row: Pick<EditableProfileLinkRow, 'url' | 'savedUrl' | 'type' | 'savedType'>,
): boolean {
  if (!row.savedUrl) return false;
  if (row.type && row.savedType && row.type !== row.savedType) {
    return false;
  }
  if (row.type === 'text' || row.savedType === 'text') {
    return row.url.trim() === row.savedUrl.trim();
  }
  const currentKey = getNormalizedProfileLinkKey(row.url);
  const savedKey = getNormalizedProfileLinkKey(row.savedUrl);
  if (currentKey && savedKey) {
    return currentKey === savedKey;
  }
  return row.url.trim().toLowerCase() === row.savedUrl.trim().toLowerCase();
}

export function getProfileLinkFailureDiagnostic(
  failureCode: ProfileLinkVerifyFailureCode,
  httpStatus?: number,
): ProfileLinkDiagnosticMessage {
  switch (failureCode) {
    case 'blocked_or_unsupported_url':
      return {
        title: '地址受安全策略限制',
        suggestion:
          '仅支持公网可访问的 http/https 标准端口（80/443）网址，不支持本地地址、内网 IP、非标准端口或包含账号密码的链接，请更换为公开网址后重试。',
      };
    case 'dns_error':
      return {
        title: 'DNS 解析或连接失败',
        suggestion:
          '无法解析目标域名或建立连接，请检查域名拼写是否正确、DNS 记录是否已生效并指向公网地址。',
      };
    case 'timeout':
      return {
        title: '请求超时（超过 3 秒）',
        suggestion:
          '目标站点在 3 秒内未完成响应，可能存在响应较慢或网络波动，请确认站点可正常访问后稍后点击「重新验证」。',
      };
    case 'redirect_error':
      return {
        title: '重定向异常',
        suggestion:
          '目标地址存在重定向循环、跳转地址无效或跳转次数超过 3 次限制，请直接填写最终落地页链接后重新保存。',
      };
    case 'http_error': {
      const statusLabel =
        typeof httpStatus === 'number' ? `HTTP ${httpStatus}` : 'HTTP 错误';
      if (httpStatus === 401 || httpStatus === 403 || httpStatus === 429) {
        return {
          title: `目标站点拒绝访问（${statusLabel}）`,
          suggestion:
            '目标站点拦截了验证请求（可能开启了防爬/WAF 策略或需要登录），请放行公开访问或更换为公开个人主页链接。',
        };
      }
      if (httpStatus === 404) {
        return {
          title: `目标页面不存在（${statusLabel}）`,
          suggestion: '请检查链接路径是否拼写正确，并确认页面可公开打开。',
        };
      }
      if (typeof httpStatus === 'number' && httpStatus >= 500) {
        return {
          title: `目标站点服务端异常（${statusLabel}）`,
          suggestion:
            '目标站点当前返回服务器错误，请待站点恢复后点击「重新验证」。',
        };
      }
      return {
        title: `目标站点返回错误状态（${statusLabel}）`,
        suggestion:
          '目标页面未返回正常的 2xx 响应，请确认链接可直接公开访问后重试。',
      };
    }
    case 'non_html':
      return {
        title: '目标页面非 HTML 文档',
        suggestion:
          '目标地址返回的不是 HTML 网页（如 JSON、图片或文件），无法检测 rel="me" 标签，请填写包含 HTML 源码的主页地址。',
      };
    case 'missing_rel_me':
      return {
        title: '未检测到 rel="me" 回链',
        suggestion:
          '页面可正常访问，但前 256 KiB 的 HTML 中未找到指向本主页的 <a rel="me"> 或 <link rel="me"> 标签。请复制下方回链代码添加到目标网页后点击「重新验证」。',
      };
  }
}

export function buildVerifySummaryNotice(
  summary: ProfileLinkVerificationSummary,
): ProfileLinkNoticeState | null {
  if (summary.total === 0) return null;
  if (summary.unverified === 0) {
    return {
      tone: 'success',
      message: `已完成验证：全部 ${summary.total} 条外链均已通过 rel="me" 归属校验。`,
    };
  }
  if (summary.verified > 0) {
    return {
      tone: 'warning',
      message: `已完成验证：${summary.verified}/${summary.total} 条已通过，${summary.unverified} 条未通过，请查看下方具体原因与排查建议。`,
    };
  }
  return {
    tone: 'warning',
    message: `已完成验证：0/${summary.total} 条通过，请查看下方各条外链的具体失败原因与排查建议。`,
  };
}

export function buildPostSaveUnverifiedNotice(
  failedCount: number,
  verifiedCount: number,
  totalCount: number,
): ProfileLinkNoticeState {
  const verifiedSuffix =
    verifiedCount > 0 ? `（当前已通过 ${verifiedCount}/${totalCount} 条）` : '';
  return {
    tone: 'warning',
    message: `个人资料已保存${verifiedSuffix}，但有 ${failedCount} 条新增或修改的外链未通过归属验证，请查看下方原因后修改，或点击「关闭」稍后处理。`,
  };
}

/**
 * Merges freshly verified saved links into the current editable draft rows
 * without discarding unsaved new rows, edited URLs, or edited labels.
 */
export function mergeVerifiedLinksIntoDraft<T extends EditableProfileLinkRow>(
  draftRows: T[],
  verifiedLinks: ProfileLink[],
): T[] {
  const verifiedByKey = new Map<string, ProfileLink>();
  for (const item of verifiedLinks) {
    if (!isProfileLinkUrlItem(item)) continue;
    const key = getNormalizedProfileLinkKey(item.url) ?? item.url.toLowerCase();
    verifiedByKey.set(key, item);
  }

  return draftRows.map((row) => {
    if (
      row.type === 'text' ||
      !isEditableLinkRowUnchanged(row) ||
      !row.savedUrl
    ) {
      return row;
    }
    const savedKey = getNormalizedProfileLinkKey(row.savedUrl);
    if (!savedKey) {
      return row;
    }
    const matched = verifiedByKey.get(savedKey);
    if (!matched) {
      return row;
    }
    return {
      ...row,
      verifiedAt: matched.verifiedAt,
    };
  });
}

function getRowReconciliationKey(item: {
  label: string;
  url: string;
  type?: ProfileFieldType;
  savedUrl?: string;
}): string | null {
  if (item.type !== 'text') {
    const urlKey =
      getNormalizedProfileLinkKey(item.url) ??
      (item.savedUrl ? getNormalizedProfileLinkKey(item.savedUrl) : null);
    if (urlKey) return `url:${urlKey}`;
  }
  const trimmedLabel = item.label.trim().toLowerCase();
  const trimmedVal = item.url.trim().toLowerCase();
  if (!trimmedLabel && !trimmedVal) return null;
  return `text:${trimmedLabel}\u0000${trimmedVal}`;
}

/**
 * Synchronizes local editable rows with persisted links returned by PATCH /profile
 * while preserving existing row keys for stable React reconciliation.
 */
export function syncSavedLinksPreservingKeys(
  draftRows: EditableProfileLinkRow[],
  savedLinks: ProfileLink[],
  createKey: () => string,
): EditableProfileLinkRow[] {
  const keysByRowKey = new Map<string, string[]>();
  for (const row of draftRows) {
    const key = getRowReconciliationKey(row);
    if (!key) continue;
    const queue = keysByRowKey.get(key) ?? [];
    queue.push(row.key);
    keysByRowKey.set(key, queue);
  }

  return savedLinks.map((item) => {
    const isUrl = isProfileLinkUrlItem(item);
    const resolvedType: ProfileFieldType = isUrl ? 'url' : 'text';
    const rowKey = getRowReconciliationKey({
      label: item.label,
      url: item.url,
      type: resolvedType,
    });
    const reusedKey = rowKey ? keysByRowKey.get(rowKey)?.shift() : undefined;
    return {
      key: reusedKey ?? createKey(),
      label: item.label,
      url: item.url,
      type: resolvedType,
      typeLocked: true,
      savedUrl: item.url,
      savedType: resolvedType,
      verifiedAt: isUrl ? item.verifiedAt : undefined,
    };
  });
}

export function mergeVerificationDiagnosticsMap(
  prev: Record<string, ProfileLinkVerificationResult>,
  results: ProfileLinkVerificationResult[] | undefined,
): Record<string, ProfileLinkVerificationResult> {
  if (!results || results.length === 0) return prev;
  const next = { ...prev };
  for (const item of results) {
    const key = getNormalizedProfileLinkKey(item.url) ?? item.url.toLowerCase();
    if (item.verified) {
      delete next[key];
    } else if (item.checked || item.failureCode) {
      next[key] = item;
    }
  }
  return next;
}

export function getFailedAddedOrModifiedLinks(
  prevSavedLinks: ProfileLink[],
  nextSavedLinks: ProfileLink[],
  verificationResults: ProfileLinkVerificationResult[] | undefined,
): ProfileLinkVerificationResult[] {
  const prevUrlKeys = new Set(
    prevSavedLinks
      .filter((item) => isProfileLinkUrlItem(item))
      .map(
        (item) =>
          getNormalizedProfileLinkKey(item.url) ?? item.url.toLowerCase(),
      ),
  );
  const addedOrModifiedKeys = new Set<string>();
  for (const item of nextSavedLinks) {
    if (!isProfileLinkUrlItem(item)) continue;
    const key = getNormalizedProfileLinkKey(item.url) ?? item.url.toLowerCase();
    if (!prevUrlKeys.has(key)) {
      addedOrModifiedKeys.add(key);
    }
  }
  if (addedOrModifiedKeys.size === 0) return [];

  return (verificationResults ?? []).filter((item) => {
    if (item.verified) return false;
    if (!item.checked && !item.failureCode) return false;
    const key = getNormalizedProfileLinkKey(item.url) ?? item.url.toLowerCase();
    return addedOrModifiedKeys.has(key);
  });
}
