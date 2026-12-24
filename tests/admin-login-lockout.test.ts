import assert from 'node:assert/strict';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import type { D1Database } from '@cloudflare/workers-types';
import { Hono } from 'hono';
import { getPlatformProxy } from 'wrangler';
import { ensureAdminConfig } from '../src/lib/admin-config';
import { ADMIN_SESSION_COOKIE } from '../src/lib/cookies';
import { hashPasswordPBKDF2 } from '../src/lib/crypto';
import { adminRoutes } from '../src/routes/admin';
import type { AppEnv } from '../src/types';

const app = new Hono<AppEnv>();
app.route('/api/admin', adminRoutes);

describe('Per-IP admin login lockout and expired counter reset', () => {
  let disposeProxy: () => Promise<void>;
  let db: D1Database;
  let originalPasswordHash = '';
  let originalIsDefaultPassword = 1;
  let hadOriginalAdminConfig = false;

  const adminPassword = 'StrongAdminLoginTest2026!';
  const ipA = '198.51.100.10';
  const ipB = '203.0.113.20';
  const ipC = '192.0.2.30';
  const ipD = '192.0.2.40';
  const ipStale = '192.0.2.99';

  async function postLogin(
    password: string,
    headersInit?: Record<string, string>,
    url = 'http://127.0.0.1/api/admin/login',
  ) {
    const headers = new Headers({
      'Content-Type': 'application/json',
      ...headersInit,
    });
    const req = new Request(url, {
      method: 'POST',
      headers,
      body: JSON.stringify({ password }),
    });
    return app.fetch(req, {
      DB: db,
      ADMIN_INITIAL_PASSWORD: adminPassword,
    } as AppEnv['Bindings']);
  }

  async function clearTestIps() {
    await db
      .prepare(
        `DELETE FROM admin_login_attempts
         WHERE ip_key IN (?, ?, ?, ?, ?, 'local-dev', 'unknown')`,
      )
      .bind(ipA, ipB, ipC, ipD, ipStale)
      .run();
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

    await ensureAdminConfig(db, adminPassword);
    const hash = await hashPasswordPBKDF2(adminPassword);
    await db
      .prepare(
        'UPDATE admin_config SET password_hash = ?, is_default_password = 0, failed_attempts = 0, locked_until = NULL, updated_at = ? WHERE id = 1',
      )
      .bind(hash, new Date().toISOString())
      .run();

    await clearTestIps();
  });

  after(async () => {
    try {
      await clearTestIps();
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

  it('isolates 8 failed attempts from IP A (429) without blocking IP B login (200)', async () => {
    await clearTestIps();

    // 8 invalid attempts from IP A -> each returns 401 and the 8th triggers lockout
    for (let i = 1; i <= 8; i += 1) {
      const res = await postLogin('wrong-password', {
        'CF-Connecting-IP': ipA,
      });
      assert.equal(res.status, 401, `Attempt ${i} from IP A should return 401`);
    }

    // 9th attempt from IP A (even with valid password) is blocked with 429
    const lockedRes = await postLogin(adminPassword, {
      'CF-Connecting-IP': ipA,
    });
    assert.equal(lockedRes.status, 429);

    // Spoofing X-Forwarded-For from IP A must NOT bypass IP A's lockout
    const spoofedRes = await postLogin(adminPassword, {
      'CF-Connecting-IP': ipA,
      'X-Forwarded-For': ipB,
    });
    assert.equal(spoofedRes.status, 429);

    // Global admin_config must remain untouched
    const cfg = await db
      .prepare(
        'SELECT failed_attempts, locked_until FROM admin_config WHERE id = 1',
      )
      .first<{ failed_attempts: number; locked_until: string | null }>();
    assert.equal(cfg?.failed_attempts, 0);
    assert.equal(cfg?.locked_until, null);

    // Legitimate login from IP B must succeed with 200
    const ipBRes = await postLogin(adminPassword, {
      'CF-Connecting-IP': ipB,
    });
    assert.equal(ipBRes.status, 200);
    const ipBJson = (await ipBRes.json()) as { ok: boolean };
    assert.equal(ipBJson.ok, true);

    // Clean up session created for IP B
    const setCookie = ipBRes.headers.get('set-cookie') ?? '';
    const token = setCookie.match(
      new RegExp(`${ADMIN_SESSION_COOKIE}=([^;]+)`),
    )?.[1];
    if (token) {
      await app.fetch(
        new Request('http://127.0.0.1/api/admin/logout', {
          method: 'POST',
          headers: { Cookie: `${ADMIN_SESSION_COOKIE}=${token}` },
        }),
        { DB: db } as AppEnv['Bindings'],
      );
    }

    // IP A must STILL be locked after IP B's successful login
    const stillLockedRes = await postLogin(adminPassword, {
      'CF-Connecting-IP': ipA,
    });
    assert.equal(stillLockedRes.status, 429);
  });

  it('resets failed_attempts to 1 instead of re-locking after locked_until expires', async () => {
    await clearTestIps();

    // Seed IP A as locked with 8 failed attempts whose lock has already expired
    const expiredIso = new Date(Date.now() - 10_000).toISOString();
    await db
      .prepare(
        `INSERT INTO admin_login_attempts (ip_key, failed_attempts, locked_until, updated_at)
         VALUES (?, 8, ?, ?)`,
      )
      .bind(ipA, expiredIso, expiredIso)
      .run();

    // 1st invalid attempt after cooldown expiry -> 401, count resets to 1, locked_until cleared
    const firstAfterExpiry = await postLogin('wrong-after-expiry-1', {
      'CF-Connecting-IP': ipA,
    });
    assert.equal(firstAfterExpiry.status, 401);

    const rowAfterFirst = await db
      .prepare(
        'SELECT failed_attempts, locked_until FROM admin_login_attempts WHERE ip_key = ?',
      )
      .bind(ipA)
      .first<{ failed_attempts: number; locked_until: string | null }>();
    assert.equal(rowAfterFirst?.failed_attempts, 1);
    assert.equal(rowAfterFirst?.locked_until, null);

    // 2nd invalid attempt after cooldown expiry -> still 401 (NOT 429), count increments to 2
    const secondAfterExpiry = await postLogin('wrong-after-expiry-2', {
      'CF-Connecting-IP': ipA,
    });
    assert.equal(secondAfterExpiry.status, 401);

    const rowAfterSecond = await db
      .prepare(
        'SELECT failed_attempts, locked_until FROM admin_login_attempts WHERE ip_key = ?',
      )
      .bind(ipA)
      .first<{ failed_attempts: number; locked_until: string | null }>();
    assert.equal(rowAfterSecond?.failed_attempts, 2);
    assert.equal(rowAfterSecond?.locked_until, null);
  });

  it('atomically counts concurrent failed attempts without losing increments', async () => {
    await clearTestIps();

    const responses = await Promise.all(
      Array.from({ length: 5 }, () =>
        postLogin('wrong-concurrent', { 'CF-Connecting-IP': ipC }),
      ),
    );
    for (const res of responses) {
      assert.equal(res.status, 401);
    }

    const row = await db
      .prepare(
        'SELECT failed_attempts, locked_until FROM admin_login_attempts WHERE ip_key = ?',
      )
      .bind(ipC)
      .first<{ failed_attempts: number; locked_until: string | null }>();
    assert.equal(row?.failed_attempts, 5);
    assert.equal(row?.locked_until, null);
  });

  it('clears current IP attempts and purges expired/stale rows on successful login', async () => {
    await clearTestIps();

    const expiredIso = new Date(Date.now() - 60_000).toISOString();
    const staleIso = new Date(Date.now() - 25 * 60 * 60 * 1000).toISOString();
    const activeLockIso = new Date(Date.now() + 300_000).toISOString();
    const nowIso = new Date().toISOString();

    await db.batch([
      db
        .prepare(
          'INSERT INTO admin_login_attempts (ip_key, failed_attempts, locked_until, updated_at) VALUES (?, 3, NULL, ?)',
        )
        .bind(ipB, nowIso),
      db
        .prepare(
          'INSERT INTO admin_login_attempts (ip_key, failed_attempts, locked_until, updated_at) VALUES (?, 8, ?, ?)',
        )
        .bind(ipD, expiredIso, expiredIso),
      db
        .prepare(
          'INSERT INTO admin_login_attempts (ip_key, failed_attempts, locked_until, updated_at) VALUES (?, 2, NULL, ?)',
        )
        .bind(ipStale, staleIso),
      db
        .prepare(
          'INSERT INTO admin_login_attempts (ip_key, failed_attempts, locked_until, updated_at) VALUES (?, 8, ?, ?)',
        )
        .bind(ipA, activeLockIso, nowIso),
    ]);

    const res = await postLogin(adminPassword, { 'CF-Connecting-IP': ipB });
    assert.equal(res.status, 200);

    // Current IP (ipB), expired lock (ipD), and stale row (ipStale) should be deleted
    const remaining = await db
      .prepare(
        'SELECT ip_key FROM admin_login_attempts WHERE ip_key IN (?, ?, ?, ?)',
      )
      .bind(ipA, ipB, ipD, ipStale)
      .all<{ ip_key: string }>();
    const keys = (remaining.results ?? []).map((r) => r.ip_key);
    assert.deepEqual(keys, [ipA]);
  });

  it('uses deterministic local-dev fallback when CF-Connecting-IP is absent and ignores X-Forwarded-For', async () => {
    await clearTestIps();

    const fail1 = await postLogin('wrong-local-1', {
      'X-Forwarded-For': '10.0.0.1',
    });
    assert.equal(fail1.status, 401);

    const fail2 = await postLogin('wrong-local-2', {
      'X-Forwarded-For': '10.0.0.2',
    });
    assert.equal(fail2.status, 401);

    // Both requests without CF-Connecting-IP should share the deterministic local-dev key
    const row = await db
      .prepare(
        'SELECT failed_attempts FROM admin_login_attempts WHERE ip_key = ?',
      )
      .bind('local-dev')
      .first<{ failed_attempts: number }>();
    assert.equal(row?.failed_attempts, 2);

    // And no rows should have been created for the spoofed X-Forwarded-For IPs
    const spoofed = await db
      .prepare(
        `SELECT COUNT(*) AS count FROM admin_login_attempts WHERE ip_key IN ('10.0.0.1', '10.0.0.2')`,
      )
      .first<{ count: number }>();
    assert.equal(Number(spoofed?.count ?? 0), 0);
  });
});
