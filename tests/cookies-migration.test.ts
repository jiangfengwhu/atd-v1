import assert from 'node:assert/strict';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { Hono } from 'hono';
import { getPlatformProxy } from 'wrangler';
import { ensureAdminConfig } from '../src/lib/admin-config';
import {
  ADMIN_SESSION_COOKIE,
  MAX_VAULT_SESSIONS,
  parseSessionVaultCookie,
  serializeSessionVault,
  USER_SESSION_COOKIE,
  USER_SESSION_VAULT_COOKIE,
} from '../src/lib/cookies';
import { hashPasswordPBKDF2 } from '../src/lib/crypto';
import { adminRoutes } from '../src/routes/admin';
import { authRoutes } from '../src/routes/auth';
import type { AppEnv, Bindings } from '../src/types';

const app = new Hono<AppEnv>();
app.route('/api/auth', authRoutes);
app.route('/api/admin', adminRoutes);

function getSetCookies(res: Response): string[] {
  const headers = res.headers as Headers & { getSetCookie?: () => string[] };
  if (typeof headers.getSetCookie === 'function') {
    return headers.getSetCookie();
  }
  const single = res.headers.get('set-cookie');
  return single ? [single] : [];
}

function buildCookieHeader(setCookies: string[]): string {
  return setCookies.map((c) => c.split(';')[0]).join('; ');
}

