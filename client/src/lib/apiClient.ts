export type * from '@/lib/apiTypes';

export type ApiErrorKind =
  'unauthorized' | 'timeout' | 'offline' | 'network' | 'aborted' | 'server';

export type SessionScope = 'community' | 'admin';

export interface UnauthorizedEvent {
  scope: SessionScope;
  url: string;
  message: string;
  timestamp: number;
}

type UnauthorizedListener = (event: UnauthorizedEvent) => void;

const DEFAULT_REQUEST_TIMEOUT_MS = 15_000;
export const UPLOAD_REQUEST_TIMEOUT_MS = 60_000;
export const UPLOAD_PROGRESS_THROTTLE_MS = 100;
const UNAUTHORIZED_DEDUP_WINDOW_MS = 2_000;

const UNAUTHORIZED_SKIP_PATHS = new Set([
  '/api/auth/me',
  '/api/auth/send-code',
  '/api/auth/verify-code',
  '/api/auth/accounts',
  '/api/auth/logout',
  '/api/admin/me',
  '/api/admin/login',
  '/api/admin/logout',
]);

const unauthorizedListeners: Record<SessionScope, Set<UnauthorizedListener>> = {
  community: new Set(),
  admin: new Set(),
};

const lastUnauthorizedAt: Record<SessionScope, number> = {
  community: 0,
  admin: 0,
};

function normalizeApiPathname(url: string): string {
  try {
    if (url.startsWith('http://') || url.startsWith('https://')) {
      return new URL(url).pathname;
    }
    const qIdx = url.indexOf('?');
    return qIdx >= 0 ? url.slice(0, qIdx) : url;
  } catch {
    return url;
  }
}

function resolveSessionScope(pathname: string): SessionScope {
  return pathname === '/api/admin' || pathname.startsWith('/api/admin/')
    ? 'admin'
    : 'community';
}

export function subscribeUnauthorized(
  scope: SessionScope,
  listener: UnauthorizedListener,
): () => void {
  unauthorizedListeners[scope].add(listener);
  return () => {
    unauthorizedListeners[scope].delete(listener);
  };
}

export function resetUnauthorizedThrottle(scope?: SessionScope): void {
  if (scope) {
    lastUnauthorizedAt[scope] = 0;
    return;
  }
  lastUnauthorizedAt.community = 0;
  lastUnauthorizedAt.admin = 0;
}

function dispatchUnauthorizedEvent(url: string, message: string): void {
  const pathname = normalizeApiPathname(url);
  if (UNAUTHORIZED_SKIP_PATHS.has(pathname)) {
    return;
  }
  const scope = resolveSessionScope(pathname);
  const now = Date.now();
  if (now - lastUnauthorizedAt[scope] < UNAUTHORIZED_DEDUP_WINDOW_MS) {
    return;
  }
  lastUnauthorizedAt[scope] = now;
  const event: UnauthorizedEvent = {
    scope,
    url: pathname,
    message,
    timestamp: now,
  };
  for (const listener of unauthorizedListeners[scope]) {
    try {
      listener(event);
    } catch (err) {
      console.error('Unauthorized listener error:', err);
    }
  }
}

export class ApiError extends Error {
  status: number;
  kind: ApiErrorKind;
  data?: Record<string, unknown>;
  constructor(
    status: number,
    message: string,
    kind?: ApiErrorKind,
    data?: Record<string, unknown>,
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.kind = kind ?? (status === 401 ? 'unauthorized' : 'server');
    this.data = data;
  }
}

export interface RequestJsonInit extends RequestInit {
  timeoutMs?: number;
  skipUnauthorizedEvent?: boolean;
}

