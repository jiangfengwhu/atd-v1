import { ApiError, requestJson } from '@/lib/apiClient';

export type ExportCsvCategory =
  'follows' | 'blocks' | 'mutes' | 'muted_words' | 'lists';

export interface ExportStatusResponse {
  fullJson: {
    available: boolean;
    cooldownSeconds: number;
    retryAfterSeconds: number;
    nextAvailableAt: string | null;
    lastExportAt: string | null;
  };
  csv: {
    windowSeconds: number;
    maxPerWindow: number;
    categories: ExportCsvCategory[];
  };
}

export interface FullArchiveSummary {
  posts: number;
  postEditHistory: number;
  comments: number;
  commentReplies: number;
  bookmarks: number;
  likes: number;
  reposts: number;
  follows: number;
  followers: number;
  lists: number;
  listMembers: number;
  blocks: number;
  mutes: number;
  mutedWords: number;
  totalRecords: number;
  truncatedCategories: string[];
}

export interface FullArchiveDownloadResult {
  filename: string;
  exportedAt: string;
  schemaVersion: string;
  truncated: boolean;
  nextAvailableAt: string | null;
  summary: FullArchiveSummary | null;
}

export interface CsvDownloadResult {
  category: ExportCsvCategory;
  filename: string;
  recordCount: number;
  truncated: boolean;
}

export class ExportRateLimitError extends ApiError {
  retryAfterSeconds: number;
  nextAvailableAt: string | null;

  constructor(
    message: string,
    retryAfterSeconds: number,
    nextAvailableAt: string | null,
  ) {
    super(429, message);
    this.name = 'ExportRateLimitError';
    this.retryAfterSeconds = retryAfterSeconds;
    this.nextAvailableAt = nextAvailableAt;
  }
}

export function formatExportCooldown(seconds: number): string {
  const safe = Math.max(1, Math.ceil(seconds));
  if (safe < 60) {
    return `${safe} 秒`;
  }
  const minutes = Math.ceil(safe / 60);
  if (minutes < 60) {
    return `约 ${minutes} 分钟`;
  }
  const hours = Math.floor(minutes / 60);
  const remMinutes = minutes % 60;
  if (hours < 24) {
    return remMinutes > 0
      ? `约 ${hours} 小时 ${remMinutes} 分钟`
      : `约 ${hours} 小时`;
  }
  const days = Math.floor(hours / 24);
  const remHours = hours % 24;
  return remHours > 0 ? `约 ${days} 天 ${remHours} 小时` : `约 ${days} 天`;
}

export function formatExportDateTime(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function parseFilenameFromHeader(
  contentDisposition: string | null,
  fallback: string,
): string {
  if (!contentDisposition) return fallback;
  const utf8Match = /filename\*=UTF-8''([^;]+)/i.exec(contentDisposition);
  if (utf8Match?.[1]) {
    try {
      return decodeURIComponent(utf8Match[1]);
    } catch {
      return fallback;
    }
  }
  const quotedMatch = /filename="([^"]+)"/i.exec(contentDisposition);
  if (quotedMatch?.[1]) {
    return quotedMatch[1];
  }
  const plainMatch = /filename=([^;\s]+)/i.exec(contentDisposition);
  if (plainMatch?.[1]) {
    return plainMatch[1];
  }
  return fallback;
}

export function triggerBrowserDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.rel = 'noopener';
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 1500);
}

async function parseErrorResponse(res: Response): Promise<never> {
  let message = `导出失败 (${res.status})`;
  let retryAfterSeconds = 0;
  let nextAvailableAt: string | null = null;

  try {
    const payload = (await res.json()) as {
      error?: string;
      retryAfterSeconds?: number;
      nextAvailableAt?: string | null;
    };
    if (payload.error) {
      message = payload.error;
    }
    if (typeof payload.retryAfterSeconds === 'number') {
      retryAfterSeconds = payload.retryAfterSeconds;
    }
    if (typeof payload.nextAvailableAt === 'string') {
      nextAvailableAt = payload.nextAvailableAt;
    }
  } catch {
    // Fallback to HTTP status text / Retry-After header
  }

  if (res.status === 429) {
    if (!retryAfterSeconds) {
      const retryHeader = Number.parseInt(
        res.headers.get('Retry-After') ?? '0',
        10,
      );
      if (Number.isFinite(retryHeader) && retryHeader > 0) {
        retryAfterSeconds = retryHeader;
      }
    }
    throw new ExportRateLimitError(message, retryAfterSeconds, nextAvailableAt);
  }

  throw new ApiError(res.status, message);
}

export async function getExportStatus(): Promise<ExportStatusResponse> {
  return requestJson<ExportStatusResponse>('/api/exports/status');
}

export async function downloadFullArchive(): Promise<FullArchiveDownloadResult> {
  const res = await fetch('/api/exports/archive', {
    method: 'GET',
    credentials: 'same-origin',
  });

  if (!res.ok) {
    await parseErrorResponse(res);
  }

  const text = await res.text();
  const filename = parseFilenameFromHeader(
    res.headers.get('Content-Disposition'),
    'atd-personal-archive.json',
  );
  const blob = new Blob([text], { type: 'application/json; charset=utf-8' });
  triggerBrowserDownload(blob, filename);

  let parsedSummary: FullArchiveSummary | null = null;
  let exportedAt = new Date().toISOString();
  let schemaVersion = res.headers.get('X-Export-Schema-Version') ?? '1.0';
  let truncated = res.headers.get('X-Export-Truncated') === 'true';

  try {
    const parsed = JSON.parse(text) as {
      exportedAt?: string;
      schemaVersion?: string;
      truncated?: boolean;
      summary?: FullArchiveSummary;
    };
    if (parsed.exportedAt) exportedAt = parsed.exportedAt;
    if (parsed.schemaVersion) schemaVersion = parsed.schemaVersion;
    if (typeof parsed.truncated === 'boolean') truncated = parsed.truncated;
    if (parsed.summary) parsedSummary = parsed.summary;
  } catch {
    // Ignore parse error on client summary display; file was already downloaded.
  }

  return {
    filename,
    exportedAt,
    schemaVersion,
    truncated,
    nextAvailableAt: res.headers.get('X-Export-Next-Available-At'),
    summary: parsedSummary,
  };
}

