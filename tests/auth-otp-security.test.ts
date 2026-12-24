import assert from 'node:assert/strict';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import type { D1Database } from '@cloudflare/workers-types';
import { Hono } from 'hono';
import { getPlatformProxy } from 'wrangler';
import {
  hashEmailOtpCode,
  OTP_MAX_ATTEMPTS,
} from '../src/lib/account-security';
import { authRoutes } from '../src/routes/auth';
import type { AppEnv } from '../src/types';

const app = new Hono<AppEnv>();
app.route('/api/auth', authRoutes);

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

function pickWrongCode(realCode: string): string {
  return realCode === '000000' ? '999999' : '000000';
}

describe('Email OTP single-active lifecycle and atomic attempt enforcement', () => {
  let disposeProxy: (() => Promise<void>) | undefined;
  let db: D1Database;
  let originalResendKey = '';

  const prefix = `otp_sec_${Date.now()}`;
  const createdEmails: string[] = [];
  const createdUserIds: string[] = [];

  async function apiFetch(
    pathAndQuery: string,
    options: {
      method?: string;
      body?: unknown;
      cookies?: Record<string, string>;
      resendApiKey?: string;
      origin?: string;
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
    const origin = options.origin ?? 'http://127.0.0.1:8787';
    return app.fetch(
      new Request(`${origin}${pathAndQuery}`, {
        method: options.method ?? 'GET',
        headers,
        ...(options.body !== undefined
          ? { body: JSON.stringify(options.body) }
          : {}),
      }),
      {
        DB: db,
        ALLOW_DEV_OTP_FALLBACK: 'true',
        RESEND_API_KEY: options.resendApiKey,
      },
    );
  }

  async function backdateLatestOtp(
    email: string,
    secondsAgo: number,
    purpose = 'login',
  ): Promise<void> {
    const olderIso = new Date(Date.now() - secondsAgo * 1000).toISOString();
    await db
      .prepare(
        `UPDATE email_otps
         SET created_at = ?
         WHERE email = ? AND purpose = ?`,
      )
      .bind(olderIso, email.toLowerCase(), purpose)
      .run();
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
    try {
      await db
        .prepare('UPDATE admin_config SET resend_api_key = ? WHERE id = 1')
        .bind(originalResendKey)
        .run();
      for (const uid of new Set(createdUserIds)) {
        await db
          .prepare('DELETE FROM sessions WHERE user_id = ?')
          .bind(uid)
          .run();
        await db
          .prepare('DELETE FROM user_profiles WHERE user_id = ?')
          .bind(uid)
          .run();
        await db.prepare('DELETE FROM users WHERE id = ?').bind(uid).run();
      }
      for (const email of new Set(createdEmails)) {
        await db
          .prepare('DELETE FROM email_otps WHERE LOWER(email) = ?')
          .bind(email.toLowerCase())
          .run();
      }
    } finally {
      if (disposeProxy) {
        await disposeProxy();
      }
    }
  });

  it('invalidates superseded OTP #1 when OTP #2 is issued and rejects OTP #1 even after OTP #2 is exhausted', async () => {
    const email = `${prefix}_lifecycle@example.com`;
    createdEmails.push(email);

    // Issue OTP #1
    const send1 = await apiFetch('/api/auth/send-code', {
      method: 'POST',
      body: { email },
    });
    assert.equal(send1.status, 200);
    const body1 = (await send1.json()) as { devCode?: string };
    assert.ok(body1.devCode, 'expected devCode for OTP #1');
    const code1 = body1.devCode;

    // 60-second cooldown must still be enforced immediately after OTP #1
    const cooldownRes = await apiFetch('/api/auth/send-code', {
      method: 'POST',
      body: { email },
    });
    assert.equal(cooldownRes.status, 429);

    // Advance past 60s cooldown and issue OTP #2
    await backdateLatestOtp(email, 61, 'login');
    const send2 = await apiFetch('/api/auth/send-code', {
      method: 'POST',
      body: { email },
    });
    assert.equal(send2.status, 200);
    const body2 = (await send2.json()) as { devCode?: string };
    assert.ok(body2.devCode, 'expected devCode for OTP #2');
    const code2 = body2.devCode;

    // Only 1 unconsumed OTP row may remain for this email
    const unconsumed = await db
      .prepare(
        `SELECT COUNT(*) AS cnt FROM email_otps
         WHERE email = ? AND purpose = 'login' AND consumed = 0`,
      )
      .bind(email)
      .first<{ cnt: number }>();
    assert.equal(Number(unconsumed?.cnt ?? 0), 1);

    // Exhaust OTP #2 with 5 wrong attempts
    const wrongFor2 = pickWrongCode(code2);
    for (let i = 0; i < OTP_MAX_ATTEMPTS; i += 1) {
      const wrongRes = await apiFetch('/api/auth/verify-code', {
        method: 'POST',
        body: { email, code: wrongFor2 },
      });
      assert.equal(wrongRes.status, 401);
    }

    // Superseded OTP #1 must be rejected and must not mint a session cookie
    const verifyOld = await apiFetch('/api/auth/verify-code', {
      method: 'POST',
      body: { email, code: code1 },
    });
    assert.equal(verifyOld.status, 401);
    assert.equal(verifyOld.headers.get('set-cookie'), null);
  });

  it('keeps existing valid OTP #1 intact when Resend fails to deliver OTP #2', async () => {
    const email = `${prefix}_resend_fail@example.com`;
    createdEmails.push(email);

    const send1 = await apiFetch('/api/auth/send-code', {
      method: 'POST',
      body: { email },
    });
    assert.equal(send1.status, 200);
    const { devCode: code1 } = (await send1.json()) as { devCode: string };

    await backdateLatestOtp(email, 61, 'login');

    const originalFetch = globalThis.fetch;
    globalThis.fetch = (async () =>
      new Response('upstream error', { status: 500 })) as typeof fetch;

    try {
      const send2 = await apiFetch('/api/auth/send-code', {
        method: 'POST',
        body: { email },
        origin: 'https://community.example.com',
        resendApiKey: 're_test_dummy_key_123456',
      });
      assert.equal(send2.status, 502);
    } finally {
      globalThis.fetch = originalFetch;
    }

    // OTP #1 should still be valid and usable
    const verify1 = await apiFetch('/api/auth/verify-code', {
      method: 'POST',
      body: { email, code: code1 },
    });
    assert.equal(verify1.status, 200);
    const verifyBody = (await verify1.json()) as { user: { id: string } };
    createdUserIds.push(verifyBody.user.id);
  });

  it('atomically exhausts OTP under 12 concurrent wrong verify-code calls and rejects the real code', async () => {
    const email = `${prefix}_race@example.com`;
    createdEmails.push(email);

    const sendRes = await apiFetch('/api/auth/send-code', {
      method: 'POST',
      body: { email },
    });
    assert.equal(sendRes.status, 200);
    const { devCode: realCode } = (await sendRes.json()) as { devCode: string };
    const wrongCode = pickWrongCode(realCode);

    // Fire 12 concurrent wrong verification attempts
    const concurrentResponses = await Promise.all(
      Array.from({ length: 12 }, () =>
        apiFetch('/api/auth/verify-code', {
          method: 'POST',
          body: { email, code: wrongCode },
        }),
      ),
    );

    const statuses = concurrentResponses.map((r) => r.status);
    const count200 = statuses.filter((s) => s === 200).length;
    const count401 = statuses.filter((s) => s === 401).length;
    const count429 = statuses.filter((s) => s === 429).length;

    assert.equal(count200, 0, 'no wrong attempt should ever succeed');
    assert.equal(
      count401 + count429,
      12,
      `all 12 responses must be 401 or 429, got ${JSON.stringify(statuses)}`,
    );

    // Verify DB row reached exactly OTP_MAX_ATTEMPTS and is consumed
    const row = await db
      .prepare(
        `SELECT attempts, consumed FROM email_otps
         WHERE email = ? AND purpose = 'login'
         ORDER BY created_at DESC LIMIT 1`,
      )
      .bind(email)
      .first<{ attempts: number; consumed: number }>();
    assert.equal(row?.attempts, OTP_MAX_ATTEMPTS);
    assert.equal(row?.consumed, 1);

    // Real OTP must now be rejected (non-200)
    const verifyReal = await apiFetch('/api/auth/verify-code', {
      method: 'POST',
      body: { email, code: realCode },
    });
    assert.notEqual(verifyReal.status, 200);
    assert.equal(verifyReal.status, 401);
  });

  it('allows only one winner on concurrent valid verify-code calls and consumes any stale unconsumed rows', async () => {
    const email = `${prefix}_consume_guard@example.com`;
    createdEmails.push(email);

    // Seed a stale unconsumed OTP directly in DB to verify defense-in-depth cleanup
    const staleId = crypto.randomUUID();
    const staleCreatedAt = new Date(Date.now() - 120_000).toISOString();
    const staleExpiresAt = new Date(Date.now() + 600_000).toISOString();
    const staleHash = await hashEmailOtpCode({
      purpose: 'login',
      email,
      code: '111111',
    });
    await db
      .prepare(
        `INSERT INTO email_otps (id, email, code_hash, attempts, consumed, expires_at, created_at, purpose, user_id)
         VALUES (?, ?, ?, 0, 0, ?, ?, 'login', NULL)`,
      )
      .bind(staleId, email, staleHash, staleExpiresAt, staleCreatedAt)
      .run();

    // Seed a newer active OTP directly so both rows start with consumed = 0
    const activeCode = '246810';
    const activeId = crypto.randomUUID();
    const activeCreatedAt = new Date().toISOString();
    const activeExpiresAt = new Date(Date.now() + 600_000).toISOString();
    const activeHash = await hashEmailOtpCode({
      purpose: 'login',
      email,
      code: activeCode,
    });
    await db
      .prepare(
        `INSERT INTO email_otps (id, email, code_hash, attempts, consumed, expires_at, created_at, purpose, user_id)
         VALUES (?, ?, ?, 0, 0, ?, ?, 'login', NULL)`,
      )
      .bind(activeId, email, activeHash, activeExpiresAt, activeCreatedAt)
      .run();

    // Fire 5 concurrent valid verification requests
    const results = await Promise.all(
      Array.from({ length: 5 }, () =>
        apiFetch('/api/auth/verify-code', {
          method: 'POST',
          body: { email, code: activeCode },
        }),
      ),
    );

    const winners = results.filter((r) => r.status === 200);
    const losers = results.filter((r) => r.status === 401);
    assert.equal(
      winners.length,
      1,
      'exactly one concurrent verification may succeed',
    );
    assert.equal(losers.length, 4);

    const winnerBody = (await winners[0].json()) as { user: { id: string } };
    createdUserIds.push(winnerBody.user.id);

    // Defense-in-depth: all unconsumed login OTPs for this email must now be consumed = 1
    const remaining = await db
      .prepare(
        `SELECT COUNT(*) AS cnt FROM email_otps
         WHERE email = ? AND purpose = 'login' AND consumed = 0`,
      )
      .bind(email)
      .first<{ cnt: number }>();
    assert.equal(Number(remaining?.cnt ?? 0), 0);
  });

  it('invalidates prior scoped OTPs on re-issue without affecting login OTPs', async () => {
    const email = `${prefix}_scoped@example.com`;
    createdEmails.push(email);

    // Log in to obtain an authenticated session
    const sendLogin = await apiFetch('/api/auth/send-code', {
      method: 'POST',
      body: { email },
    });
    assert.equal(sendLogin.status, 200);
    const { devCode: loginCode } = (await sendLogin.json()) as {
      devCode: string;
    };
    const verifyLogin = await apiFetch('/api/auth/verify-code', {
      method: 'POST',
      body: { email, code: loginCode },
    });
    assert.equal(verifyLogin.status, 200);
    const loginBody = (await verifyLogin.json()) as { user: { id: string } };
    createdUserIds.push(loginBody.user.id);
    const cookies = extractCookies(verifyLogin);

    // Issue a fresh login OTP so we can confirm scoped delete OTP does not invalidate it
    await backdateLatestOtp(email, 61, 'login');
    const sendFreshLogin = await apiFetch('/api/auth/send-code', {
      method: 'POST',
      body: { email },
    });
    assert.equal(sendFreshLogin.status, 200);

    // Issue delete_account OTP #1
    const sendDel1 = await apiFetch('/api/auth/delete/send-code', {
      method: 'POST',
      cookies,
    });
    assert.equal(sendDel1.status, 200);
    const { devCode: delCode1 } = (await sendDel1.json()) as {
      devCode: string;
    };

    // Advance past cooldown and issue delete_account OTP #2
    await backdateLatestOtp(email, 61, 'delete_account');
    const sendDel2 = await apiFetch('/api/auth/delete/send-code', {
      method: 'POST',
      cookies,
    });
    assert.equal(sendDel2.status, 200);
    const { devCode: delCode2 } = (await sendDel2.json()) as {
      devCode: string;
    };

    // Only 1 unconsumed delete_account OTP should remain, while the login OTP stays unconsumed
    const unconsumedDel = await db
      .prepare(
        `SELECT COUNT(*) AS cnt FROM email_otps
         WHERE email = ? AND purpose = 'delete_account' AND consumed = 0`,
      )
      .bind(email)
      .first<{ cnt: number }>();
    assert.equal(Number(unconsumedDel?.cnt ?? 0), 1);

    const unconsumedLogin = await db
      .prepare(
        `SELECT COUNT(*) AS cnt FROM email_otps
         WHERE email = ? AND purpose = 'login' AND consumed = 0`,
      )
      .bind(email)
      .first<{ cnt: number }>();
    assert.equal(Number(unconsumedLogin?.cnt ?? 0), 1);

    // Exhaust delete_account OTP #2 and verify OTP #1 is rejected
    const wrongDel2 = pickWrongCode(delCode2);
    for (let i = 0; i < OTP_MAX_ATTEMPTS; i += 1) {
      const r = await apiFetch('/api/auth/delete/confirm', {
        method: 'POST',
        body: { code: wrongDel2, confirmAcknowledge: true },
        cookies,
      });
      assert.equal(r.status, 401);
    }

    const tryDel1 = await apiFetch('/api/auth/delete/confirm', {
      method: 'POST',
      body: { code: delCode1, confirmAcknowledge: true },
      cookies,
    });
    assert.equal(tryDel1.status, 401);
  });
});