describe('hono/cookie migration', () => {
  let proxy: Awaited<ReturnType<typeof getPlatformProxy<Bindings>>>;
  let env: Bindings;

  before(async () => {
    proxy = await getPlatformProxy<Bindings>({
      configPath: path.resolve('wrangler.toml'),
      persist: { path: path.resolve('.wrangler/state/v3') },
    });
    env = proxy.env;
  });

  after(async () => {
    await proxy.dispose();
  });

  it('parseSessionVaultCookie parses decoded vault values with dedup and cap', () => {
    assert.deepEqual(parseSessionVaultCookie(undefined), []);
    assert.deepEqual(parseSessionVaultCookie(''), []);

    const tokens = Array.from({ length: 7 }, (_, i) =>
      `${i.toString(16)}`.repeat(32),
    );
    const raw = [
      tokens[0],
      'invalid-token',
      tokens[1],
      tokens[0],
      ...tokens.slice(2),
    ].join('|');

    const parsed = parseSessionVaultCookie(raw);
    assert.equal(parsed.length, MAX_VAULT_SESSIONS);
    assert.deepEqual(parsed, tokens.slice(0, MAX_VAULT_SESSIONS));
    assert.equal(serializeSessionVault(parsed), parsed.join('|'));
  });

  it('handles missing and malformed Cookie headers safely', async () => {
    const resMissing = await app.request(
      'http://127.0.0.1:8787/api/auth/me',
      {},
      env,
    );
    assert.equal(resMissing.status, 200);
    assert.deepEqual(await resMissing.json(), {
      authenticated: false,
      user: null,
    });

    const resMalformed = await app.request(
      'http://127.0.0.1:8787/api/auth/me',
      {
        headers: {
          cookie: `${USER_SESSION_COOKIE}=%E0%A4%A; ${USER_SESSION_VAULT_COOKIE}=%ZZ|bad; broken`,
        },
      },
      env,
    );
    assert.equal(resMalformed.status, 200);
    assert.deepEqual(await resMalformed.json(), {
      authenticated: false,
      user: null,
    });

    const resAdminMalformed = await app.request(
      'http://127.0.0.1:8787/api/admin/me',
      {
        headers: { cookie: `${ADMIN_SESSION_COOKIE}=%E0%A4%A` },
      },
      env,
    );
    assert.equal(resAdminMalformed.status, 200);
    assert.deepEqual(await resAdminMalformed.json(), { authenticated: false });
  });

  it('supports user login, multi-account vault switch, and logout cookies', async () => {
    const suffix = crypto.randomUUID().slice(0, 8);
    const email1 = `cookie-u1-${suffix}@example.com`;
    const email2 = `cookie-u2-${suffix}@example.com`;

    const send1 = await app.request(
      'http://127.0.0.1:8787/api/auth/send-code',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: email1 }),
      },
      env,
    );
    assert.equal(send1.status, 200);
    const { devCode: code1 } = (await send1.json()) as { devCode: string };

    const verify1 = await app.request(
      'http://127.0.0.1:8787/api/auth/verify-code',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-forwarded-proto': 'https',
        },
        body: JSON.stringify({ email: email1, code: code1, nickname: 'U1' }),
      },
      env,
    );
    assert.equal(verify1.status, 200);
    const verify1Data = (await verify1.json()) as {
      ok: boolean;
      user: { id: string };
    };
    const cookies1 = getSetCookies(verify1);
    assert.equal(cookies1.length, 2);
    for (const c of cookies1) {
      assert.match(c, /Path=\//);
      assert.match(c, /HttpOnly/);
      assert.match(c, /SameSite=Lax/);
      assert.match(c, /Max-Age=2592000/);
      assert.match(c, /Secure/);
    }
    assert.ok(cookies1.some((c) => c.startsWith(`${USER_SESSION_COOKIE}=`)));
    assert.ok(
      cookies1.some((c) => c.startsWith(`${USER_SESSION_VAULT_COOKIE}=`)),
    );

    const cookieHeader1 = buildCookieHeader(cookies1);

    // Log in second account with existing vault cookie
    const send2 = await app.request(
      'http://127.0.0.1:8787/api/auth/send-code',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: email2 }),
      },
      env,
    );
    assert.equal(send2.status, 200);
    const { devCode: code2 } = (await send2.json()) as { devCode: string };

    const verify2 = await app.request(
      'http://127.0.0.1:8787/api/auth/verify-code',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: cookieHeader1,
        },
        body: JSON.stringify({ email: email2, code: code2, nickname: 'U2' }),
      },
      env,
    );
    assert.equal(verify2.status, 200);
    const verify2Data = (await verify2.json()) as {
      ok: boolean;
      user: { id: string };
    };
    const cookies2 = getSetCookies(verify2);
    assert.equal(cookies2.length, 2);
    for (const c of cookies2) {
      assert.doesNotMatch(c, /Secure/);
    }
    const cookieHeader2 = buildCookieHeader(cookies2);

    // Switch back to user 1
    const switchRes = await app.request(
      'http://127.0.0.1:8787/api/auth/switch',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: cookieHeader2,
        },
        body: JSON.stringify({ userId: verify1Data.user.id }),
      },
      env,
    );
    assert.equal(switchRes.status, 200);
    const switchCookies = getSetCookies(switchRes);
    assert.equal(switchCookies.length, 2);
    const switchedHeader = buildCookieHeader(switchCookies);

    const meRes = await app.request(
      'http://127.0.0.1:8787/api/auth/me',
      { headers: { cookie: switchedHeader } },
      env,
    );
    const meData = (await meRes.json()) as {
      authenticated: boolean;
      user: { id: string } | null;
    };
    assert.equal(meData.authenticated, true);
    assert.equal(meData.user?.id, verify1Data.user.id);

    // Logout all clears both cookies with matching attributes
    const logoutAllRes = await app.request(
      'http://127.0.0.1:8787/api/auth/logout',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: switchedHeader,
          'x-forwarded-proto': 'https',
        },
        body: JSON.stringify({ all: true }),
      },
      env,
    );
    assert.equal(logoutAllRes.status, 200);
    const clearCookies = getSetCookies(logoutAllRes);
    assert.equal(clearCookies.length, 2);
    for (const c of clearCookies) {
      assert.match(c, /Max-Age=0/);
      assert.match(c, /Path=\//);
      assert.match(c, /HttpOnly/);
      assert.match(c, /SameSite=Lax/);
      assert.match(c, /Secure/);
    }

    // Cleanup test users
    await env.DB.prepare('DELETE FROM users WHERE id IN (?, ?)')
      .bind(verify1Data.user.id, verify2Data.user.id)
      .run();
    await env.DB.prepare('DELETE FROM email_otps WHERE email IN (?, ?)')
      .bind(email1, email2)
      .run();
  });

  it('supports single-account and default logout fallback and final cookie clearing', async () => {
    const suffix = crypto.randomUUID().slice(0, 8);
    const email1 = `logout-u1-${suffix}@example.com`;
    const email2 = `logout-u2-${suffix}@example.com`;
    const email3 = `logout-u3-${suffix}@example.com`;

    const loginAccount = async (
      email: string,
      nickname: string,
      existingCookie?: string,
    ) => {
      const sendRes = await app.request(
        'http://127.0.0.1:8787/api/auth/send-code',
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ email }),
        },
        env,
      );
      assert.equal(sendRes.status, 200);
      const { devCode } = (await sendRes.json()) as { devCode: string };

      const verifyRes = await app.request(
        'http://127.0.0.1:8787/api/auth/verify-code',
        {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            ...(existingCookie ? { cookie: existingCookie } : {}),
          },
          body: JSON.stringify({ email, code: devCode, nickname }),
        },
        env,
      );
      assert.equal(verifyRes.status, 200);
      const data = (await verifyRes.json()) as {
        ok: boolean;
        user: { id: string };
      };
      return {
        userId: data.user.id,
        cookieHeader: buildCookieHeader(getSetCookies(verifyRes)),
      };
    };

    const u1 = await loginAccount(email1, 'L1');
    const u2 = await loginAccount(email2, 'L2', u1.cookieHeader);
    const u3 = await loginAccount(email3, 'L3', u2.cookieHeader);

    // 1. Logout a specific inactive account (requestedUserId branch with remaining accounts)
    const logoutSpecificRes = await app.request(
      'http://127.0.0.1:8787/api/auth/logout',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: u3.cookieHeader,
          'x-forwarded-proto': 'https',
        },
        body: JSON.stringify({ userId: u1.userId }),
      },
      env,
    );
    assert.equal(logoutSpecificRes.status, 200);
    const logoutSpecificData = (await logoutSpecificRes.json()) as {
      ok: boolean;
      activeUser: { id: string } | null;
      accounts: Array<{ id: string; isActive: boolean }>;
    };
    assert.equal(logoutSpecificData.ok, true);
    assert.equal(logoutSpecificData.activeUser?.id, u3.userId);
    assert.equal(logoutSpecificData.accounts.length, 2);
    const specificCookies = getSetCookies(logoutSpecificRes);
    assert.equal(specificCookies.length, 2);
    assert.ok(specificCookies[0].startsWith(`${USER_SESSION_COOKIE}=`));
    assert.ok(specificCookies[1].startsWith(`${USER_SESSION_VAULT_COOKIE}=`));
    for (const c of specificCookies) {
      assert.match(c, /Path=\//);
      assert.match(c, /HttpOnly/);
      assert.match(c, /SameSite=Lax/);
      assert.match(c, /Max-Age=2592000/);
      assert.match(c, /Secure/);
    }

    // 2. Default logout falls back to remaining account (u2)
    const afterSpecificHeader = buildCookieHeader(specificCookies);
    const logoutDefaultFallbackRes = await app.request(
      'http://127.0.0.1:8787/api/auth/logout',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: afterSpecificHeader,
        },
        body: JSON.stringify({}),
      },
      env,
    );
    assert.equal(logoutDefaultFallbackRes.status, 200);
    const fallbackData = (await logoutDefaultFallbackRes.json()) as {
      ok: boolean;
      activeUser: { id: string } | null;
      accounts: Array<{ id: string; isActive: boolean }>;
    };
    assert.equal(fallbackData.ok, true);
    assert.equal(fallbackData.activeUser?.id, u2.userId);
    assert.equal(fallbackData.accounts.length, 1);
    assert.equal(fallbackData.accounts[0].id, u2.userId);
    assert.equal(fallbackData.accounts[0].isActive, true);
    const fallbackCookies = getSetCookies(logoutDefaultFallbackRes);
    assert.equal(fallbackCookies.length, 2);
    assert.ok(fallbackCookies[0].startsWith(`${USER_SESSION_COOKIE}=`));
    assert.ok(fallbackCookies[1].startsWith(`${USER_SESSION_VAULT_COOKIE}=`));
    for (const c of fallbackCookies) {
      assert.match(c, /Path=\//);
      assert.match(c, /HttpOnly/);
      assert.match(c, /SameSite=Lax/);
      assert.match(c, /Max-Age=2592000/);
      assert.doesNotMatch(c, /Secure/);
    }

    // 3. Default logout on last remaining account clears both cookies
    const afterFallbackHeader = buildCookieHeader(fallbackCookies);
    const logoutLastRes = await app.request(
      'http://127.0.0.1:8787/api/auth/logout',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: afterFallbackHeader,
          'x-forwarded-proto': 'https',
        },
        body: JSON.stringify({}),
      },
      env,
    );
    assert.equal(logoutLastRes.status, 200);
    assert.deepEqual(await logoutLastRes.json(), {
      ok: true,
      activeUser: null,
      accounts: [],
    });
    const lastClearCookies = getSetCookies(logoutLastRes);
    assert.equal(lastClearCookies.length, 2);
    assert.ok(lastClearCookies[0].startsWith(`${USER_SESSION_COOKIE}=;`));
    assert.ok(lastClearCookies[1].startsWith(`${USER_SESSION_VAULT_COOKIE}=;`));
    for (const c of lastClearCookies) {
      assert.match(c, /Max-Age=0/);
      assert.match(c, /Path=\//);
      assert.match(c, /HttpOnly/);
      assert.match(c, /SameSite=Lax/);
      assert.match(c, /Secure/);
    }

    // Cleanup test users
    await env.DB.prepare('DELETE FROM users WHERE id IN (?, ?, ?)')
      .bind(u1.userId, u2.userId, u3.userId)
      .run();
    await env.DB.prepare('DELETE FROM email_otps WHERE email IN (?, ?, ?)')
      .bind(email1, email2, email3)
      .run();
  });

  it('supports admin login, session check, and logout cookie clearing', async () => {
    const testAdminPassword = 'CookieMigrationAdminPwd2026!';
    const existingCfg = await env.DB.prepare(
      'SELECT password_hash, is_default_password FROM admin_config WHERE id = 1',
    ).first<{ password_hash: string; is_default_password: number }>();

    await ensureAdminConfig(env.DB, testAdminPassword);
    await env.DB.prepare(
      'UPDATE admin_config SET password_hash = ?, is_default_password = 0, failed_attempts = 0, locked_until = NULL, updated_at = ? WHERE id = 1',
    )
      .bind(
        await hashPasswordPBKDF2(testAdminPassword),
        new Date().toISOString(),
      )
      .run();

    try {
      const loginRes = await app.request(
        'http://127.0.0.1:8787/api/admin/login',
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ password: testAdminPassword }),
        },
        env,
      );
      assert.equal(loginRes.status, 200);
      const loginCookies = getSetCookies(loginRes);
      assert.equal(loginCookies.length, 1);
      assert.ok(loginCookies[0].startsWith(`${ADMIN_SESSION_COOKIE}=`));
      assert.match(loginCookies[0], /Path=\//);
      assert.match(loginCookies[0], /HttpOnly/);
      assert.match(loginCookies[0], /SameSite=Lax/);
      assert.match(loginCookies[0], /Max-Age=86400/);

      const adminCookieHeader = buildCookieHeader(loginCookies);

      const meRes = await app.request(
        'http://127.0.0.1:8787/api/admin/me',
        { headers: { cookie: adminCookieHeader } },
        env,
      );
      assert.equal(meRes.status, 200);
      const meData = (await meRes.json()) as { authenticated: boolean };
      assert.equal(meData.authenticated, true);

      const logoutRes = await app.request(
        'http://127.0.0.1:8787/api/admin/logout',
        {
          method: 'POST',
          headers: {
            cookie: adminCookieHeader,
            'x-forwarded-proto': 'https',
          },
        },
        env,
      );
      assert.equal(logoutRes.status, 200);
      const clearCookies = getSetCookies(logoutRes);
      assert.equal(clearCookies.length, 1);
      assert.ok(clearCookies[0].startsWith(`${ADMIN_SESSION_COOKIE}=;`));
      assert.match(clearCookies[0], /Max-Age=0/);
      assert.match(clearCookies[0], /Path=\//);
      assert.match(clearCookies[0], /HttpOnly/);
      assert.match(clearCookies[0], /SameSite=Lax/);
      assert.match(clearCookies[0], /Secure/);

      const meAfterLogout = await app.request(
        'http://127.0.0.1:8787/api/admin/me',
        { headers: { cookie: adminCookieHeader } },
        env,
      );
      assert.deepEqual(await meAfterLogout.json(), { authenticated: false });
    } finally {
      if (existingCfg) {
        await env.DB.prepare(
          'UPDATE admin_config SET password_hash = ?, is_default_password = ?, updated_at = ? WHERE id = 1',
        )
          .bind(
            existingCfg.password_hash,
            existingCfg.is_default_password,
            new Date().toISOString(),
          )
          .run();
      } else {
        await env.DB.prepare('DELETE FROM admin_config WHERE id = 1').run();
      }
    }
  });
});