export async function downloadCategoryCsv(
  category: ExportCsvCategory,
): Promise<CsvDownloadResult> {
  const res = await fetch(`/api/exports/csv/${encodeURIComponent(category)}`, {
    method: 'GET',
    credentials: 'same-origin',
  });

  if (!res.ok) {
    await parseErrorResponse(res);
  }

  const blob = await res.blob();
  const filename = parseFilenameFromHeader(
    res.headers.get('Content-Disposition'),
    `atd-${category}.csv`,
  );
  triggerBrowserDownload(blob, filename);

  const countHeader = Number.parseInt(
    res.headers.get('X-Export-Record-Count') ?? '0',
    10,
  );

  return {
    category,
    filename,
    recordCount: Number.isFinite(countHeader) ? countHeader : 0,
    truncated: res.headers.get('X-Export-Truncated') === 'true',
  };
}

export const MAX_IMPORT_CSV_BYTES = 1024 * 1024; // 1 MiB

export type CsvImportMode = 'merge' | 'overwrite';

export interface CsvImportIssue {
  lineNumber: number;
  kind: 'skipped' | 'failed';
  identifier: string;
  reason: string;
}

export interface CsvImportPreviewResponse {
  category: ExportCsvCategory;
  mode: CsvImportMode;
  headers: string[];
  summary: {
    totalRows: number;
    toAdd: number;
    toUpdate: number;
    toRequest: number;
    toSkip: number;
    toFail: number;
    toRemove: number;
  };
  issues: CsvImportIssue[];
  canApply: boolean;
}

export interface CsvImportExecuteResponse {
  category: ExportCsvCategory;
  mode: CsvImportMode;
  summary: {
    totalRows: number;
    imported: number;
    updated: number;
    requested: number;
    skipped: number;
    failed: number;
    removed: number;
  };
  issues: CsvImportIssue[];
  importedAt: string;
}

async function parseImportErrorResponse(res: Response): Promise<never> {
  let message = `导入失败 (${res.status})`;
  let retryAfterSeconds = 0;
  let nextAvailableAt: string | null = null;

  try {
    const payload = (await res.json()) as {
      error?: string;
      retryAfterSeconds?: number;
      nextAvailableAt?: string | null;
    };
    if (payload.error) {
      message = payload.error;
    }
    if (typeof payload.retryAfterSeconds === 'number') {
      retryAfterSeconds = payload.retryAfterSeconds;
    }
    if (typeof payload.nextAvailableAt === 'string') {
      nextAvailableAt = payload.nextAvailableAt;
    }
  } catch {
    // Fallback to HTTP status
  }

  if (res.status === 429) {
    if (!retryAfterSeconds) {
      const retryHeader = Number.parseInt(
        res.headers.get('Retry-After') ?? '0',
        10,
      );
      if (Number.isFinite(retryHeader) && retryHeader > 0) {
        retryAfterSeconds = retryHeader;
      }
    }
    throw new ExportRateLimitError(message, retryAfterSeconds, nextAvailableAt);
  }

  throw new ApiError(res.status, message);
}

export async function previewCategoryCsvImport(
  category: ExportCsvCategory,
  file: File,
  mode: CsvImportMode = 'merge',
): Promise<CsvImportPreviewResponse> {
  const formData = new FormData();
  formData.append('file', file);
  formData.append('mode', mode);

  const res = await fetch(
    `/api/imports/csv/${encodeURIComponent(category)}/preview`,
    {
      method: 'POST',
      credentials: 'same-origin',
      body: formData,
    },
  );

  if (!res.ok) {
    await parseImportErrorResponse(res);
  }

  return (await res.json()) as CsvImportPreviewResponse;
}

export async function importCategoryCsv(
  category: ExportCsvCategory,
  file: File,
  mode: CsvImportMode = 'merge',
): Promise<CsvImportExecuteResponse> {
  const formData = new FormData();
  formData.append('file', file);
  formData.append('mode', mode);

  const res = await fetch(`/api/imports/csv/${encodeURIComponent(category)}`, {
    method: 'POST',
    credentials: 'same-origin',
    body: formData,
  });

  if (!res.ok) {
    await parseImportErrorResponse(res);
  }

  return (await res.json()) as CsvImportExecuteResponse;
}

function escapeClientCsvCell(raw: string | number): string {
  const value = String(raw);
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  if (
    safe.includes(',') ||
    safe.includes('"') ||
    safe.includes('\n') ||
    safe.includes('\r')
  ) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function buildImportIssuesCsv(
  issues: readonly CsvImportIssue[],
): string {
  const lines = ['line_number,type,identifier,reason'];
  for (const issue of issues) {
    lines.push(
      [
        escapeClientCsvCell(issue.lineNumber),
        escapeClientCsvCell(issue.kind === 'failed' ? '失败' : '跳过'),
        escapeClientCsvCell(issue.identifier),
        escapeClientCsvCell(issue.reason),
      ].join(','),
    );
  }
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}