export async function requestJson<T>(
  url: string,
  init?: RequestJsonInit,
): Promise<T> {
  const {
    timeoutMs: explicitTimeoutMs,
    skipUnauthorizedEvent = false,
    signal: externalSignal,
    ...fetchInit
  } = init ?? {};

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw new ApiError(0, '当前处于离线状态，请检查网络连接后重试', 'offline');
  }

  const isFormData = fetchInit.body instanceof FormData;
  const timeoutMs =
    explicitTimeoutMs ??
    (isFormData ? UPLOAD_REQUEST_TIMEOUT_MS : DEFAULT_REQUEST_TIMEOUT_MS);

  const controller = new AbortController();
  let timedOut = false;
  let timeoutId: ReturnType<typeof setTimeout> | null = null;

  const onExternalAbort = () => {
    controller.abort(externalSignal?.reason);
  };

  if (externalSignal) {
    if (externalSignal.aborted) {
      throw new ApiError(0, '请求已取消', 'aborted');
    }
    externalSignal.addEventListener('abort', onExternalAbort, { once: true });
  }

  if (timeoutMs > 0) {
    timeoutId = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, timeoutMs);
  }

  let res: Response;
  try {
    res = await fetch(url, {
      credentials: 'include',
      ...fetchInit,
      signal: controller.signal,
      headers: {
        ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
        ...fetchInit.headers,
      },
    });
  } catch (err) {
    if (err instanceof ApiError) {
      throw err;
    }
    if (timedOut) {
      throw new ApiError(0, '请求超时，请检查网络连接后重试', 'timeout');
    }
    if (externalSignal?.aborted) {
      throw new ApiError(0, '请求已取消', 'aborted');
    }
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      throw new ApiError(
        0,
        '当前处于离线状态，请检查网络连接后重试',
        'offline',
      );
    }
    throw new ApiError(0, '网络连接异常，请稍后重试', 'network');
  } finally {
    if (timeoutId !== null) {
      clearTimeout(timeoutId);
      timeoutId = null;
    }
    if (externalSignal) {
      externalSignal.removeEventListener('abort', onExternalAbort);
    }
  }

  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    const message =
      typeof data.error === 'string' ? data.error : `请求失败 (${res.status})`;
    if (res.status === 401) {
      if (!skipUnauthorizedEvent) {
        dispatchUnauthorizedEvent(url, message);
      }
      throw new ApiError(401, message, 'unauthorized', data);
    }
    throw new ApiError(res.status, message, 'server', data);
  }
  return data as T;
}

export interface UploadImageOptions {
  onProgress?: (percent: number) => void;
  signal?: AbortSignal;
  timeoutMs?: number;
  skipUnauthorizedEvent?: boolean;
}

export interface UploadedImageResponse {
  ok: true;
  id: string;
  url: string;
  mimeType: string;
  sizeBytes: number;
}

function isUploadedImageResponse(
  value: unknown,
): value is UploadedImageResponse {
  if (!value || typeof value !== 'object') {
    return false;
  }
  return (
    'ok' in value &&
    value.ok === true &&
    'id' in value &&
    typeof value.id === 'string' &&
    'url' in value &&
    typeof value.url === 'string' &&
    'mimeType' in value &&
    typeof value.mimeType === 'string' &&
    'sizeBytes' in value &&
    typeof value.sizeBytes === 'number'
  );
}

