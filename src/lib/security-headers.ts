import type { MiddlewareHandler } from 'hono';
import type { AppEnv } from '../types';
import { isHttpsRequest } from './cookies';

export const API_DEFAULT_CSP = "default-src 'none'; frame-ancestors 'none'";

export const SPA_CSP =
  "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data: blob: https:; connect-src 'self' ws: wss:; object-src 'none'; base-uri 'self'; frame-ancestors 'none'";

export const EMBED_HTML_CSP =
  "default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; img-src 'self' data: https:; font-src 'self'; connect-src 'none'; form-action 'none'; object-src 'none'; base-uri 'none'; frame-ancestors *";

export const HSTS_HEADER_VALUE = 'max-age=31536000; includeSubDomains';

export const SECURITY_HEADER_DEFAULTS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
} as const;

const EMBED_POST_PATH_PATTERN = /^\/embed\/posts\/[^/]+\/?$/;

export function isEmbedPostPath(reqUrl: string): boolean {
  try {
    const pathname = new URL(reqUrl).pathname;
    return EMBED_POST_PATH_PATTERN.test(pathname);
  } catch {
    return false;
  }
}

function isHtmlResponse(headers: Headers): boolean {
  const contentType = (headers.get('Content-Type') ?? '').toLowerCase();
  return contentType.includes('text/html');
}

function isSpaHtmlResponse(reqUrl: string, headers: Headers): boolean {
  let pathname = '';
  try {
    pathname = new URL(reqUrl).pathname;
  } catch {
    pathname = '';
  }
  if (pathname.startsWith('/api/')) {
    return false;
  }
  return isHtmlResponse(headers);
}

export function applySecurityHeaders(
  res: Response,
  reqUrl: string,
  reqHeaders: Headers,
): Response {
  if (res.status === 101) {
    return res;
  }

  const headers = new Headers(res.headers);
  const isEmbedPage = isEmbedPostPath(reqUrl);

  for (const [name, value] of Object.entries(SECURITY_HEADER_DEFAULTS)) {
    if (isEmbedPage && name === 'X-Frame-Options') {
      continue;
    }
    if (!headers.has(name)) {
      headers.set(name, value);
    }
  }

  if (isEmbedPage) {
    headers.delete('X-Frame-Options');
  }

  if (!headers.has('Content-Security-Policy')) {
    if (isEmbedPage && isHtmlResponse(headers)) {
      headers.set('Content-Security-Policy', EMBED_HTML_CSP);
    } else {
      headers.set(
        'Content-Security-Policy',
        isSpaHtmlResponse(reqUrl, headers) ? SPA_CSP : API_DEFAULT_CSP,
      );
    }
  }

  if (
    !headers.has('Strict-Transport-Security') &&
    isHttpsRequest(reqUrl, reqHeaders)
  ) {
    headers.set('Strict-Transport-Security', HSTS_HEADER_VALUE);
  }

  const body =
    res.status === 204 || res.status === 205 || res.status === 304
      ? null
      : res.body;

  return new Response(body, {
    status: res.status,
    statusText: res.statusText,
    headers,
  });
}

export const securityHeadersMiddleware: MiddlewareHandler<AppEnv> = async (
  c,
  next,
) => {
  await next();
  c.res = applySecurityHeaders(c.res, c.req.url, c.req.raw.headers);
};
