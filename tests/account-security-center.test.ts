import assert from 'node:assert/strict';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import type { D1Database } from '@cloudflare/workers-types';
import { Hono } from 'hono';
import { getPlatformProxy } from 'wrangler';
import { parseSessionDeviceMeta } from '../src/lib/account-security';
import {
  USER_SESSION_COOKIE,
  USER_SESSION_VAULT_COOKIE,
} from '../src/lib/cookies';
import { randomTokenHex, sha256Hex } from '../src/lib/crypto';
import {
  OFFICIAL_FEEDBACK_EMAIL,
  OFFICIAL_FEEDBACK_USER_ID,
} from '../src/lib/official';
import { authRoutes, getSessionUserForNotifications } from '../src/routes/auth';
import { userRoutes } from '../src/routes/users';
import type { AppEnv } from '../src/types';

const app = new Hono<AppEnv>();
app.route('/api/auth', authRoutes);
app.route('/api/users', userRoutes);

function extractCookies(res: Response): Record<string, string> {
  const out: Record<string, string> = {};
  const headers = res.headers as Headers & { getSetCookie?: () => string[] };
  const setCookies =
    typeof headers.getSetCookie === 'function'
      ? headers.getSetCookie()
      : [res.headers.get('set-cookie') ?? ''].filter(Boolean);
  for (const raw of setCookies) {
    const firstPart = raw.split(';')[0] ?? '';
    const eqIdx = firstPart.indexOf('=');
    if (eqIdx <= 0) continue;
    const name = firstPart.slice(0, eqIdx).trim();
    const val = firstPart.slice(eqIdx + 1).trim();
    out[name] = val;
  }
  return out;
}

function toCookieHeader(cookies: Record<string, string>): string {
  return Object.entries(cookies)
    .filter(([, v]) => Boolean(v))
    .map(([k, v]) => `${k}=${v}`)
    .join('; ');
}

