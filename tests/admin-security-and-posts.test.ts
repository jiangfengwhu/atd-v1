import assert from 'node:assert/strict';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import type { D1Database } from '@cloudflare/workers-types';
import { Hono } from 'hono';
import { getPlatformProxy } from 'wrangler';
import { ensureAdminConfig } from '../src/lib/admin-config';
import { ADMIN_SESSION_COOKIE } from '../src/lib/cookies';
import { hashPasswordPBKDF2, sha256Hex } from '../src/lib/crypto';
import { adminRoutes } from '../src/routes/admin';
import type { AppEnv } from '../src/types';

const app = new Hono<AppEnv>();
app.route('/api/admin', adminRoutes);

describe('Admin security hardening and offset-paginated post search', () => {
  let disposeProxy: () => Promise<void>;
  let db: D1Database;
  let originalPasswordHash = '';
  let originalIsDefaultPassword = 1;
  let hadOriginalAdminConfig = false;

  const prefix = `admsec_${Date.now()}`;
  const initialAdminPassword = 'InitialStrongPassword123!';
  const adminToken = `${prefix}_admin_token`;
  const userAId = `${prefix}_user_a`;
  const userBId = `${prefix}_user_b`;
  const userAEmail = `${prefix}_alpha@example.com`;
  const userBEmail = `${prefix}_beta@example.com`;
  const userANick = `AlphaNick_${prefix}`;
  const userBNick = `BetaNick_${prefix}`;
  const createdPostIds: string[] = [];

  async function requestAdmin(
    pathname: string,
    options?: {
      method?: string;
      body?: unknown;
      authenticated?: boolean;
      cookieToken?: string;
      initialPassword?: string;
    },
  ) {
    const headers = new Headers();
    if (options?.authenticated !== false) {
      headers.set(
        'Cookie',
        `${ADMIN_SESSION_COOKIE}=${options?.cookieToken ?? adminToken}`,
      );
    }
    if (options?.body !== undefined) {
      headers.set('Content-Type', 'application/json');
    }
    const req = new Request(`http://127.0.0.1${pathname}`, {
      method: options?.method ?? 'GET',
      headers,
      ...(options?.body !== undefined
        ? { body: JSON.stringify(options.body) }
        : {}),
    });
    return app.fetch(req, {
      DB: db,
      ...(options?.initialPassword !== undefined
        ? { ADMIN_INITIAL_PASSWORD: options.initialPassword }
        : {}),
    } as AppEnv['Bindings']);
  }

  before(async () => {
    const proxy = await getPlatformProxy<{ DB: D1Database }>({
      configPath: path.resolve(process.cwd(), 'wrangler.toml'),
      persist: { path: path.resolve(process.cwd(), '.wrangler/state/v3') },
    });
    disposeProxy = proxy.dispose;
    db = proxy.env.DB;

    const existingCfg = await db
      .prepare(
        'SELECT password_hash, is_default_password FROM admin_config WHERE id = 1',
      )
      .first<{ password_hash: string; is_default_password: number }>();
    if (existingCfg) {
      hadOriginalAdminConfig = true;
      originalPasswordHash = existingCfg.password_hash;
      originalIsDefaultPassword = existingCfg.is_default_password;
    }

    const now = new Date().toISOString();
    const initialHash = await hashPasswordPBKDF2(initialAdminPassword);
    await ensureAdminConfig(db, initialAdminPassword);
    await db
      .prepare(
        'UPDATE admin_config SET password_hash = ?, is_default_password = 0, failed_attempts = 0, locked_until = NULL, updated_at = ? WHERE id = 1',
      )
      .bind(initialHash, now)
      .run();
    const expiresAt = new Date(Date.now() + 3600_000).toISOString();
    const tokenHash = await sha256Hex(adminToken);

    await db
      .prepare(
        'INSERT INTO admin_sessions (id, token_hash, expires_at, created_at) VALUES (?, ?, ?, ?)',
      )
      .bind(`${prefix}_sess`, tokenHash, expiresAt, now)
      .run();

    await db
      .prepare(
        `INSERT INTO users (id, email, nickname, avatar_seed, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?), (?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        userAId,
        userAEmail,
        userANick,
        'seed-a',
        now,
        now,
        userBId,
        userBEmail,
        userBNick,
        'seed-b',
        now,
        now,
      )
      .run();

    // Seed 55 posts with deterministic descending timestamps
    const baseTime = Date.now() - 100_000;
    const statements = [];
    for (let i = 1; i <= 55; i += 1) {
      const id = `${prefix}_post_${String(i).padStart(3, '0')}`;
      createdPostIds.push(id);
      const authorId = i % 2 === 0 ? userBId : userAId;
      const createdAt = new Date(baseTime + i * 1000).toISOString();
      const content =
        i === 1
          ? `${prefix} oldest post 100%_wildcard_literal`
          : i === 2
            ? `${prefix} normal post two`
            : `${prefix} generated post number ${i}`;
      statements.push(
        db
          .prepare(
            `INSERT INTO posts (id, author_id, content, image_url, tags_json, likes_count, comments_count, created_at, updated_at)
             VALUES (?, ?, ?, '', '[]', 0, 0, ?, ?)`,
          )
          .bind(id, authorId, content, createdAt, createdAt),
      );
    }
    await db.batch(statements);
  });

  after(async () => {
    try {
      await db
        .prepare('DELETE FROM posts WHERE id LIKE ?')
        .bind(`${prefix}_post_%`)
        .run();
      await db
        .prepare('DELETE FROM users WHERE id IN (?, ?)')
        .bind(userAId, userBId)
        .run();
      await db
        .prepare('DELETE FROM admin_sessions WHERE id = ?')
        .bind(`${prefix}_sess`)
        .run();
      if (hadOriginalAdminConfig) {
        await db
          .prepare(
            'UPDATE admin_config SET password_hash = ?, is_default_password = ?, failed_attempts = 0, locked_until = NULL, updated_at = ? WHERE id = 1',
          )
          .bind(
            originalPasswordHash,
            originalIsDefaultPassword,
            new Date().toISOString(),
          )
          .run();
      } else {
        await db.prepare('DELETE FROM admin_config WHERE id = 1').run();
      }
    } finally {
      await disposeProxy();
    }
  });

  it('ensureAdminConfig fails closed without ADMIN_INITIAL_PASSWORD and bootstraps when secret is valid', async () => {
    const savedCfg = await db
      .prepare(
        'SELECT password_hash, is_default_password FROM admin_config WHERE id = 1',
      )
      .first<{ password_hash: string; is_default_password: number }>();

    try {
      // Fresh unconfigured database without ADMIN_INITIAL_PASSWORD
      await db.prepare('DELETE FROM admin_config WHERE id = 1').run();
      const unconfigured = await ensureAdminConfig(db);
      assert.equal(unconfigured.password_hash, '');
      assert.equal(unconfigured.is_default_password, 1);
      assert.equal(unconfigured.site_name, 'dev社区');

      // Login with hardcoded 'admin' must fail closed with 503
      const loginUnconfiguredRes = await requestAdmin('/api/admin/login', {
        method: 'POST',
        authenticated: false,
        body: { password: 'admin' },
      });
      assert.equal(loginUnconfiguredRes.status, 503);

      // Invalid ADMIN_INITIAL_PASSWORD ('admin' or < 12 chars) must still fail closed with 503
      const loginWeakEnvRes = await requestAdmin('/api/admin/login', {
        method: 'POST',
        authenticated: false,
        body: { password: 'admin' },
        initialPassword: 'admin',
      });
      assert.equal(loginWeakEnvRes.status, 503);

      const loginShortEnvRes = await requestAdmin('/api/admin/login', {
        method: 'POST',
        authenticated: false,
        body: { password: 'short123456' },
        initialPassword: 'short123456',
      });
      assert.equal(loginShortEnvRes.status, 503);

      // Valid ADMIN_INITIAL_PASSWORD (>= 12 chars) bootstraps the empty password_hash with is_default_password = 0
      const bootstrapSecret = 'BootstrapSecretPassword2026!';
      const loginBootstrappedRes = await requestAdmin('/api/admin/login', {
        method: 'POST',
        authenticated: false,
        body: { password: bootstrapSecret },
        initialPassword: bootstrapSecret,
      });
      assert.equal(loginBootstrappedRes.status, 200);
      const bootstrapJson = (await loginBootstrappedRes.json()) as {
        ok: boolean;
        mustChangeDefaultPassword: boolean;
      };
      assert.equal(bootstrapJson.ok, true);
      assert.equal(bootstrapJson.mustChangeDefaultPassword, false);

      const setCookieHeader =
        loginBootstrappedRes.headers.get('set-cookie') ?? '';
      const tokenMatch = setCookieHeader.match(
        new RegExp(`${ADMIN_SESSION_COOKIE}=([^;]+)`),
      );
      const bootstrappedToken = tokenMatch?.[1];
      assert.ok(bootstrappedToken);

      const settingsRes = await requestAdmin('/api/admin/settings', {
        cookieToken: bootstrappedToken,
      });
      assert.equal(settingsRes.status, 200);

      await requestAdmin('/api/admin/logout', {
        method: 'POST',
        cookieToken: bootstrappedToken,
      });
    } finally {
      if (savedCfg) {
        await db
          .prepare(
            'UPDATE admin_config SET password_hash = ?, is_default_password = ?, failed_attempts = 0, locked_until = NULL, updated_at = ? WHERE id = 1',
          )
          .bind(
            savedCfg.password_hash,
            savedCfg.is_default_password,
            new Date().toISOString(),
          )
          .run();
      }
    }
  });

  it('legacy default password session is blocked with 403 on all privileged routes until rotated via /password', async () => {
    const savedCfg = await db
      .prepare(
        'SELECT password_hash, is_default_password FROM admin_config WHERE id = 1',
      )
      .first<{ password_hash: string; is_default_password: number }>();

    try {
      // Simulate legacy deployment row initialized with 'admin' and is_default_password = 1
      const legacyAdminHash = await hashPasswordPBKDF2('admin');
      await db
        .prepare(
          'UPDATE admin_config SET password_hash = ?, is_default_password = 1, failed_attempts = 0, locked_until = NULL, updated_at = ? WHERE id = 1',
        )
        .bind(legacyAdminHash, new Date().toISOString())
        .run();

      const loginRes = await requestAdmin('/api/admin/login', {
        method: 'POST',
        authenticated: false,
        body: { password: 'admin' },
      });
      assert.equal(loginRes.status, 200);
      const loginJson = (await loginRes.json()) as {
        ok: boolean;
        mustChangeDefaultPassword: boolean;
      };
      assert.equal(loginJson.ok, true);
      assert.equal(loginJson.mustChangeDefaultPassword, true);

      const setCookieHeader = loginRes.headers.get('set-cookie') ?? '';
      const tokenMatch = setCookieHeader.match(
        new RegExp(`${ADMIN_SESSION_COOKIE}=([^;]+)`),
      );
      const legacyToken = tokenMatch?.[1];
      assert.ok(legacyToken);

      // /api/admin/me remains accessible so UI can detect mustChangeDefaultPassword
      const meRes = await requestAdmin('/api/admin/me', {
        cookieToken: legacyToken,
      });
      assert.equal(meRes.status, 200);
      assert.deepEqual(await meRes.json(), {
        authenticated: true,
        mustChangeDefaultPassword: true,
      });

      // All privileged admin routes must return 403 while is_default_password = 1
      const privilegedEndpoints: Array<{ method: string; path: string }> = [
        { method: 'GET', path: '/api/admin/settings' },
        { method: 'PUT', path: '/api/admin/settings' },
        { method: 'GET', path: '/api/admin/posts' },
        { method: 'DELETE', path: '/api/admin/posts/nonexistent' },
        { method: 'GET', path: '/api/admin/feedback-tickets' },
        {
          method: 'POST',
          path: '/api/admin/feedback-tickets/nonexistent/reply',
        },
        { method: 'GET', path: '/api/admin/trends/status' },
        { method: 'PUT', path: '/api/admin/trends/config' },
        { method: 'POST', path: '/api/admin/trends/sync' },
        { method: 'GET', path: '/api/admin/reports' },
        { method: 'PATCH', path: '/api/admin/reports/nonexistent' },
      ];
      for (const ep of privilegedEndpoints) {
        const res = await requestAdmin(ep.path, {
          method: ep.method,
          cookieToken: legacyToken,
        });
        assert.equal(
          res.status,
          403,
          `Expected 403 for legacy default-password session on ${ep.method} ${ep.path}`,
        );
      }

      // Reject resetting back to 'admin' or < 12 chars
      const resetAdminRes = await requestAdmin('/api/admin/password', {
        method: 'POST',
        cookieToken: legacyToken,
        body: { currentPassword: 'admin', newPassword: 'admin' },
      });
      assert.equal(resetAdminRes.status, 400);

      const shortPwdRes = await requestAdmin('/api/admin/password', {
        method: 'POST',
        cookieToken: legacyToken,
        body: { currentPassword: 'admin', newPassword: 'Short12345!' },
      });
      assert.equal(shortPwdRes.status, 400);

      // Rotating to a strong 12+ char password succeeds and unlocks privileged routes
      const rotateRes = await requestAdmin('/api/admin/password', {
        method: 'POST',
        cookieToken: legacyToken,
        body: {
          currentPassword: 'admin',
          newPassword: 'RotatedStrongPassword2026!',
        },
      });
      assert.equal(rotateRes.status, 200);
      const rotatedCookie = rotateRes.headers.get('set-cookie') ?? '';
      const rotatedToken = rotatedCookie.match(
        new RegExp(`${ADMIN_SESSION_COOKIE}=([^;]+)`),
      )?.[1];
      assert.ok(rotatedToken);

      const settingsAfterRotate = await requestAdmin('/api/admin/settings', {
        cookieToken: rotatedToken,
      });
      assert.equal(settingsAfterRotate.status, 200);

      await requestAdmin('/api/admin/logout', {
        method: 'POST',
        cookieToken: rotatedToken,
      });
    } finally {
      if (savedCfg) {
        await db
          .prepare(
            'UPDATE admin_config SET password_hash = ?, is_default_password = ?, failed_attempts = 0, locked_until = NULL, updated_at = ? WHERE id = 1',
          )
          .bind(
            savedCfg.password_hash,
            savedCfg.is_default_password,
            new Date().toISOString(),
          )
          .run();
      }
      // Restore test suite's shared adminToken session (deleted by password rotation)
      const tokenHash = await sha256Hex(adminToken);
      await db
        .prepare(
          'INSERT OR REPLACE INTO admin_sessions (id, token_hash, expires_at, created_at) VALUES (?, ?, ?, ?)',
        )
        .bind(
          `${prefix}_sess`,
          tokenHash,
          new Date(Date.now() + 3600_000).toISOString(),
          new Date().toISOString(),
        )
        .run();
    }
  });

  it('POST /api/admin/password rejects default password "admin" and invalid lengths', async () => {
    const restoreDefaultRes = await requestAdmin('/api/admin/password', {
      method: 'POST',
      body: { currentPassword: initialAdminPassword, newPassword: 'admin' },
    });
    assert.equal(restoreDefaultRes.status, 400);
    const restoreDefaultJson = (await restoreDefaultRes.json()) as {
      error: string;
    };
    assert.match(restoreDefaultJson.error, /admin/);

    const shortRes = await requestAdmin('/api/admin/password', {
      method: 'POST',
      body: {
        currentPassword: initialAdminPassword,
        newPassword: '12345678901',
      },
    });
    assert.equal(shortRes.status, 400);

    const longRes = await requestAdmin('/api/admin/password', {
      method: 'POST',
      body: {
        currentPassword: initialAdminPassword,
        newPassword: 'a'.repeat(129),
      },
    });
    assert.equal(longRes.status, 400);

    const missingCurRes = await requestAdmin('/api/admin/password', {
      method: 'POST',
      body: { currentPassword: '', newPassword: 'ValidPassword123' },
    });
    assert.equal(missingCurRes.status, 400);
  });

  it('POST /api/admin/password updates password and always sets is_default_password = 0', async () => {
    const okRes = await requestAdmin('/api/admin/password', {
      method: 'POST',
      body: {
        currentPassword: initialAdminPassword,
        newPassword: 'NewStrongPassword123!',
      },
    });
    assert.equal(okRes.status, 200);

    const cfg = await db
      .prepare('SELECT is_default_password FROM admin_config WHERE id = 1')
      .first<{ is_default_password: number }>();
    assert.equal(cfg?.is_default_password, 0);

    // Re-insert test session token since password change rotated sessions
    const tokenHash = await sha256Hex(adminToken);
    await db
      .prepare(
        'INSERT INTO admin_sessions (id, token_hash, expires_at, created_at) VALUES (?, ?, ?, ?)',
      )
      .bind(
        `${prefix}_sess`,
        tokenHash,
        new Date(Date.now() + 3600_000).toISOString(),
        new Date().toISOString(),
      )
      .run();

    // Still rejects attempting to change back to 'admin' even after password was updated
    const revertRes = await requestAdmin('/api/admin/password', {
      method: 'POST',
      body: { currentPassword: 'NewStrongPassword123!', newPassword: 'admin' },
    });
    assert.equal(revertRes.status, 400);
  });

  it('GET /api/admin/posts requires auth and stays backward compatible with no params', async () => {
    const unauthRes = await requestAdmin('/api/admin/posts', {
      authenticated: false,
    });
    assert.equal(unauthRes.status, 401);

    const defaultRes = await requestAdmin('/api/admin/posts');
    assert.equal(defaultRes.status, 200);
    const data = (await defaultRes.json()) as {
      posts: Array<{ id: string }>;
      total: number;
      hasMore: boolean;
    };
    assert.equal(data.posts.length, 20);
    assert.ok(data.total >= 55);
    assert.equal(data.hasMore, true);
  });

  it('GET /api/admin/posts supports offset pagination beyond 50 posts', async () => {
    const p1Res = await requestAdmin(
      `/api/admin/posts?q=${encodeURIComponent(prefix)}&limit=20&offset=0`,
    );
    assert.equal(p1Res.status, 200);
    const p1 = (await p1Res.json()) as {
      posts: Array<{ id: string }>;
      total: number;
      hasMore: boolean;
    };
    assert.equal(p1.total, 55);
    assert.equal(p1.posts.length, 20);
    assert.equal(p1.hasMore, true);

    const p2Res = await requestAdmin(
      `/api/admin/posts?q=${encodeURIComponent(prefix)}&limit=20&offset=20`,
    );
    const p2 = (await p2Res.json()) as {
      posts: Array<{ id: string }>;
      total: number;
      hasMore: boolean;
    };
    assert.equal(p2.total, 55);
    assert.equal(p2.posts.length, 20);
    assert.equal(p2.hasMore, true);

    const p3Res = await requestAdmin(
      `/api/admin/posts?q=${encodeURIComponent(prefix)}&limit=20&offset=40`,
    );
    const p3 = (await p3Res.json()) as {
      posts: Array<{ id: string }>;
      total: number;
      hasMore: boolean;
    };
    assert.equal(p3.total, 55);
    assert.equal(p3.posts.length, 15);
    assert.equal(p3.hasMore, false);

    const allIds = [...p1.posts, ...p2.posts, ...p3.posts].map((p) => p.id);
    assert.equal(new Set(allIds).size, 55);
    assert.equal(allIds[0], `${prefix}_post_055`);
    assert.equal(allIds[54], `${prefix}_post_001`);
  });

  it('GET /api/admin/posts searches content, author nickname, author email, and escapes LIKE wildcards', async () => {
    // Match by author nickname
    const nickRes = await requestAdmin(
      `/api/admin/posts?q=${encodeURIComponent(userBNick)}&limit=50`,
    );
    assert.equal(nickRes.status, 200);
    const nickData = (await nickRes.json()) as {
      posts: Array<{ author: { nickname: string } }>;
      total: number;
    };
    assert.equal(nickData.total, 27);
    assert.ok(nickData.posts.every((p) => p.author.nickname === userBNick));

    // Match by author email
    const emailRes = await requestAdmin(
      `/api/admin/posts?q=${encodeURIComponent(userAEmail)}&limit=50`,
    );
    assert.equal(emailRes.status, 200);
    const emailData = (await emailRes.json()) as {
      posts: Array<{ author: { email: string } }>;
      total: number;
    };
    assert.equal(emailData.total, 28);
    assert.ok(emailData.posts.every((p) => p.author.email === userAEmail));

    // Wildcard escaping: "100%_wildcard" should only match post_001
    const wildRes = await requestAdmin(
      `/api/admin/posts?q=${encodeURIComponent('100%_wildcard')}`,
    );
    assert.equal(wildRes.status, 200);
    const wildData = (await wildRes.json()) as {
      posts: Array<{ id: string }>;
      total: number;
    };
    assert.equal(wildData.total, 1);
    assert.equal(wildData.posts[0]?.id, `${prefix}_post_001`);
  });

  it('GET /api/admin/posts rejects invalid pagination params with 400', async () => {
    for (const qs of [
      'limit=0',
      'limit=51',
      'limit=abc',
      'offset=-1',
      'offset=1.5',
    ]) {
      const res = await requestAdmin(`/api/admin/posts?${qs}`);
      assert.equal(res.status, 400, `Expected 400 for query: ${qs}`);
    }
  });

  it('public/special admin routes work without auth and login/logout manage session cookie', async () => {
    const meUnauthRes = await requestAdmin('/api/admin/me', {
      authenticated: false,
    });
    assert.equal(meUnauthRes.status, 200);
    assert.deepEqual(await meUnauthRes.json(), { authenticated: false });

    const logoutUnauthRes = await requestAdmin('/api/admin/logout', {
      method: 'POST',
      authenticated: false,
    });
    assert.equal(logoutUnauthRes.status, 200);
    assert.deepEqual(await logoutUnauthRes.json(), { ok: true });

    // Login uses the updated password from the earlier password-change test
    const loginRes = await requestAdmin('/api/admin/login', {
      method: 'POST',
      authenticated: false,
      body: { password: 'NewStrongPassword123!' },
    });
    assert.equal(loginRes.status, 200);
    const loginJson = (await loginRes.json()) as {
      ok: boolean;
      mustChangeDefaultPassword: boolean;
    };
    assert.equal(loginJson.ok, true);

    const setCookieHeader = loginRes.headers.get('set-cookie') ?? '';
    assert.match(
      setCookieHeader,
      new RegExp(`${ADMIN_SESSION_COOKIE}=([^;]+)`),
    );
    assert.match(setCookieHeader, /HttpOnly/i);
    assert.match(setCookieHeader, /Path=\//i);
    assert.match(setCookieHeader, /SameSite=Lax/i);
    assert.match(setCookieHeader, /Max-Age=86400/i);

    const match = setCookieHeader.match(
      new RegExp(`${ADMIN_SESSION_COOKIE}=([^;]+)`),
    );
    const issuedToken = match?.[1];
    assert.ok(issuedToken, 'Expected login to issue session token cookie');

    const meAuthedRes = await requestAdmin('/api/admin/me', {
      cookieToken: issuedToken,
    });
    assert.equal(meAuthedRes.status, 200);
    const meAuthedJson = (await meAuthedRes.json()) as {
      authenticated: boolean;
    };
    assert.equal(meAuthedJson.authenticated, true);

    // Clean up issued session via logout
    const logoutRes = await requestAdmin('/api/admin/logout', {
      method: 'POST',
      cookieToken: issuedToken,
    });
    assert.equal(logoutRes.status, 200);

    const meAfterLogoutRes = await requestAdmin('/api/admin/me', {
      cookieToken: issuedToken,
    });
    assert.equal(meAfterLogoutRes.status, 200);
    assert.deepEqual(await meAfterLogoutRes.json(), { authenticated: false });
  });

  it('all 14 protected admin routes reject unauthenticated requests with 401 and unknown admin routes fail closed', async () => {
    const protectedEndpoints: Array<{ method: string; path: string }> = [
      { method: 'POST', path: '/api/admin/password' },
      { method: 'GET', path: '/api/admin/settings' },
      { method: 'PUT', path: '/api/admin/settings' },
      { method: 'GET', path: '/api/admin/posts' },
      { method: 'DELETE', path: '/api/admin/posts/nonexistent' },
      {
        method: 'DELETE',
        path: '/api/admin/posts/nonexistent/comments/nonexistent',
      },
      {
        method: 'DELETE',
        path: '/api/admin/posts/nonexistent/comments/nonexistent/replies/nonexistent',
      },
      { method: 'GET', path: '/api/admin/feedback-tickets' },
      { method: 'POST', path: '/api/admin/feedback-tickets/nonexistent/reply' },
      { method: 'GET', path: '/api/admin/trends/status' },
      { method: 'PUT', path: '/api/admin/trends/config' },
      { method: 'POST', path: '/api/admin/trends/sync' },
      { method: 'GET', path: '/api/admin/reports' },
      { method: 'PATCH', path: '/api/admin/reports/nonexistent' },
    ];

    for (const endpoint of protectedEndpoints) {
      const res = await requestAdmin(endpoint.path, {
        method: endpoint.method,
        authenticated: false,
      });
      assert.equal(
        res.status,
        401,
        `Expected 401 for unauthenticated ${endpoint.method} ${endpoint.path}`,
      );
      assert.deepEqual(await res.json(), { error: '未授权访问管理后台' });
    }

    const unknownUnauthRes = await requestAdmin('/api/admin/nonexistent', {
      authenticated: false,
    });
    assert.equal(unknownUnauthRes.status, 401);
    assert.deepEqual(await unknownUnauthRes.json(), {
      error: '未授权访问管理后台',
    });

    const unknownAuthedRes = await requestAdmin('/api/admin/nonexistent');
    assert.equal(unknownAuthedRes.status, 404);
  });

  it('POST /api/admin/password rotates sessions and sets valid session cookie', async () => {
    const changeRes = await requestAdmin('/api/admin/password', {
      method: 'POST',
      body: {
        currentPassword: 'NewStrongPassword123!',
        newPassword: 'AnotherStrongPassword456!',
      },
    });
    assert.equal(changeRes.status, 200);
    assert.deepEqual(await changeRes.json(), { ok: true });

    const setCookieHeader = changeRes.headers.get('set-cookie') ?? '';
    assert.match(
      setCookieHeader,
      new RegExp(`${ADMIN_SESSION_COOKIE}=([^;]+)`),
    );
    assert.match(setCookieHeader, /HttpOnly/i);
    assert.match(setCookieHeader, /Path=\//i);
    assert.match(setCookieHeader, /SameSite=Lax/i);
    assert.match(setCookieHeader, /Max-Age=86400/i);

    const match = setCookieHeader.match(
      new RegExp(`${ADMIN_SESSION_COOKIE}=([^;]+)`),
    );
    const rotatedToken = match?.[1];
    assert.ok(rotatedToken, 'Expected password change to issue rotated cookie');

    // Old token must be invalidated
    const oldTokenRes = await requestAdmin('/api/admin/settings');
    assert.equal(oldTokenRes.status, 401);

    // Rotated token must authenticate protected endpoints
    const rotatedTokenRes = await requestAdmin('/api/admin/settings', {
      cookieToken: rotatedToken,
    });
    assert.equal(rotatedTokenRes.status, 200);

    // Clean up rotated session
    const logoutRes = await requestAdmin('/api/admin/logout', {
      method: 'POST',
      cookieToken: rotatedToken,
    });
    assert.equal(logoutRes.status, 200);
  });
});
