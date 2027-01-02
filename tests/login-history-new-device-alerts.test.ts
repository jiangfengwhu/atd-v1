import assert from 'node:assert/strict';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import type { D1Database } from '@cloudflare/workers-types';
import { Hono } from 'hono';
import { getPlatformProxy } from 'wrangler';
import {
  buildNewDeviceLoginAlertEmail,
  resolveLoginHistoryEffectiveStatus,
} from '../src/lib/account-security';
import { generateTotpCode } from '../src/lib/crypto';
import { authRoutes } from '../src/routes/auth';
import { notificationRoutes } from '../src/routes/notifications';
import type { AppEnv } from '../src/types';

const app = new Hono<AppEnv>();
app.route('/api/auth', authRoutes);
app.route('/api/notifications', notificationRoutes);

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

interface LoginHistoryItemDto {
  id: string;
  sessionId: string | null;
  deviceLabel: string;
  clientType: string;
  authMethod: 'email_otp' | 'totp' | 'recovery_code';
  isNewDevice: boolean;
  status: 'active' | 'logged_out' | 'revoked' | 'expired';
  isCurrent: boolean;
  alertEmailStatus: string;
  alertEmailSentAt: string | null;
  endedAt: string | null;
  expiresAt: string;
  createdAt: string;
}

describe('Login history audit & new-device security alerts', () => {
  let disposeProxy: () => Promise<void>;
  let db: D1Database;
  let originalResendKey = '';
  const originalFetch = globalThis.fetch;

  const prefix = `login_hist_${Date.now()}`;
  const createdEmails: string[] = [];
  const createdUserIds: string[] = [];

  interface RecordedResendCall {
    url: string;
    to: string[];
    subject: string;
    html: string;
  }

  let resendCalls: RecordedResendCall[] = [];
  let resendBehavior: 'ok' | 'error_500' | 'network_throw' = 'ok';

  function installFetchMock() {
    globalThis.fetch = (async (
      input: RequestInfo | URL,
      init?: RequestInit,
    ): Promise<Response> => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url === 'https://api.resend.com/emails') {
        const parsed = JSON.parse(String(init?.body ?? '{}')) as {
          to?: string[];
          subject?: string;
          html?: string;
        };
        resendCalls.push({
          url,
          to: parsed.to ?? [],
          subject: parsed.subject ?? '',
          html: parsed.html ?? '',
        });
        if (resendBehavior === 'network_throw') {
          throw new Error('Simulated Resend network failure');
        }
        if (resendBehavior === 'error_500') {
          return new Response(JSON.stringify({ message: 'Resend outage' }), {
            status: 500,
            headers: { 'Content-Type': 'application/json' },
          });
        }
        return new Response(JSON.stringify({ id: 're_test_123' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return originalFetch(input, init);
    }) as typeof globalThis.fetch;
  }

  async function apiFetch(
    pathAndQuery: string,
    options: {
      method?: string;
      body?: unknown;
      cookies?: Record<string, string>;
      userAgent?: string;
      resendApiKey?: string;
      extraHeaders?: Record<string, string>;
    } = {},
  ): Promise<{ res: Response; waitUntilCount: number }> {
    const headers: Record<string, string> = {
      ...(options.extraHeaders ?? {}),
    };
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

    const backgroundTasks: Promise<unknown>[] = [];
    const executionCtx = {
      waitUntil(promise: Promise<unknown>) {
        backgroundTasks.push(promise);
      },
      passThroughOnException() {},
    };

    const res = await app.fetch(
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
        RESEND_API_KEY: options.resendApiKey ?? '',
        RESEND_FROM_EMAIL: 'security@example.com',
      },
      executionCtx as never,
    );

    if (backgroundTasks.length > 0) {
      await Promise.all(backgroundTasks);
    }

    return { res, waitUntilCount: backgroundTasks.length };
  }

  async function requestLoginOtpCode(email: string): Promise<string> {
    createdEmails.push(email.toLowerCase());
    await db
      .prepare(
        "DELETE FROM email_otps WHERE LOWER(email) = ? AND purpose = 'login'",
      )
      .bind(email.toLowerCase())
      .run();

    // Temporarily clear env resend key so /send-code returns devCode in dev_fallback mode
    const { res } = await apiFetch('/api/auth/send-code', {
      method: 'POST',
      body: { email },
      resendApiKey: '',
    });
    assert.equal(res.status, 200);
    const body = (await res.json()) as { devCode?: string };
    assert.ok(body.devCode, 'expected devCode');
    return body.devCode;
  }

  async function loginViaOtp(
    email: string,
    options: {
      userAgent?: string;
      resendApiKey?: string;
      cookies?: Record<string, string>;
      extraHeaders?: Record<string, string>;
    } = {},
  ) {
    const devCode = await requestLoginOtpCode(email);
    const { res, waitUntilCount } = await apiFetch('/api/auth/verify-code', {
      method: 'POST',
      body: { email, code: devCode },
      userAgent: options.userAgent,
      resendApiKey: options.resendApiKey,
      cookies: options.cookies,
      extraHeaders: options.extraHeaders,
    });
    assert.equal(res.status, 200);
    const body = (await res.json()) as {
      ok: true;
      isNewUser?: boolean;
      requiresTwoFactor?: boolean;
      challengeToken?: string;
      user?: { id: string; email: string; nickname: string };
    };
    if (body.user?.id) {
      createdUserIds.push(body.user.id);
    }
    const cookies = {
      ...(options.cookies ?? {}),
      ...extractCookies(res),
    };
    return { body, cookies, waitUntilCount };
  }

  before(async () => {
    installFetchMock();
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
    globalThis.fetch = originalFetch;
    await db
      .prepare('UPDATE admin_config SET resend_api_key = ? WHERE id = 1')
      .bind(originalResendKey)
      .run();
    for (const uid of new Set(createdUserIds)) {
      await db
        .prepare(
          'DELETE FROM notifications WHERE recipient_id = ? OR actor_id = ?',
        )
        .bind(uid, uid)
        .run();
      await db
        .prepare('DELETE FROM user_notification_preferences WHERE user_id = ?')
        .bind(uid)
        .run();
      await db
        .prepare('DELETE FROM user_muted_words WHERE user_id = ?')
        .bind(uid)
        .run();
      await db
        .prepare('DELETE FROM user_login_history WHERE user_id = ?')
        .bind(uid)
        .run();
      await db
        .prepare('DELETE FROM sessions WHERE user_id = ?')
        .bind(uid)
        .run();
      await db
        .prepare('DELETE FROM auth_mfa_challenges WHERE user_id = ?')
        .bind(uid)
        .run();
      await db
        .prepare('DELETE FROM user_recovery_codes WHERE user_id = ?')
        .bind(uid)
        .run();
      await db
        .prepare('DELETE FROM user_totp_factors WHERE user_id = ?')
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
        .bind(email)
        .run();
    }
    await disposeProxy();
  });

  it('builds privacy-minimized Chinese alert email and resolves effective statuses', () => {
    const email = buildNewDeviceLoginAlertEmail({
      siteName: 'dev社区',
      nickname: 'Alice <script>',
      deviceLabel: 'Safari · iOS',
      authMethod: 'totp',
      loginAtIso: '2026-12-29T08:00:00.000Z',
      securityUrl: 'https://example.com/settings',
    });
    assert.ok(email.subject.includes('新设备登录安全提醒'));
    assert.ok(email.subject.includes('Safari · iOS'));
    assert.ok(email.html.includes('Alice &lt;script&gt;'));
    assert.ok(email.html.includes('双重验证（动态口令）'));
    assert.ok(email.html.includes('https://example.com/settings'));
    assert.ok(!email.html.includes('<script>'));

    assert.equal(
      resolveLoginHistoryEffectiveStatus({
        status: 'logged_out',
        expires_at: '2099-01-01T00:00:00.000Z',
      }),
      'logged_out',
    );
    assert.equal(
      resolveLoginHistoryEffectiveStatus({
        status: 'revoked',
        expires_at: '2099-01-01T00:00:00.000Z',
      }),
      'revoked',
    );
    assert.equal(
      resolveLoginHistoryEffectiveStatus({
        status: 'active',
        expires_at: '2020-01-01T00:00:00.000Z',
      }),
      'expired',
    );
    assert.equal(
      resolveLoginHistoryEffectiveStatus({
        status: 'active',
        expires_at: '2099-01-01T00:00:00.000Z',
        active_session_exists: false,
      }),
      'expired',
    );
    assert.equal(
      resolveLoginHistoryEffectiveStatus({
        status: 'active',
        expires_at: '2099-01-01T00:00:00.000Z',
        active_session_exists: true,
        active_session_expires_at: '2099-01-01T00:00:00.000Z',
      }),
      'active',
    );
  });

  it('exempts first-time registration, detects new devices on subsequent logins, sends privacy-minimized Chinese Resend email via waitUntil, and respects alert toggle', async () => {
    resendCalls = [];
    resendBehavior = 'ok';

    const email = `${prefix}_flow@example.com`;
    const macChromeUa =
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36';
    const iosSafariUa =
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1';
    const winEdgeUa =
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0';

    // 1. First-time registration login -> writes history, isNewDevice=false, NO email sent
    const reg = await loginViaOtp(email, {
      userAgent: macChromeUa,
      resendApiKey: 're_live_mock_key',
      extraHeaders: { 'CF-Connecting-IP': '203.0.113.42' },
    });
    assert.equal(reg.body.isNewUser, true);
    assert.equal(resendCalls.length, 0);

    // 2. Returning user login on SAME device -> isNewDevice=false, NO email sent
    const sameDevice = await loginViaOtp(email, {
      userAgent: macChromeUa,
      resendApiKey: 're_live_mock_key',
    });
    assert.equal(sameDevice.body.isNewUser, false);
    assert.equal(resendCalls.length, 0);

    // 3. Returning user login on NEW device (iPhone Safari) -> isNewDevice=true, Resend alert sent via waitUntil
    const newDevice = await loginViaOtp(email, {
      userAgent: iosSafariUa,
      resendApiKey: 're_live_mock_key',
      extraHeaders: { 'CF-Connecting-IP': '198.51.100.77' },
    });
    assert.ok(newDevice.waitUntilCount >= 1, 'should schedule waitUntil task');
    assert.equal(resendCalls.length, 1);
    assert.deepEqual(resendCalls[0].to, [email]);
    assert.ok(resendCalls[0].subject.includes('Safari · iOS'));
    assert.ok(resendCalls[0].html.includes('Safari · iOS'));
    // Privacy minimization: no raw IP or full User-Agent string
    assert.ok(!resendCalls[0].html.includes('198.51.100.77'));
    assert.ok(!resendCalls[0].html.includes('AppleWebKit/605.1.15'));

    // Fetch login history and verify entries
    const { res: histRes } = await apiFetch('/api/auth/login-history', {
      cookies: newDevice.cookies,
    });
    assert.equal(histRes.status, 200);
    const histBody = (await histRes.json()) as {
      loginAlertNewDeviceEmail: boolean;
      history: LoginHistoryItemDto[];
    };
    assert.equal(histBody.loginAlertNewDeviceEmail, true);
    assert.equal(histBody.history.length, 3);
    assert.equal(histBody.history[0].deviceLabel, 'Safari · iOS');
    assert.equal(histBody.history[0].isNewDevice, true);
    assert.equal(histBody.history[0].isCurrent, true);
    assert.equal(histBody.history[0].status, 'active');
    assert.equal(histBody.history[0].alertEmailStatus, 'sent');
    assert.ok(histBody.history[0].alertEmailSentAt);
    assert.equal(histBody.history[2].isNewDevice, false);
    assert.equal(histBody.history[2].alertEmailStatus, 'not_needed');

    // 4. Disable new-device email alerts
    const { res: badPrefRes } = await apiFetch(
      '/api/auth/security/preferences',
      {
        method: 'PATCH',
        body: { loginAlertNewDeviceEmail: 'yes' },
        cookies: newDevice.cookies,
      },
    );
    assert.equal(badPrefRes.status, 400);

    const { res: prefRes } = await apiFetch('/api/auth/security/preferences', {
      method: 'PATCH',
      body: { loginAlertNewDeviceEmail: false },
      cookies: newDevice.cookies,
    });
    assert.equal(prefRes.status, 200);
    const prefBody = (await prefRes.json()) as {
      ok: true;
      loginAlertNewDeviceEmail: boolean;
    };
    assert.equal(prefBody.loginAlertNewDeviceEmail, false);

    // 5. Login from another NEW device (Edge · Windows) while disabled -> history recorded, NO email sent
    const disabledNewDevice = await loginViaOtp(email, {
      userAgent: winEdgeUa,
      resendApiKey: 're_live_mock_key',
    });
    assert.equal(resendCalls.length, 1, 'no additional email when disabled');

    const { res: histAfterDisableRes } = await apiFetch(
      '/api/auth/login-history',
      { cookies: disabledNewDevice.cookies },
    );
    const histAfterDisable = (await histAfterDisableRes.json()) as {
      loginAlertNewDeviceEmail: boolean;
      history: LoginHistoryItemDto[];
    };
    assert.equal(histAfterDisable.loginAlertNewDeviceEmail, false);
    assert.equal(histAfterDisable.history[0].deviceLabel, 'Edge · Windows');
    assert.equal(histAfterDisable.history[0].isNewDevice, true);
    assert.equal(
      histAfterDisable.history[0].alertEmailStatus,
      'skipped_disabled',
    );
  });

  it('never blocks login when Resend errors or is unconfigured, and works for 2FA TOTP/recovery logins', async () => {
    resendCalls = [];
    const email = `${prefix}_2fa@example.com`;
    const macChromeUa =
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Chrome/131.0.0.0 Safari/537.36';
    const linuxFirefoxUa =
      'Mozilla/5.0 (X11; Linux x86_64; rv:132.0) Gecko/20100101 Firefox/132.0';
    const androidChromeUa =
      'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/131.0.0.0 Mobile Safari/537.36';
    const ipadSafariUa =
      'Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1';

    // Register initial user
    const initial = await loginViaOtp(email, { userAgent: macChromeUa });

    // Enable 2FA TOTP
    const { res: setupRes } = await apiFetch('/api/auth/2fa/totp/setup', {
      method: 'POST',
      cookies: initial.cookies,
    });
    assert.equal(setupRes.status, 200);
    const setupBody = (await setupRes.json()) as { secret: string };
    const enableCode = await generateTotpCode(setupBody.secret);
    const { res: enableRes } = await apiFetch('/api/auth/2fa/totp/enable', {
      method: 'POST',
      body: { code: enableCode },
      cookies: initial.cookies,
    });
    assert.equal(enableRes.status, 200);
    const enableBody = (await enableRes.json()) as { recoveryCodes: string[] };

    // 1. 2FA TOTP login on new device with Resend 500 -> login still succeeds, alertEmailStatus = 'failed'
    resendBehavior = 'error_500';
    const step1 = await loginViaOtp(email, { userAgent: linuxFirefoxUa });
    assert.equal(step1.body.requiresTwoFactor, true);
    assert.ok(step1.body.challengeToken);

    const totpLoginCode = await generateTotpCode(
      setupBody.secret,
      Date.now() + 30_000,
    );
    const { res: totpRes } = await apiFetch('/api/auth/verify-2fa', {
      method: 'POST',
      body: {
        challengeToken: step1.body.challengeToken,
        code: totpLoginCode,
      },
      userAgent: linuxFirefoxUa,
      resendApiKey: 're_live_mock_key',
    });
    assert.equal(totpRes.status, 200);
    const totpCookies = extractCookies(totpRes);
    assert.equal(resendCalls.length, 1);

    // 2. 2FA recovery code login on new device with Resend network throw -> login still succeeds
    resendBehavior = 'network_throw';
    const step2 = await loginViaOtp(email, { userAgent: androidChromeUa });
    assert.equal(step2.body.requiresTwoFactor, true);
    const { res: recRes } = await apiFetch('/api/auth/verify-2fa', {
      method: 'POST',
      body: {
        challengeToken: step2.body.challengeToken,
        recoveryCode: enableBody.recoveryCodes[0],
      },
      userAgent: androidChromeUa,
      resendApiKey: 're_live_mock_key',
    });
    assert.equal(recRes.status, 200);

    // 3. 2FA recovery code login on new device with UNCONFIGURED Resend key -> skipped_unconfigured
    resendBehavior = 'ok';
    const step3 = await loginViaOtp(email, { userAgent: ipadSafariUa });
    const { res: unconfRes } = await apiFetch('/api/auth/verify-2fa', {
      method: 'POST',
      body: {
        challengeToken: step3.body.challengeToken,
        recoveryCode: enableBody.recoveryCodes[1],
      },
      userAgent: ipadSafariUa,
      resendApiKey: '',
    });
    assert.equal(unconfRes.status, 200);

    const { res: histRes } = await apiFetch('/api/auth/login-history', {
      cookies: totpCookies,
    });
    const histBody = (await histRes.json()) as {
      history: LoginHistoryItemDto[];
    };
    const byDevice = new Map(histBody.history.map((h) => [h.deviceLabel, h]));

    assert.equal(byDevice.get('Firefox · Linux')?.authMethod, 'totp');
    assert.equal(byDevice.get('Firefox · Linux')?.isNewDevice, true);
    assert.equal(byDevice.get('Firefox · Linux')?.alertEmailStatus, 'failed');

    assert.equal(byDevice.get('Chrome · Android')?.authMethod, 'recovery_code');
    assert.equal(byDevice.get('Chrome · Android')?.alertEmailStatus, 'failed');

    assert.equal(
      byDevice.get('Safari · iPadOS')?.alertEmailStatus,
      'skipped_unconfigured',
    );
  });

  it('syncs terminal statuses on single revoke, revoke-others, logout, and cleans up history on permanent account deletion', async () => {
    resendCalls = [];
    resendBehavior = 'ok';

    const email = `${prefix}_lifecycle@example.com`;
    const devA = await loginViaOtp(email, {
      userAgent:
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Chrome/131.0.0.0 Safari/537.36',
    });
    await loginViaOtp(email, {
      userAgent:
        'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Version/18.0 Mobile/15E148 Safari/604.1',
    });
    const devC = await loginViaOtp(email, {
      userAgent:
        'Mozilla/5.0 (X11; Linux x86_64; rv:132.0) Gecko/20100101 Firefox/132.0',
    });
    await loginViaOtp(email, {
      userAgent:
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0',
    });

    const userId = devA.body.user?.id;
    assert.ok(userId);

    // Active sessions seen from devA should be 4
    const { res: sessionsRes } = await apiFetch('/api/auth/sessions', {
      cookies: devA.cookies,
    });
    const { sessions } = (await sessionsRes.json()) as {
      sessions: Array<{ id: string; deviceLabel: string; isCurrent: boolean }>;
    };
    assert.equal(sessions.length, 4);

    // 1. Single-device remote revoke of devB (Safari · iOS) from devA
    const devBSession = sessions.find((s) => s.deviceLabel === 'Safari · iOS');
    assert.ok(devBSession);
    const { res: revokeOneRes } = await apiFetch(
      `/api/auth/sessions/${devBSession.id}`,
      {
        method: 'DELETE',
        cookies: devA.cookies,
      },
    );
    assert.equal(revokeOneRes.status, 200);

    // 2. Active logout of devC (Firefox · Linux)
    const { res: logoutRes } = await apiFetch('/api/auth/logout', {
      method: 'POST',
      cookies: devC.cookies,
    });
    assert.equal(logoutRes.status, 200);

    // 3. Bulk revoke other sessions from devA (should revoke devD: Edge · Windows)
    const { res: revokeOthersRes } = await apiFetch(
      '/api/auth/sessions/revoke-others',
      {
        method: 'POST',
        cookies: devA.cookies,
      },
    );
    assert.equal(revokeOthersRes.status, 200);
    const revokeOthersBody = (await revokeOthersRes.json()) as {
      revokedCount: number;
    };
    assert.equal(revokeOthersBody.revokedCount, 1);

    // Verify login history retains all 4 records with exact terminal statuses and endedAt
    const { res: histRes } = await apiFetch('/api/auth/login-history', {
      cookies: devA.cookies,
    });
    assert.equal(histRes.status, 200);
    const { history } = (await histRes.json()) as {
      history: LoginHistoryItemDto[];
    };
    assert.equal(history.length, 4);
    const byDevice = new Map(history.map((h) => [h.deviceLabel, h]));

    assert.equal(byDevice.get('Chrome · macOS')?.status, 'active');
    assert.equal(byDevice.get('Chrome · macOS')?.isCurrent, true);
    assert.equal(byDevice.get('Chrome · macOS')?.endedAt, null);

    assert.equal(byDevice.get('Safari · iOS')?.status, 'revoked');
    assert.ok(byDevice.get('Safari · iOS')?.endedAt);

    assert.equal(byDevice.get('Firefox · Linux')?.status, 'logged_out');
    assert.ok(byDevice.get('Firefox · Linux')?.endedAt);

    assert.equal(byDevice.get('Edge · Windows')?.status, 'revoked');
    assert.ok(byDevice.get('Edge · Windows')?.endedAt);

    // 4. Permanent account deletion must remove all login history rows
    const { res: sendDelRes } = await apiFetch('/api/auth/delete/send-code', {
      method: 'POST',
      cookies: devA.cookies,
    });
    assert.equal(sendDelRes.status, 200);
    const { devCode } = (await sendDelRes.json()) as { devCode: string };

    const { res: confirmDelRes } = await apiFetch('/api/auth/delete/confirm', {
      method: 'POST',
      body: { code: devCode, confirmAcknowledge: true },
      cookies: devA.cookies,
    });
    assert.equal(confirmDelRes.status, 200);

    const remainingHistory = await db
      .prepare(
        'SELECT COUNT(*) AS cnt FROM user_login_history WHERE user_id = ?',
      )
      .bind(userId)
      .first<{ cnt: number }>();
    assert.equal(Number(remainingHistory?.cnt ?? 0), 0);
  });

  it('writes in-app security_new_device_login notifications bypassing mute/pref rules, fixes email deep link to /settings/security, and supports alert acknowledgement & revoke auto-ack', async () => {
    resendCalls = [];
    resendBehavior = 'ok';

    const email = `${prefix}_inapp_alerts@example.com`;
    const macChromeUa =
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36';
    const iosSafariUa =
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1';
    const linuxFirefoxUa =
      'Mozilla/5.0 (X11; Linux x86_64; rv:132.0) Gecko/20100101 Firefox/132.0';

    // 1. Register on initial device
    const reg = await loginViaOtp(email, {
      userAgent: macChromeUa,
    });
    const userId = reg.body.user?.id;
    assert.ok(userId);

    // Enable strict notification preferences + muted word matching "Safari"
    const nowIso = new Date().toISOString();
    await db
      .prepare(
        `INSERT OR REPLACE INTO user_notification_preferences (
           user_id, allow_like, allow_comment, allow_mention, allow_repost, allow_quote, allow_follow,
           only_from_following, for_not_following, for_not_followers, for_new_accounts, for_no_avatar, updated_at
         ) VALUES (?, 0, 0, 0, 0, 0, 0, 1, 'drop', 'drop', 'drop', 'drop', ?)`,
      )
      .bind(userId, nowIso)
      .run();
    await db
      .prepare(
        `INSERT INTO user_muted_words (
           id, user_id, keyword, target, actor_scope, action, contexts, mute_notifications, expires_at, created_at
         ) VALUES (?, ?, 'Safari', 'both', 'all', 'hide', '["home","notifications"]', 1, NULL, ?)`,
      )
      .bind(`${prefix}_mw_1`, userId, nowIso)
      .run();

    // 2. Ensure RESEND_API_KEY is unconfigured -> new device login still writes in-app notification
    await db
      .prepare('UPDATE admin_config SET resend_api_key = ? WHERE id = 1')
      .bind('')
      .run();

    const secondLogin = await loginViaOtp(email, { userAgent: iosSafariUa });
    assert.equal(secondLogin.body.ok, true);

    const histRes = await apiFetch('/api/auth/login-history', {
      cookies: reg.cookies,
    });
    assert.equal(histRes.res.status, 200);
    const histBody = (await histRes.res.json()) as {
      history: Array<
        LoginHistoryItemDto & { alertAcknowledgedAt: string | null }
      >;
    };
    const iosEntry = histBody.history.find(
      (h) => h.deviceLabel === 'Safari · iOS',
    );
    assert.ok(iosEntry);
    assert.equal(iosEntry.isNewDevice, true);
    assert.equal(iosEntry.alertEmailStatus, 'skipped_unconfigured');
    assert.equal(iosEntry.alertAcknowledgedAt, null);

    // Verify in-app notification exists and bypasses strict preferences + muted words
    const notifRes = await apiFetch(
      '/api/notifications?type=security_new_device_login',
      { cookies: reg.cookies },
    );
    assert.equal(notifRes.res.status, 200);
    const notifBody = (await notifRes.res.json()) as {
      notifications: Array<{
        id: string;
        type: string;
        contentPreview: string;
        filteredReason?: string | null;
      }>;
      unreadByType: { security_new_device_login: number };
    };
    assert.equal(notifBody.notifications.length, 1);
    assert.equal(notifBody.notifications[0]?.type, 'security_new_device_login');
    assert.ok(
      notifBody.notifications[0]?.contentPreview.includes('Safari · iOS'),
    );
    assert.ok(
      !notifBody.notifications[0]?.contentPreview.includes('Mobile/15E148'),
      'notification preview must not expose raw User-Agent',
    );
    assert.equal(notifBody.unreadByType.security_new_device_login, 1);

    // 3. Unacknowledged new-device alerts endpoint returns the alert, and acknowledge clears it
    const alertsRes1 = await apiFetch('/api/auth/security/new-device-alerts', {
      cookies: reg.cookies,
    });
    assert.equal(alertsRes1.res.status, 200);
    const alertsBody1 = (await alertsRes1.res.json()) as {
      alerts: Array<{ id: string; deviceLabel: string }>;
      count: number;
    };
    assert.equal(alertsBody1.count, 1);
    assert.equal(alertsBody1.alerts[0]?.deviceLabel, 'Safari · iOS');

    const ackRes = await apiFetch(
      '/api/auth/security/new-device-alerts/acknowledge',
      {
        method: 'POST',
        body: { id: iosEntry.id },
        cookies: reg.cookies,
      },
    );
    assert.equal(ackRes.res.status, 200);
    const ackBody = (await ackRes.res.json()) as {
      ok: boolean;
      acknowledgedCount: number;
    };
    assert.equal(ackBody.ok, true);
    assert.equal(ackBody.acknowledgedCount, 1);

    const alertsRes2 = await apiFetch('/api/auth/security/new-device-alerts', {
      cookies: reg.cookies,
    });
    const alertsBody2 = (await alertsRes2.res.json()) as {
      alerts: Array<{ id: string }>;
      count: number;
    };
    assert.equal(alertsBody2.count, 0);

    // 4. Configure Resend via env -> login on third new device -> email deep link points to /settings/security?focus=sessions
    const thirdLogin = await loginViaOtp(email, {
      userAgent: linuxFirefoxUa,
      resendApiKey: 're_test_deeplink_key',
    });
    assert.equal(thirdLogin.body.ok, true);

    assert.equal(resendCalls.length, 1);
    assert.ok(
      resendCalls[0]?.html.includes('/settings/security?focus=sessions'),
      `expected /settings/security deep link in email html, got: ${resendCalls[0]?.html}`,
    );
    assert.ok(
      !resendCalls[0]?.html.includes('href="http://localhost/settings"'),
      'email link must not point to legacy /settings root',
    );

    // Verify new alert is active, then revoke its session -> automatically acknowledged
    const alertsRes3 = await apiFetch('/api/auth/security/new-device-alerts', {
      cookies: reg.cookies,
    });
    const alertsBody3 = (await alertsRes3.res.json()) as {
      alerts: Array<{
        id: string;
        sessionId: string | null;
        deviceLabel: string;
      }>;
      count: number;
    };
    assert.equal(alertsBody3.count, 1);
    assert.equal(alertsBody3.alerts[0]?.deviceLabel, 'Firefox · Linux');
    assert.ok(alertsBody3.alerts[0]?.sessionId);

    const revokeRes = await apiFetch(
      `/api/auth/sessions/${alertsBody3.alerts[0]?.sessionId}`,
      {
        method: 'DELETE',
        cookies: reg.cookies,
      },
    );
    assert.equal(revokeRes.res.status, 200);

    const alertsRes4 = await apiFetch('/api/auth/security/new-device-alerts', {
      cookies: reg.cookies,
    });
    const alertsBody4 = (await alertsRes4.res.json()) as { count: number };
    assert.equal(alertsBody4.count, 0);
  });
});