export function uploadImageWithXhr(
  file: File,
  options?: UploadImageOptions,
): Promise<UploadedImageResponse> {
  const {
    onProgress,
    signal,
    timeoutMs = UPLOAD_REQUEST_TIMEOUT_MS,
    skipUnauthorizedEvent = false,
  } = options ?? {};

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return Promise.reject(
      new ApiError(0, '当前处于离线状态，请检查网络连接后重试', 'offline'),
    );
  }

  if (signal?.aborted) {
    return Promise.reject(new ApiError(0, '请求已取消', 'aborted'));
  }

  return new Promise<UploadedImageResponse>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    let settled = false;
    let timedOut = false;
    let timeoutId: ReturnType<typeof setTimeout> | null = null;

    const cleanup = () => {
      if (timeoutId !== null) {
        clearTimeout(timeoutId);
        timeoutId = null;
      }
      if (signal) {
        signal.removeEventListener('abort', onExternalAbort);
      }
    };

    const settleResolve = (value: UploadedImageResponse) => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(value);
    };

    const settleReject = (err: ApiError) => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(err);
    };

    const onExternalAbort = () => {
      try {
        xhr.abort();
      } catch {
        // Ignore abort errors from already-closed XHR
      }
      settleReject(new ApiError(0, '请求已取消', 'aborted'));
    };

    if (signal) {
      signal.addEventListener('abort', onExternalAbort, { once: true });
    }

    if (timeoutMs > 0) {
      timeoutId = setTimeout(() => {
        timedOut = true;
        try {
          xhr.abort();
        } catch {
          // Ignore abort errors
        }
        settleReject(
          new ApiError(0, '请求超时，请检查网络连接后重试', 'timeout'),
        );
      }, timeoutMs);
    }

    xhr.open('POST', '/api/uploads', true);
    xhr.withCredentials = true;

    if (xhr.upload && onProgress) {
      let lastReportedPercent = -1;
      let lastReportedAt = Number.NEGATIVE_INFINITY;
      xhr.upload.onprogress = (event) => {
        if (settled) return;
        if (event.lengthComputable && event.total > 0) {
          const percent = Math.min(
            100,
            Math.max(0, Math.round((event.loaded / event.total) * 100)),
          );
          if (percent === lastReportedPercent) return;
          const now = Date.now();
          const isBoundary = percent === 0 || percent === 100;
          if (
            !isBoundary &&
            now - lastReportedAt < UPLOAD_PROGRESS_THROTTLE_MS
          ) {
            return;
          }
          lastReportedPercent = percent;
          lastReportedAt = now;
          onProgress(percent);
        }
      };
    }

    xhr.onload = () => {
      let data: Record<string, unknown> = {};
      if (xhr.responseText) {
        try {
          const parsed: unknown = JSON.parse(xhr.responseText);
          if (parsed && typeof parsed === 'object') {
            data = parsed as Record<string, unknown>;
          }
        } catch {
          data = {};
        }
      }

      if (xhr.status >= 200 && xhr.status < 300) {
        if (!isUploadedImageResponse(data)) {
          settleReject(new ApiError(xhr.status, '上传响应格式无效', 'server'));
          return;
        }
        settleResolve(data);
        return;
      }

      const message =
        typeof data.error === 'string'
          ? data.error
          : `请求失败 (${xhr.status})`;
      if (xhr.status === 401) {
        if (!skipUnauthorizedEvent) {
          dispatchUnauthorizedEvent('/api/uploads', message);
        }
        settleReject(new ApiError(401, message, 'unauthorized'));
        return;
      }
      settleReject(new ApiError(xhr.status, message, 'server'));
    };

    xhr.onerror = () => {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        settleReject(
          new ApiError(0, '当前处于离线状态，请检查网络连接后重试', 'offline'),
        );
        return;
      }
      settleReject(new ApiError(0, '网络连接异常，请稍后重试', 'network'));
    };

    xhr.onabort = () => {
      if (timedOut) {
        settleReject(
          new ApiError(0, '请求超时，请检查网络连接后重试', 'timeout'),
        );
        return;
      }
      settleReject(new ApiError(0, '请求已取消', 'aborted'));
    };

    xhr.ontimeout = () => {
      settleReject(
        new ApiError(0, '请求超时，请检查网络连接后重试', 'timeout'),
      );
    };

    const form = new FormData();
    form.append('file', file);
    try {
      xhr.send(form);
    } catch {
      settleReject(new ApiError(0, '网络连接异常，请稍后重试', 'network'));
    }
  });
}

export const uploadImage = (file: File, options?: UploadImageOptions) =>
  uploadImageWithXhr(file, options);
