import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import type {
  D1Database,
  D1PreparedStatement,
} from '@cloudflare/workers-types';
import { Hono } from 'hono';
import {
  API_DEFAULT_CSP,
  applySecurityHeaders,
  EMBED_HTML_CSP,
  HSTS_HEADER_VALUE,
  isEmbedPostPath,
  SPA_CSP,
  securityHeadersMiddleware,
} from '../src/lib/security-headers';
import { uploadRoutes } from '../src/routes/uploads';
import type { AppEnv } from '../src/types';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');

const PNG_1X1_BYTES = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49,
  0x48, 0x44, 0x52, 0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01, 0x08, 0x02,
  0x00, 0x00, 0x00, 0x90, 0x77, 0x53, 0xde, 0x00, 0x00, 0x00, 0x0c, 0x49, 0x44,
  0x41, 0x54, 0x08, 0xd7, 0x63, 0xf8, 0xcf, 0xc0, 0x00, 0x00, 0x03, 0x01, 0x01,
  0x00, 0x18, 0xdd, 0x8d, 0xb0, 0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e, 0x44,
  0xae, 0x42, 0x60, 0x82,
]);

function createMockUploadDb(): D1Database {
  const db = {
    prepare(query: string) {
      const makeStmt = (params: unknown[]) => ({
        query,
        params,
        bind(...values: unknown[]) {
          return makeStmt(values);
        },
        async first<T = unknown>(): Promise<T | null> {
          if (params[0] === 'img-1') {
            return {
              mime_type: 'image/png',
              data: PNG_1X1_BYTES,
            } as T;
          }
          return null;
        },
      });
      return makeStmt([]) as unknown as D1PreparedStatement;
    },
  } as unknown as D1Database;
  return db;
}

