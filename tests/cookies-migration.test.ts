import assert from 'node:assert/strict';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { Hono } from 'hono';
import { getPlatformProxy } from 'wrangler';
import {
  ADMIN_SESSION_COOKIE,
  MAX_VAULT_SESSIONS,
  parseSessionVaultCookie,
  serializeSessionVault,
  USER_SESSION_COOKIE,
  USER_SESSION_VAULT_COOKIE,
} from '../src/lib/cookies';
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

  it('supports admin login, session check, and logout cookie clearing', async () => {
    const loginRes = await app.request(
      'http://127.0.0.1:8787/api/admin/login',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ password: 'admin' }),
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
  });
});
