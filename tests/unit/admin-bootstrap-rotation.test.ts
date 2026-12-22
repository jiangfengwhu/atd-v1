import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { Hono } from 'hono';
import type { D1Database } from '@cloudflare/workers-types';
import type { AppEnv, Bindings } from '../../src/types';
import { ensureAdminConfig } from '../../src/lib/admin-config';
import { hashPasswordPBKDF2 } from '../../src/lib/crypto';
import { adminRoutes } from '../../src/routes/admin';

interface SqliteStatement {
  get(...params: unknown[]): unknown;
  all(...params: unknown[]): unknown[];
  run(...params: unknown[]): unknown;
}

interface SqliteDatabase {
  exec(sql: string): void;
  prepare(sql: string): SqliteStatement;
}

const require = createRequire(import.meta.url);
const { DatabaseSync } = require('node:sqlite') as {
  DatabaseSync: new (location: string) => SqliteDatabase;
};

function createSqliteD1Adapter(): D1Database {
  const sqlite = new DatabaseSync(':memory:');
  const migrationsDir = path.resolve(process.cwd(), 'migrations');
  const migrationFiles = fs
    .readdirSync(migrationsDir)
    .filter((f) => f.endsWith('.sql'))
    .sort();
  for (const file of migrationFiles) {
    sqlite.exec(fs.readFileSync(path.join(migrationsDir, file), 'utf8'));
  }

  class Statement {
    private params: unknown[] = [];
    constructor(private readonly sql: string) {}

    bind(...values: unknown[]) {
      this.params = values;
      return this;
    }

    async first<T = Record<string, unknown>>(): Promise<T | null> {
      const stmt = sqlite.prepare(this.sql);
      const row = stmt.get(...(this.params as never[])) as T | undefined;
      return row ?? null;
    }

    async all<T = Record<string, unknown>>(): Promise<{ results: T[]; success: boolean }> {
      const stmt = sqlite.prepare(this.sql);
      const rows = stmt.all(...(this.params as never[])) as T[];
      return { results: rows, success: true };
    }

    async run(): Promise<{ success: boolean }> {
      const stmt = sqlite.prepare(this.sql);
      stmt.run(...(this.params as never[]));
      return { success: true };
    }
  }

  const db = {
    prepare(sql: string) {
      return new Statement(sql);
    },
    async batch(statements: Statement[]) {
      const results = [];
      for (const stmt of statements) {
        results.push(await stmt.run());
      }
      return results;
    },
  };

  return db as unknown as D1Database;
}

function createAdminTestApp() {
  const app = new Hono<AppEnv>();
  app.route('/api/admin', adminRoutes);
  return app;
}

function extractCookie(res: Response): string {
  const setCookie = res.headers.get('set-cookie') ?? '';
  return setCookie.split(';')[0] ?? '';
}

test('fresh deployment without ADMIN_BOOTSTRAP_PASSWORD fails closed with HTTP 503', async () => {
  const db = createSqliteD1Adapter();
  const app = createAdminTestApp();
  const env: Bindings = { DB: db };

  // Non-admin callers reading site/email settings still succeed with empty password_hash
  const config = await ensureAdminConfig(db);
  assert.equal(config.password_hash, '');
  assert.equal(config.is_default_password, 0);
  assert.equal(config.site_name, 'dev社区');
  assert.equal(config.resend_from_email, 'onboarding@resend.dev');

  // Admin login with default credential must fail closed with 503
  const loginRes = await app.request(
    '/api/admin/login',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: 'admin' }),
    },
    env
  );
  assert.equal(loginRes.status, 503);
  assert.equal(extractCookie(loginRes), '');

  // Privileged routes reject unauthenticated requests with 401
  const settingsRes = await app.request('/api/admin/settings', {}, env);
  assert.equal(settingsRes.status, 401);
  const postsRes = await app.request('/api/admin/posts', {}, env);
  assert.equal(postsRes.status, 401);
});

test('fresh deployment with ADMIN_BOOTSTRAP_PASSWORD initializes non-default secret and allows login', async () => {
  const db = createSqliteD1Adapter();
  const app = createAdminTestApp();
  const bootstrapSecret = 'OperatorSecret#2026';

  // Even if a non-admin route touched admin_config first without the secret,
  // passing ADMIN_BOOTSTRAP_PASSWORD later initializes the empty password_hash.
  const preConfig = await ensureAdminConfig(db);
  assert.equal(preConfig.password_hash, '');

  const env: Bindings = { DB: db, ADMIN_BOOTSTRAP_PASSWORD: bootstrapSecret };

  // Hardcoded 'admin' password is rejected
  const wrongLogin = await app.request(
    '/api/admin/login',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: 'admin' }),
    },
    env
  );
  assert.equal(wrongLogin.status, 401);

  // Configured bootstrap password succeeds with is_default_password = 0
  const okLogin = await app.request(
    '/api/admin/login',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: bootstrapSecret }),
    },
    env
  );
  assert.equal(okLogin.status, 200);
  const loginJson = (await okLogin.json()) as { ok: boolean; mustChangeDefaultPassword: boolean };
  assert.equal(loginJson.ok, true);
  assert.equal(loginJson.mustChangeDefaultPassword, false);

  const cookie = extractCookie(okLogin);
  assert.ok(cookie.startsWith('admin_session='));

  const settingsRes = await app.request('/api/admin/settings', { headers: { Cookie: cookie } }, env);
  assert.equal(settingsRes.status, 200);

  const postsRes = await app.request('/api/admin/posts', { headers: { Cookie: cookie } }, env);
  assert.equal(postsRes.status, 200);
});