describe('Worker securityHeadersMiddleware & applySecurityHeaders', () => {
  it('attaches default security headers on HTTP API requests without HSTS', async () => {
    const app = new Hono<AppEnv>();
    app.use('*', securityHeadersMiddleware);
    app.get('/api/health', (c) => c.json({ ok: true }));

    const res = await app.fetch(
      new Request('http://127.0.0.1:8787/api/health'),
    );
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('X-Content-Type-Options'), 'nosniff');
    assert.equal(res.headers.get('X-Frame-Options'), 'DENY');
    assert.equal(
      res.headers.get('Referrer-Policy'),
      'strict-origin-when-cross-origin',
    );
    assert.equal(res.headers.get('Content-Security-Policy'), API_DEFAULT_CSP);
    assert.equal(res.headers.get('Strict-Transport-Security'), null);
  });

  it('attaches Strict-Transport-Security on HTTPS requests and X-Forwarded-Proto: https', async () => {
    const app = new Hono<AppEnv>();
    app.use('*', securityHeadersMiddleware);
    app.get('/api/health', (c) => c.json({ ok: true }));

    const directHttps = await app.fetch(
      new Request('https://example.com/api/health'),
    );
    assert.equal(
      directHttps.headers.get('Strict-Transport-Security'),
      HSTS_HEADER_VALUE,
    );

    const proxiedHttps = await app.fetch(
      new Request('http://127.0.0.1:8787/api/health', {
        headers: { 'X-Forwarded-Proto': 'https' },
      }),
    );
    assert.equal(
      proxiedHttps.headers.get('Strict-Transport-Security'),
      HSTS_HEADER_VALUE,
    );
  });

  it('preserves route-level stricter CSP on GET /api/uploads/:id', async () => {
    const app = new Hono<AppEnv>();
    app.use('*', securityHeadersMiddleware);
    app.route('/api/uploads', uploadRoutes);

    const res = await app.fetch(
      new Request('https://example.com/api/uploads/img-1'),
      { DB: createMockUploadDb() } as AppEnv['Bindings'],
    );
    assert.equal(res.status, 200);
    assert.equal(
      res.headers.get('Content-Security-Policy'),
      "default-src 'none'; sandbox",
    );
    assert.equal(res.headers.get('X-Content-Type-Options'), 'nosniff');
    assert.equal(res.headers.get('X-Frame-Options'), 'DENY');
    assert.equal(
      res.headers.get('Referrer-Policy'),
      'strict-origin-when-cross-origin',
    );
    assert.equal(
      res.headers.get('Strict-Transport-Security'),
      HSTS_HEADER_VALUE,
    );
  });

  it('does not modify or reconstruct WebSocket 101 upgrade responses', () => {
    const wsUpgradeRes = {
      status: 101,
      headers: new Headers({ Upgrade: 'websocket' }),
      body: null,
    } as unknown as Response;

    const result = applySecurityHeaders(
      wsUpgradeRes,
      'https://example.com/api/ws',
      new Headers(),
    );
    assert.strictEqual(result, wsUpgradeRes);
  });

  it('uses SPA_CSP fallback for non-API HTML responses while preserving existing CSP', async () => {
    const app = new Hono<AppEnv>();
    app.use('*', securityHeadersMiddleware);
    app.get('/', () => {
      return new Response('<!doctype html><html><body>hi</body></html>', {
        status: 200,
        headers: { 'Content-Type': 'text/html; charset=utf-8' },
      });
    });
    app.get('/custom-csp', () => {
      return new Response('<!doctype html><html><body>hi</body></html>', {
        status: 200,
        headers: {
          'Content-Type': 'text/html; charset=utf-8',
          'Content-Security-Policy': "default-src 'self'",
        },
      });
    });

    const homeRes = await app.fetch(new Request('http://127.0.0.1:8787/'));
    assert.equal(homeRes.headers.get('Content-Security-Policy'), SPA_CSP);
    assert.equal(homeRes.headers.get('X-Frame-Options'), 'DENY');
    assert.equal(homeRes.headers.get('X-Content-Type-Options'), 'nosniff');
    assert.equal(
      homeRes.headers.get('Referrer-Policy'),
      'strict-origin-when-cross-origin',
    );

    const customRes = await app.fetch(
      new Request('http://127.0.0.1:8787/custom-csp'),
    );
    assert.equal(
      customRes.headers.get('Content-Security-Policy'),
      "default-src 'self'",
    );
  });

  it('safely clones immutable response headers', () => {
    const redirectRes = Response.redirect(
      'https://example.com/topics/test',
      301,
    );
    const wrapped = applySecurityHeaders(
      redirectRes,
      'https://example.com/?tag=test',
      new Headers(),
    );
    assert.equal(wrapped.status, 301);
    assert.equal(
      wrapped.headers.get('Location'),
      'https://example.com/topics/test',
    );
    assert.equal(wrapped.headers.get('X-Content-Type-Options'), 'nosniff');
    assert.equal(wrapped.headers.get('X-Frame-Options'), 'DENY');
    assert.equal(
      wrapped.headers.get('Strict-Transport-Security'),
      HSTS_HEADER_VALUE,
    );
  });

  it('isolates iframe embedding headers strictly to /embed/posts/:id HTML responses', async () => {
    assert.equal(isEmbedPostPath('https://example.com/embed/posts/p1'), true);
    assert.equal(isEmbedPostPath('https://example.com/embed/posts/p1/'), true);
    assert.equal(isEmbedPostPath('https://example.com/embed/resize.js'), false);
    assert.equal(isEmbedPostPath('https://example.com/posts/p1'), false);
    assert.equal(isEmbedPostPath('https://example.com/api/oembed'), false);

    const app = new Hono<AppEnv>();
    app.use('*', securityHeadersMiddleware);
    app.get('/embed/posts/:id', (c) =>
      c.html('<!doctype html><html><body>embed</body></html>'),
    );
    app.get('/posts/:id', (c) =>
      c.html('<!doctype html><html><body>post</body></html>'),
    );
    app.get('/api/oembed', (c) => c.json({ type: 'rich' }));

    const embedRes = await app.fetch(
      new Request('https://example.com/embed/posts/p1?theme=dark'),
    );
    assert.equal(embedRes.headers.get('X-Frame-Options'), null);
    assert.equal(
      embedRes.headers.get('Content-Security-Policy'),
      EMBED_HTML_CSP,
    );
    assert.match(EMBED_HTML_CSP, /frame-ancestors \*/);
    assert.match(EMBED_HTML_CSP, /object-src 'none'/);
    assert.match(EMBED_HTML_CSP, /base-uri 'none'/);
    assert.equal(embedRes.headers.get('X-Content-Type-Options'), 'nosniff');

    const postRes = await app.fetch(
      new Request('https://example.com/posts/p1'),
    );
    assert.equal(postRes.headers.get('X-Frame-Options'), 'DENY');
    assert.equal(postRes.headers.get('Content-Security-Policy'), SPA_CSP);

    const oembedRes = await app.fetch(
      new Request('https://example.com/api/oembed'),
    );
    assert.equal(oembedRes.headers.get('X-Frame-Options'), 'DENY');
    assert.equal(
      oembedRes.headers.get('Content-Security-Policy'),
      API_DEFAULT_CSP,
    );
  });
});