describe('Account Security Center backend APIs', () => {
  let disposeProxy: () => Promise<void>;
  let db: D1Database;
  let originalResendKey = '';

  const prefix = `acct_sec_${Date.now()}`;
  const createdEmails: string[] = [];
  const createdUserIds: string[] = [];

  async function apiFetch(
    pathAndQuery: string,
    options: {
      method?: string;
      body?: unknown;
      cookies?: Record<string, string>;
      userAgent?: string;
    } = {},
  ): Promise<Response> {
    const headers: Record<string, string> = {};
    if (options.body !== undefined) {
      headers['Content-Type'] = 'application/json';
    }
    if (options.cookies) {
      const cookieHeader = toCookieHeader(options.cookies);
      if (cookieHeader) headers.Cookie = cookieHeader;
    }
    if (options.userAgent) {
      headers['User-Agent'] = options.userAgent;
    }
    return app.fetch(
      new Request(`http://127.0.0.1:8787${pathAndQuery}`, {
        method: options.method ?? 'GET',
        headers,
        ...(options.body !== undefined
          ? { body: JSON.stringify(options.body) }
          : {}),
      }),
      {
        DB: db,
        ALLOW_DEV_OTP_FALLBACK: 'true',
      },
    );
  }

  async function loginViaOtp(
    email: string,
    options: {
      userAgent?: string;
      cookies?: Record<string, string>;
      nickname?: string;
    } = {},
  ): Promise<{
    user: { id: string; email: string; nickname: string };
    cookies: Record<string, string>;
    reactivated?: boolean;
  }> {
    createdEmails.push(email.toLowerCase());
    // Clear prior login OTPs to avoid 60s cooldown in tests
    await db
      .prepare(
        "DELETE FROM email_otps WHERE LOWER(email) = ? AND purpose = 'login'",
      )
      .bind(email.toLowerCase())
      .run();

    const sendRes = await apiFetch('/api/auth/send-code', {
      method: 'POST',
      body: { email },
      userAgent: options.userAgent,
    });
    assert.equal(sendRes.status, 200);
    const sendBody = (await sendRes.json()) as { devCode?: string };
    assert.ok(sendBody.devCode, 'expected devCode in dev_fallback mode');

    const verifyRes = await apiFetch('/api/auth/verify-code', {
      method: 'POST',
      body: { email, code: sendBody.devCode, nickname: options.nickname },
      cookies: options.cookies,
      userAgent: options.userAgent,
    });
    assert.equal(verifyRes.status, 200);
    const verifyBody = (await verifyRes.json()) as {
      ok: true;
      reactivated?: boolean;
      user: { id: string; email: string; nickname: string };
    };
    createdUserIds.push(verifyBody.user.id);
    const nextCookies = {
      ...(options.cookies ?? {}),
      ...extractCookies(verifyRes),
    };
    return {
      user: verifyBody.user,
      cookies: nextCookies,
      reactivated: verifyBody.reactivated,
    };
  }

  before(async () => {
    const proxy = await getPlatformProxy<{ DB: D1Database }>({
      configPath: path.resolve(process.cwd(), 'wrangler.toml'),
    });
    db = proxy.env.DB;
    disposeProxy = proxy.dispose;

    const existing = await db
      .prepare('SELECT resend_api_key FROM admin_config WHERE id = 1')
      .first<{ resend_api_key: string }>();
    originalResendKey = existing?.resend_api_key ?? '';

    await db
      .prepare('UPDATE admin_config SET resend_api_key = ? WHERE id = 1')
      .bind('')
      .run();
  });

  after(async () => {
    await db
      .prepare('UPDATE admin_config SET resend_api_key = ? WHERE id = 1')
      .bind(originalResendKey)
      .run();
    for (const uid of new Set(createdUserIds)) {
      await db
        .prepare('DELETE FROM sessions WHERE user_id = ?')
        .bind(uid)
        .run();
      await db.prepare('DELETE FROM posts WHERE author_id = ?').bind(uid).run();
      await db
        .prepare('DELETE FROM user_profiles WHERE user_id = ?')
        .bind(uid)
        .run();
      await db.prepare('DELETE FROM users WHERE id = ?').bind(uid).run();
    }
    for (const email of new Set(createdEmails)) {
      await db
        .prepare('DELETE FROM email_otps WHERE LOWER(email) = ?')
        .bind(email)
        .run();
    }
    await db
      .prepare('DELETE FROM sessions WHERE user_id = ?')
      .bind(OFFICIAL_FEEDBACK_USER_ID)
      .run();
    await disposeProxy();
  });

  it('parses User-Agent into privacy-minimized device summaries', () => {
    const macChrome = parseSessionDeviceMeta(
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36',
    );
    assert.equal(macChrome.deviceLabel, 'Chrome · macOS');
    assert.equal(macChrome.clientType, 'desktop');

    const iosSafari = parseSessionDeviceMeta(
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1',
    );
    assert.equal(iosSafari.deviceLabel, 'Safari · iOS');
    assert.equal(iosSafari.clientType, 'mobile');
  });

  it('lists cross-device sessions, revokes single or all other devices, and preserves Vault accounts', async () => {
    const emailA = `${prefix}_sessions_a@example.com`;
    const emailB = `${prefix}_sessions_b@example.com`;

    // Device 1 logs in Account A
    const dev1 = await loginViaOtp(emailA, {
      userAgent:
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Chrome/131.0.0.0 Safari/537.36',
    });
    // Device 2 logs in Account A
    const dev2 = await loginViaOtp(emailA, {
      userAgent:
        'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Version/18.0 Mobile/15E148 Safari/604.1',
    });
    // Device 3 logs in Account A
    const dev3 = await loginViaOtp(emailA, {
      userAgent:
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:132.0) Gecko/20100101 Firefox/132.0',
    });

    // Also add Account B to Device 1's Vault Cookie, then switch back to Account A
    const dev1WithB = await loginViaOtp(emailB, {
      cookies: dev1.cookies,
      userAgent:
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Chrome/131.0.0.0 Safari/537.36',
    });
    const switchRes = await apiFetch('/api/auth/switch', {
      method: 'POST',
      body: { userId: dev1.user.id },
      cookies: dev1WithB.cookies,
    });
    assert.equal(switchRes.status, 200);
    const dev1Cookies = {
      ...dev1WithB.cookies,
      ...extractCookies(switchRes),
    };

    // List sessions from Device 1
    const listRes = await apiFetch('/api/auth/sessions', {
      cookies: dev1Cookies,
    });
    assert.equal(listRes.status, 200);
    const listBody = (await listRes.json()) as {
      sessions: Array<{
        id: string;
        deviceLabel: string;
        clientType: string;
        isCurrent: boolean;
        token_hash?: unknown;
      }>;
    };
    assert.equal(listBody.sessions.length, 3);
    const currentSessions = listBody.sessions.filter((s) => s.isCurrent);
    assert.equal(currentSessions.length, 1);
    assert.equal(currentSessions[0].deviceLabel, 'Chrome · macOS');
    for (const s of listBody.sessions) {
      assert.equal(s.token_hash, undefined, 'must not expose token_hash');
    }

    // Cannot revoke current session via DELETE /sessions/:id
    const revokeSelfRes = await apiFetch(
      `/api/auth/sessions/${currentSessions[0].id}`,
      { method: 'DELETE', cookies: dev1Cookies },
    );
    assert.equal(revokeSelfRes.status, 400);

    // Revoke Device 2 specifically
    const dev2Session = listBody.sessions.find(
      (s) => s.deviceLabel === 'Safari · iOS',
    );
    assert.ok(dev2Session);
    const revokeDev2Res = await apiFetch(
      `/api/auth/sessions/${dev2Session.id}`,
      { method: 'DELETE', cookies: dev1Cookies },
    );
    assert.equal(revokeDev2Res.status, 200);

    // Device 2 is now unauthenticated
    const dev2Me = await apiFetch('/api/auth/me', { cookies: dev2.cookies });
    const dev2MeBody = (await dev2Me.json()) as { authenticated: boolean };
    assert.equal(dev2MeBody.authenticated, false);

    // Device 3 is still authenticated until revoke-others
    const dev3MeBefore = await apiFetch('/api/auth/me', {
      cookies: dev3.cookies,
    });
    assert.equal(
      ((await dev3MeBefore.json()) as { authenticated: boolean }).authenticated,
      true,
    );

    const revokeOthersRes = await apiFetch('/api/auth/sessions/revoke-others', {
      method: 'POST',
      cookies: dev1Cookies,
    });
    assert.equal(revokeOthersRes.status, 200);
    const revokeOthersBody = (await revokeOthersRes.json()) as {
      revokedCount: number;
    };
    assert.equal(revokeOthersBody.revokedCount, 1);

    // Device 3 is now unauthenticated
    const dev3MeAfter = await apiFetch('/api/auth/me', {
      cookies: dev3.cookies,
    });
    assert.equal(
      ((await dev3MeAfter.json()) as { authenticated: boolean }).authenticated,
      false,
    );

    // Device 1 still has both Account A and Account B in its Vault Cookie!
    const accountsRes = await apiFetch('/api/auth/accounts', {
      cookies: dev1Cookies,
    });
    const accountsBody = (await accountsRes.json()) as {
      accounts: Array<{ id: string }>;
    };
    assert.equal(accountsBody.accounts.length, 2);
  });

  it('enforces OTP purpose isolation and completes two-step email rebinding', async () => {
    const oldEmail = `${prefix}_rebind_old@example.com`;
    const newEmail = `${prefix}_rebind_new@example.com`;
    const occupiedEmail = `${prefix}_rebind_occ@example.com`;
    createdEmails.push(newEmail, occupiedEmail);

    const dev1 = await loginViaOtp(oldEmail, {
      userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Chrome/131.0',
    });
    const dev2 = await loginViaOtp(oldEmail, {
      userAgent: 'Mozilla/5.0 (Windows NT 10.0) Firefox/132.0',
    });
    await loginViaOtp(occupiedEmail);

    // Issue a LOGIN OTP and verify it CANNOT be used for change_email_current
    await db
      .prepare(
        "DELETE FROM email_otps WHERE LOWER(email) = ? AND purpose = 'login'",
      )
      .bind(oldEmail)
      .run();
    const loginOtpRes = await apiFetch('/api/auth/send-code', {
      method: 'POST',
      body: { email: oldEmail },
    });
    const { devCode: loginCode } = (await loginOtpRes.json()) as {
      devCode: string;
    };

    const crossUseRes = await apiFetch('/api/auth/email/send-new-code', {
      method: 'POST',
      body: { newEmail, currentCode: loginCode },
      cookies: dev1.cookies,
    });
    assert.equal(crossUseRes.status, 401);

    // Send proper current-email OTP
    const curOtpRes = await apiFetch('/api/auth/email/send-current-code', {
      method: 'POST',
      cookies: dev1.cookies,
    });
    assert.equal(curOtpRes.status, 200);
    const { devCode: currentCode } = (await curOtpRes.json()) as {
      devCode: string;
    };

    // Rejects official reserved email with 403
    const officialRes = await apiFetch('/api/auth/email/send-new-code', {
      method: 'POST',
      body: { newEmail: OFFICIAL_FEEDBACK_EMAIL, currentCode },
      cookies: dev1.cookies,
    });
    assert.equal(officialRes.status, 403);

    // Rejects occupied email with 409
    const occupiedRes = await apiFetch('/api/auth/email/send-new-code', {
      method: 'POST',
      body: { newEmail: occupiedEmail, currentCode },
      cookies: dev1.cookies,
    });
    assert.equal(occupiedRes.status, 409);

    // Send new-email OTP
    const newOtpRes = await apiFetch('/api/auth/email/send-new-code', {
      method: 'POST',
      body: { newEmail, currentCode },
      cookies: dev1.cookies,
    });
    assert.equal(newOtpRes.status, 200);
    const { devCode: newCode } = (await newOtpRes.json()) as {
      devCode: string;
    };

    // Confirm email rebind
    const confirmRes = await apiFetch('/api/auth/email/confirm', {
      method: 'POST',
      body: { newEmail, currentCode, newCode },
      cookies: dev1.cookies,
    });
    assert.equal(confirmRes.status, 200);
    const confirmBody = (await confirmRes.json()) as {
      ok: true;
      revokedOtherSessionsCount: number;
      user: { id: string; email: string };
    };
    assert.equal(confirmBody.user.email, newEmail);
    assert.equal(confirmBody.revokedOtherSessionsCount, 1);

    // Other device session was automatically revoked
    const dev2Me = await apiFetch('/api/auth/me', { cookies: dev2.cookies });
    assert.equal(
      ((await dev2Me.json()) as { authenticated: boolean }).authenticated,
      false,
    );

    // Can log in with newEmail and land on the same user ID
    const reloginNew = await loginViaOtp(newEmail);
    assert.equal(reloginNew.user.id, dev1.user.id);
  });

  it('deactivates account, revokes all sessions, hides profile, and reactivates on login', async () => {
    const email = `${prefix}_deactivate@example.com`;
    const dev1 = await loginViaOtp(email);
    const dev2 = await loginViaOtp(email);

    // Profile is visible before deactivation
    const profileBefore = await apiFetch(`/api/users/${dev1.user.id}`);
    assert.equal(profileBefore.status, 200);

    // Deactivate account
    const deactRes = await apiFetch('/api/auth/deactivate', {
      method: 'POST',
      cookies: dev1.cookies,
    });
    assert.equal(deactRes.status, 200);

    // Both devices are now logged out
    const me1 = await apiFetch('/api/auth/me', { cookies: dev1.cookies });
    const me2 = await apiFetch('/api/auth/me', { cookies: dev2.cookies });
    assert.equal(
      ((await me1.json()) as { authenticated: boolean }).authenticated,
      false,
    );
    assert.equal(
      ((await me2.json()) as { authenticated: boolean }).authenticated,
      false,
    );

    // Public profile is hidden (404)
    const profileHidden = await apiFetch(`/api/users/${dev1.user.id}`);
    assert.equal(profileHidden.status, 404);

    // Re-login with original email automatically reactivates the same account
    const restored = await loginViaOtp(email);
    assert.equal(restored.user.id, dev1.user.id);
    assert.equal(restored.reactivated, true);

    // Profile is visible again
    const profileAfter = await apiFetch(`/api/users/${dev1.user.id}`);
    assert.equal(profileAfter.status, 200);
  });

  it('permanently deletes account with delete-scoped OTP, cleans up data, and falls back to Vault account', async () => {
    const emailKeep = `${prefix}_vault_keep@example.com`;
    const emailDel = `${prefix}_vault_del@example.com`;

    const keepLogin = await loginViaOtp(emailKeep, { nickname: 'KeepUser' });
    const delLogin = await loginViaOtp(emailDel, {
      cookies: keepLogin.cookies,
      nickname: 'DeleteMeUser',
    });
    const delDev2 = await loginViaOtp(emailDel);

    // Seed a post and profile for the account to be deleted
    const postId = `post_${prefix}`;
    const nowIso = new Date().toISOString();
    await db
      .prepare(
        `INSERT INTO posts (id, author_id, content, image_url, tags_json, likes_count, comments_count, created_at, updated_at)
         VALUES (?, ?, 'hello delete', '', '[]', 0, 0, ?, ?)`,
      )
      .bind(postId, delLogin.user.id, nowIso, nowIso)
      .run();

    // Missing acknowledge -> 400
    const noAckRes = await apiFetch('/api/auth/delete/confirm', {
      method: 'POST',
      body: { code: '123456', confirmAcknowledge: false },
      cookies: delLogin.cookies,
    });
    assert.equal(noAckRes.status, 400);

    // Missing/wrong OTP -> 401
    const badOtpRes = await apiFetch('/api/auth/delete/confirm', {
      method: 'POST',
      body: { code: '000000', confirmAcknowledge: true },
      cookies: delLogin.cookies,
    });
    assert.equal(badOtpRes.status, 401);

    // Request delete-scoped OTP
    const sendDelRes = await apiFetch('/api/auth/delete/send-code', {
      method: 'POST',
      cookies: delLogin.cookies,
    });
    assert.equal(sendDelRes.status, 200);
    const { devCode: delCode } = (await sendDelRes.json()) as {
      devCode: string;
    };

    // Confirm permanent deletion
    const confirmDelRes = await apiFetch('/api/auth/delete/confirm', {
      method: 'POST',
      body: { code: delCode, confirmAcknowledge: true },
      cookies: delLogin.cookies,
    });
    assert.equal(confirmDelRes.status, 200);
    const confirmDelBody = (await confirmDelRes.json()) as {
      ok: true;
      activeUser: { id: string } | null;
      accounts: Array<{ id: string }>;
    };
    // Automatically fell back to keepLogin in the Vault!
    assert.equal(confirmDelBody.activeUser?.id, keepLogin.user.id);
    assert.equal(confirmDelBody.accounts.length, 1);

    // Second device of deleted account is immediately unauthenticated
    const dev2Me = await apiFetch('/api/auth/me', { cookies: delDev2.cookies });
    assert.equal(
      ((await dev2Me.json()) as { authenticated: boolean }).authenticated,
      false,
    );

    // User row & authored post are completely removed
    const userRow = await db
      .prepare('SELECT id FROM users WHERE id = ?')
      .bind(delLogin.user.id)
      .first();
    const postRow = await db
      .prepare('SELECT id FROM posts WHERE id = ?')
      .bind(postId)
      .first();
    assert.equal(userRow, null);
    assert.equal(postRow, null);
  });

  it('blocks official system accounts with 403 on all email-change, deactivate, and delete endpoints', async () => {
    // Mint a direct DB session for OFFICIAL_FEEDBACK_USER_ID to verify defense-in-depth guards
    const rawToken = randomTokenHex(32);
    const tokenHash = await sha256Hex(rawToken);
    const nowIso = new Date().toISOString();
    const expiresAt = new Date(Date.now() + 3600_000).toISOString();
    await db
      .prepare(
        `INSERT INTO sessions (id, user_id, token_hash, device_label, client_type, last_active_at, expires_at, created_at)
         VALUES (?, ?, ?, 'Test', 'web', ?, ?, ?)`,
      )
      .bind(
        crypto.randomUUID(),
        OFFICIAL_FEEDBACK_USER_ID,
        tokenHash,
        nowIso,
        expiresAt,
        nowIso,
      )
      .run();

    const officialCookies = {
      [USER_SESSION_COOKIE]: rawToken,
      [USER_SESSION_VAULT_COOKIE]: rawToken,
    };

    const endpoints: Array<{ path: string; body?: unknown }> = [
      { path: '/api/auth/email/send-current-code' },
      {
        path: '/api/auth/email/send-new-code',
        body: { newEmail: 'new@example.com', currentCode: '123456' },
      },
      {
        path: '/api/auth/email/confirm',
        body: {
          newEmail: 'new@example.com',
          currentCode: '123456',
          newCode: '654321',
        },
      },
      { path: '/api/auth/deactivate' },
      { path: '/api/auth/delete/send-code' },
      {
        path: '/api/auth/delete/confirm',
        body: { code: '123456', confirmAcknowledge: true },
      },
    ];

    for (const ep of endpoints) {
      const res = await apiFetch(ep.path, {
        method: 'POST',
        body: ep.body,
        cookies: officialCookies,
      });
      assert.equal(
        res.status,
        403,
        `Expected 403 for official account on ${ep.path}, got ${res.status}`,
      );
    }
  });

  it('returns consistent complete AuthUser fields across accounts summary, email confirm, and notification session loader', async () => {
    const oldEmail = `${prefix}_fields_old@example.com`;
    const newEmail = `${prefix}_fields_new@example.com`;
    createdEmails.push(newEmail);

    const login = await loginViaOtp(oldEmail);
    const nowIso = new Date().toISOString();
    const expectedBannerUrl = '/api/uploads/fields_banner_123';
    const expectedLinks = [{ label: 'Blog', url: 'https://blog.example.com/' }];

    await db.batch([
      db
        .prepare(
          `UPDATE users
           SET post_subscription_policy = 'everyone', updated_at = ?
           WHERE id = ?`,
        )
        .bind(nowIso, login.user.id),
      db
        .prepare(
          `INSERT INTO user_profiles (user_id, avatar_url, bio, banner_url, links_json, updated_at)
           VALUES (?, '', 'fields bio', ?, ?, ?)
           ON CONFLICT(user_id) DO UPDATE SET
             bio = excluded.bio,
             banner_url = excluded.banner_url,
             links_json = excluded.links_json,
             updated_at = excluded.updated_at`,
        )
        .bind(
          login.user.id,
          expectedBannerUrl,
          JSON.stringify(expectedLinks),
          nowIso,
        ),
    ]);

    // 1. GET /api/auth/accounts includes postSubscriptionPolicy
    const accountsRes = await apiFetch('/api/auth/accounts', {
      cookies: login.cookies,
    });
    assert.equal(accountsRes.status, 200);
    const accountsBody = (await accountsRes.json()) as {
      accounts: Array<{
        id: string;
        postSubscriptionPolicy?: string;
        bannerUrl?: string;
        links?: Array<{ label: string; url: string }>;
        isActive: boolean;
      }>;
    };
    const summary = accountsBody.accounts.find((a) => a.id === login.user.id);
    assert.ok(summary);
    assert.equal(summary.postSubscriptionPolicy, 'everyone');
    assert.equal(summary.bannerUrl, expectedBannerUrl);
    assert.deepEqual(summary.links, expectedLinks);
    assert.equal(summary.isActive, true);

    // 2. getSessionUserForNotifications includes bannerUrl and links
    const probeApp = new Hono<AppEnv>();
    probeApp.get('/probe-notif-session', async (c) => {
      const res = await getSessionUserForNotifications(c);
      return c.json({ user: res.user });
    });
    const probeRes = await probeApp.fetch(
      new Request('http://127.0.0.1:8787/probe-notif-session', {
        headers: { Cookie: toCookieHeader(login.cookies) },
      }),
      { DB: db },
    );
    assert.equal(probeRes.status, 200);
    const probeBody = (await probeRes.json()) as {
      user: {
        id: string;
        bannerUrl?: string;
        links?: Array<{ label: string; url: string }>;
        postSubscriptionPolicy?: string;
      } | null;
    };
    assert.equal(probeBody.user?.id, login.user.id);
    assert.equal(probeBody.user?.bannerUrl, expectedBannerUrl);
    assert.deepEqual(probeBody.user?.links, expectedLinks);
    assert.equal(probeBody.user?.postSubscriptionPolicy, 'everyone');

    // 3. POST /api/auth/email/confirm includes bannerUrl and links
    const curOtpRes = await apiFetch('/api/auth/email/send-current-code', {
      method: 'POST',
      cookies: login.cookies,
    });
    assert.equal(curOtpRes.status, 200);
    const { devCode: currentCode } = (await curOtpRes.json()) as {
      devCode: string;
    };

    const newOtpRes = await apiFetch('/api/auth/email/send-new-code', {
      method: 'POST',
      body: { newEmail, currentCode },
      cookies: login.cookies,
    });
    assert.equal(newOtpRes.status, 200);
    const { devCode: newCode } = (await newOtpRes.json()) as {
      devCode: string;
    };

    const confirmRes = await apiFetch('/api/auth/email/confirm', {
      method: 'POST',
      body: { newEmail, currentCode, newCode },
      cookies: login.cookies,
    });
    assert.equal(confirmRes.status, 200);
    const confirmBody = (await confirmRes.json()) as {
      ok: true;
      user: {
        id: string;
        email: string;
        bannerUrl?: string;
        links?: Array<{ label: string; url: string }>;
        postSubscriptionPolicy?: string;
      };
    };
    assert.equal(confirmBody.user.email, newEmail);
    assert.equal(confirmBody.user.bannerUrl, expectedBannerUrl);
    assert.deepEqual(confirmBody.user.links, expectedLinks);
    assert.equal(confirmBody.user.postSubscriptionPolicy, 'everyone');
  });
});