test('legacy is_default_password = 1 blocks privileged endpoints with 403 until rotated and forbids restoring admin', async () => {
  const db = createSqliteD1Adapter();
  const app = createAdminTestApp();
  const env: Bindings = { DB: db };

  // Simulate legacy database row still using default password 'admin'
  const legacyHash = await hashPasswordPBKDF2('admin');
  await db
    .prepare(
      `INSERT INTO admin_config
       (id, password_hash, is_default_password, resend_api_key, resend_from_email, site_name, failed_attempts, locked_until, updated_at)
       VALUES (1, ?, 1, '', 'onboarding@resend.dev', 'dev社区', 0, NULL, ?)`
    )
    .bind(legacyHash, new Date().toISOString())
    .run();

  // Operator can still authenticate to rotate the legacy default password
  const loginRes = await app.request(
    '/api/admin/login',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: 'admin' }),
    },
    env
  );
  assert.equal(loginRes.status, 200);
  const loginJson = (await loginRes.json()) as { ok: boolean; mustChangeDefaultPassword: boolean };
  assert.equal(loginJson.mustChangeDefaultPassword, true);

  const legacyCookie = extractCookie(loginRes);
  assert.ok(legacyCookie.startsWith('admin_session='));

  // /api/admin/me remains accessible for rotation status inspection
  const meRes = await app.request('/api/admin/me', { headers: { Cookie: legacyCookie } }, env);
  assert.equal(meRes.status, 200);
  const meJson = (await meRes.json()) as {
    authenticated: boolean;
    mustChangeDefaultPassword: boolean;
  };
  assert.equal(meJson.authenticated, true);
  assert.equal(meJson.mustChangeDefaultPassword, true);

  // All privileged routes must return HTTP 403 while is_default_password = 1
  assert.equal(
    (await app.request('/api/admin/settings', { headers: { Cookie: legacyCookie } }, env)).status,
    403
  );
  assert.equal(
    (
      await app.request(
        '/api/admin/settings',
        {
          method: 'PUT',
          headers: { Cookie: legacyCookie, 'Content-Type': 'application/json' },
          body: JSON.stringify({ siteName: 'Blocked' }),
        },
        env
      )
    ).status,
    403
  );
  assert.equal(
    (await app.request('/api/admin/posts', { headers: { Cookie: legacyCookie } }, env)).status,
    403
  );
  assert.equal(
    (
      await app.request(
        '/api/admin/posts/post-1',
        { method: 'DELETE', headers: { Cookie: legacyCookie } },
        env
      )
    ).status,
    403
  );
  assert.equal(
    (await app.request('/api/admin/feedback-tickets', { headers: { Cookie: legacyCookie } }, env))
      .status,
    403
  );
  assert.equal(
    (
      await app.request(
        '/api/admin/feedback-tickets/ticket-1/reply',
        {
          method: 'POST',
          headers: { Cookie: legacyCookie, 'Content-Type': 'application/json' },
          body: JSON.stringify({ status: 'confirmed', content: 'test' }),
        },
        env
      )
    ).status,
    403
  );

  // Reject restoring 'admin' and reject passwords shorter than 12 characters
  const restoreDefaultRes = await app.request(
    '/api/admin/password',
    {
      method: 'POST',
      headers: { Cookie: legacyCookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({ currentPassword: 'admin', newPassword: 'admin' }),
    },
    env
  );
  assert.equal(restoreDefaultRes.status, 400);

  const shortPwdRes = await app.request(
    '/api/admin/password',
    {
      method: 'POST',
      headers: { Cookie: legacyCookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({ currentPassword: 'admin', newPassword: 'short11char' }),
    },
    env
  );
  assert.equal(shortPwdRes.status, 400);

  // Rotate to a compliant >= 12-char password
  const rotatedPassword = 'RotatedStrong#2026';
  const rotateRes = await app.request(
    '/api/admin/password',
    {
      method: 'POST',
      headers: { Cookie: legacyCookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({ currentPassword: 'admin', newPassword: rotatedPassword }),
    },
    env
  );
  assert.equal(rotateRes.status, 200);
  const rotatedCookie = extractCookie(rotateRes);
  assert.ok(rotatedCookie.startsWith('admin_session='));
  assert.notEqual(rotatedCookie, legacyCookie);

  // Previous session is invalidated
  assert.equal(
    (await app.request('/api/admin/settings', { headers: { Cookie: legacyCookie } }, env)).status,
    401
  );

  // Privileged routes are now unlocked with the rotated session
  const meAfter = await app.request('/api/admin/me', { headers: { Cookie: rotatedCookie } }, env);
  assert.equal(meAfter.status, 200);
  const meAfterJson = (await meAfter.json()) as {
    authenticated: boolean;
    mustChangeDefaultPassword: boolean;
  };
  assert.equal(meAfterJson.authenticated, true);
  assert.equal(meAfterJson.mustChangeDefaultPassword, false);

  assert.equal(
    (await app.request('/api/admin/settings', { headers: { Cookie: rotatedCookie } }, env)).status,
    200
  );
  assert.equal(
    (await app.request('/api/admin/posts', { headers: { Cookie: rotatedCookie } }, env)).status,
    200
  );
  assert.equal(
    (await app.request('/api/admin/feedback-tickets', { headers: { Cookie: rotatedCookie } }, env))
      .status,
    200
  );

  // Cannot restore 'admin' after rotation either
  const restoreAfterRes = await app.request(
    '/api/admin/password',
    {
      method: 'POST',
      headers: { Cookie: rotatedCookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({ currentPassword: rotatedPassword, newPassword: 'admin' }),
    },
    env
  );
  assert.equal(restoreAfterRes.status, 400);
});