describe('Static _headers and externalized theme-init.js configuration', () => {
  it('defines required SPA security headers without unsafe-eval in client/public/_headers', () => {
    const headersFile = fs.readFileSync(
      path.join(repoRoot, 'client', 'public', '_headers'),
      'utf8',
    );
    assert.match(headersFile, /^\/\*\s*$/m);
    assert.match(headersFile, /X-Content-Type-Options:\s*nosniff/);
    assert.match(headersFile, /X-Frame-Options:\s*DENY/);
    assert.match(
      headersFile,
      /Referrer-Policy:\s*strict-origin-when-cross-origin/,
    );
    assert.match(
      headersFile,
      /Strict-Transport-Security:\s*max-age=31536000;\s*includeSubDomains/,
    );
    assert.match(headersFile, /Content-Security-Policy:/);
    assert.match(headersFile, /script-src 'self'/);
    assert.match(
      headersFile,
      /style-src 'self' 'unsafe-inline' https:\/\/fonts\.googleapis\.com/,
    );
    assert.match(headersFile, /font-src 'self' https:\/\/fonts\.gstatic\.com/);
    assert.match(headersFile, /img-src 'self' data: blob: https:/);
    assert.match(headersFile, /connect-src 'self' ws: wss:/);
    assert.match(headersFile, /object-src 'none'/);
    assert.match(headersFile, /base-uri 'self'/);
    assert.match(headersFile, /frame-ancestors 'none'/);
    assert.doesNotMatch(headersFile, /unsafe-eval/);
  });

  it('defines tiered static asset Cache-Control rules in client/public/_headers', () => {
    const headersFile = fs.readFileSync(
      path.join(repoRoot, 'client', 'public', '_headers'),
      'utf8',
    );
    assert.match(
      headersFile,
      /^\/assets\/\*\r?\n\s+Cache-Control:\s*public,\s*max-age=31536000,\s*immutable\s*$/m,
    );
    assert.match(
      headersFile,
      /^\/avatars\/\*\r?\n\s+Cache-Control:\s*public,\s*max-age=604800,\s*stale-while-revalidate=86400\s*$/m,
    );
    assert.match(
      headersFile,
      /^\/og-default\.png\r?\n\s+Cache-Control:\s*public,\s*max-age=604800,\s*stale-while-revalidate=86400\s*$/m,
    );
    assert.match(
      headersFile,
      /^\/theme-init\.js\r?\n\s+Cache-Control:\s*public,\s*max-age=3600,\s*stale-while-revalidate=86400\s*$/m,
    );
  });

  it('externalizes theme initialization script from client/index.html to client/public/theme-init.js without blocking Google Fonts', () => {
    const indexHtml = fs.readFileSync(
      path.join(repoRoot, 'client', 'index.html'),
      'utf8',
    );
    const themeInitJs = fs.readFileSync(
      path.join(repoRoot, 'client', 'public', 'theme-init.js'),
      'utf8',
    );

    assert.match(indexHtml, /<script\s+src="\/theme-init\.js"><\/script>/);
    // No inline <script> without src attribute
    assert.doesNotMatch(indexHtml, /<script(?![^>]*\bsrc=)[^>]*>/i);
    // No render-blocking external Google Fonts preconnect or stylesheet links
    assert.doesNotMatch(indexHtml, /fonts\.googleapis\.com/i);
    assert.doesNotMatch(indexHtml, /fonts\.gstatic\.com/i);
    assert.match(themeInitJs, /dev-community-theme/);
  });
});
