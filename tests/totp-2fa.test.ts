import assert from 'node:assert/strict';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import type { D1Database } from '@cloudflare/workers-types';
import { Hono } from 'hono';
import { getPlatformProxy } from 'wrangler';
import { buildQrSvgPath, generateQrMatrix } from '../client/src/lib/qrCode';
import {
  buildTotpOtpauthUri,
  decodeBase32,
  decryptAes256Gcm,
  encodeBase32,
  encryptAes256Gcm,
  generateRecoveryCodes,
  generateTotpCode,
  generateTotpSecret,
  hashRecoveryCode,
  normalizeRecoveryCode,
  verifyTotpCode,
} from '../src/lib/crypto';
import { authRoutes } from '../src/routes/auth';
import type { AppEnv, Bindings } from '../src/types';

const app = new Hono<AppEnv>();
app.route('/api/auth', authRoutes);

const TEST_ENCRYPTION_KEY =
  '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

function extractCookieHeader(res: Response): string {
  const raw = res.headers.getSetCookie
    ? res.headers.getSetCookie()
    : [res.headers.get('set-cookie')].filter((v): v is string => Boolean(v));
  return raw
    .map((line) => line.split(';')[0]?.trim())
    .filter(Boolean)
    .join('; ');
}

describe('Web Crypto TOTP, Base32, AES-256-GCM, recovery codes, and QR generator', () => {
  it('encodes and decodes Base32 accurately', () => {
    const raw = new TextEncoder().encode('12345678901234567890');
    const encoded = encodeBase32(raw);
    assert.equal(encoded, 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ');
    const decoded = decodeBase32(encoded);
    assert.equal(new TextDecoder().decode(decoded), '12345678901234567890');

    // Accepts lowercase, spaces, hyphens, and padding
    const decodedFlexible = decodeBase32('gezd-gnbv gy3t qojq====');
    assert.equal(new TextDecoder().decode(decodedFlexible), '1234567890');

    assert.throws(() => decodeBase32('INVALID!@#'));
  });

  it('matches official RFC 6238 Appendix B SHA-1 test vectors', async () => {
    // Secret: ASCII "12345678901234567890" -> Base32 GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ
    const secretBase32 = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';
    const vectors: Array<{ seconds: number; expected8: string }> = [
      { seconds: 59, expected8: '94287082' },
      { seconds: 1111111109, expected8: '07081804' },
      { seconds: 1111111111, expected8: '14050471' },
      { seconds: 1234567890, expected8: '89005924' },
      { seconds: 2000000000, expected8: '69279037' },
      { seconds: 20000000000, expected8: '65353130' },
    ];

    for (const v of vectors) {
      const code8 = await generateTotpCode(secretBase32, v.seconds * 1000, {
        digits: 8,
      });
      assert.equal(
        code8,
        v.expected8,
        `RFC 6238 8-digit vector mismatch at T=${v.seconds}`,
      );

      const code6 = await generateTotpCode(secretBase32, v.seconds * 1000, {
        digits: 6,
      });
      assert.equal(code6, v.expected8.slice(-6));
    }
  });

  it('verifies ±1 window (30s skew) and rejects replayed or older time steps', async () => {
    const secret = generateTotpSecret(20);
    const baseMs = 1_700_000_015_000; // mid-step
    const prevCode = await generateTotpCode(secret, baseMs - 30_000);
    const currCode = await generateTotpCode(secret, baseMs);
    const nextCode = await generateTotpCode(secret, baseMs + 30_000);
    const tooOldCode = await generateTotpCode(secret, baseMs - 60_000);

    const currRes = await verifyTotpCode(secret, currCode, {
      timestampMs: baseMs,
    });
    assert.equal(currRes.valid, true);
    assert.equal(typeof currRes.matchedStep, 'number');

    const prevRes = await verifyTotpCode(secret, prevCode, {
      timestampMs: baseMs,
    });
    assert.equal(prevRes.valid, true);

    const nextRes = await verifyTotpCode(secret, nextCode, {
      timestampMs: baseMs,
    });
    assert.equal(nextRes.valid, true);

    const oldRes = await verifyTotpCode(secret, tooOldCode, {
      timestampMs: baseMs,
    });
    assert.equal(oldRes.valid, false);

    // Anti-replay: same step and earlier step must be rejected once currRes.matchedStep is recorded
    const replaySame = await verifyTotpCode(secret, currCode, {
      timestampMs: baseMs,
      lastUsedStep: currRes.matchedStep,
    });
    assert.equal(replaySame.valid, false);
    assert.equal(replaySame.replayed, true);

    const replayOlder = await verifyTotpCode(secret, prevCode, {
      timestampMs: baseMs,
      lastUsedStep: currRes.matchedStep,
    });
    assert.equal(replayOlder.valid, false);
    assert.equal(replayOlder.replayed, true);

    // Next step is still accepted
    const acceptNext = await verifyTotpCode(secret, nextCode, {
      timestampMs: baseMs,
      lastUsedStep: currRes.matchedStep,
    });
    assert.equal(acceptNext.valid, true);
  });

  it('encrypts and decrypts secrets with AES-256-GCM and detects tampering', async () => {
    const secret = generateTotpSecret(20);
    const enc1 = await encryptAes256Gcm(secret, TEST_ENCRYPTION_KEY);
    const enc2 = await encryptAes256Gcm(secret, TEST_ENCRYPTION_KEY);

    assert.notEqual(enc1.ciphertext, secret);
    assert.notEqual(enc1.iv, enc2.iv);
    assert.notEqual(enc1.ciphertext, enc2.ciphertext);
    assert.equal(enc1.iv.length, 24); // 12 bytes hex

    const decrypted = await decryptAes256Gcm(
      enc1.ciphertext,
      enc1.iv,
      TEST_ENCRYPTION_KEY,
    );
    assert.equal(decrypted, secret);

    // Passphrase key material (non-hex) also works via SHA-256 derivation
    const encPass = await encryptAes256Gcm(
      secret,
      'my-strong-passphrase-key-2026',
    );
    const decPass = await decryptAes256Gcm(
      encPass.ciphertext,
      encPass.iv,
      'my-strong-passphrase-key-2026',
    );
    assert.equal(decPass, secret);

    // Tampered ciphertext must fail authentication tag check
    const tampered =
      (enc1.ciphertext[0] === 'a' ? 'b' : 'a') + enc1.ciphertext.slice(1);
    await assert.rejects(() =>
      decryptAes256Gcm(tampered, enc1.iv, TEST_ENCRYPTION_KEY),
    );
  });

  it('generates 10 unique recovery codes and hashes normalized forms consistently', async () => {
    const codes = generateRecoveryCodes(10);
    assert.equal(codes.length, 10);
    assert.equal(new Set(codes).size, 10);
    for (const c of codes) {
      assert.match(
        c,
        /^[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{4}-[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{4}$/,
      );
    }
    const sample = codes[0];
    assert.equal(
      normalizeRecoveryCode(sample.toLowerCase().replace('-', ' ')),
      normalizeRecoveryCode(sample),
    );
    const h1 = await hashRecoveryCode(sample, 'deadbeef');
    const h2 = await hashRecoveryCode(
      sample.toLowerCase().replace('-', ''),
      'deadbeef',
    );
    assert.equal(h1, h2);
  });

  it('generates valid QR code SVG path for otpauth://totp URI', () => {
    const uri = buildTotpOtpauthUri({
      issuer: 'dev社区',
      accountName: 'tester@example.com',
      secretBase32: 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ',
    });
    assert.ok(uri.startsWith('otpauth://totp/'));
    const matrix = generateQrMatrix(uri);
    assert.ok(matrix.size >= 21 && matrix.size <= 57);
    assert.equal(matrix.modules.length, matrix.size);
    const svg = buildQrSvgPath(uri);
    assert.equal(svg.viewBoxSize, matrix.size + 8);
    assert.ok(svg.path.length > 100);
  });
});

describe('TOTP 2FA & recovery codes API integration with D1', () => {
  let proxy: Awaited<ReturnType<typeof getPlatformProxy>>;
  let db: D1Database;

  before(async () => {
    proxy = await getPlatformProxy({
      configPath: path.resolve(process.cwd(), 'wrangler.toml'),
      persist: {
        path: path.resolve(process.cwd(), '.wrangler/state/v3'),
      },
    });
    db = (proxy.env as { DB: D1Database }).DB;
  });

  after(async () => {
    await proxy.dispose();
  });

  function makeEnv(overrides?: Partial<Bindings>): Bindings {
    return {
      DB: db,
      ASSETS: {
        fetch: async () => new Response('Not Found', { status: 404 }),
      } as unknown as Bindings['ASSETS'],
      USER_REALTIME: {} as unknown as Bindings['USER_REALTIME'],
      TOTP_ENCRYPTION_KEY: TEST_ENCRYPTION_KEY,
      ...overrides,
    };
  }

  async function registerAndLogin(
    email: string,
    nickname: string,
    env: Bindings = makeEnv(),
  ): Promise<{ cookie: string; userId: string }> {
    const sendRes = await app.fetch(
      new Request('http://127.0.0.1/api/auth/send-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      }),
      env,
    );
    assert.equal(sendRes.status, 200);
    const sendJson = (await sendRes.json()) as { devCode: string };

    const verifyRes = await app.fetch(
      new Request('http://127.0.0.1/api/auth/verify-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, code: sendJson.devCode, nickname }),
      }),
      env,
    );
    assert.equal(verifyRes.status, 200);
    const verifyJson = (await verifyRes.json()) as {
      user: { id: string };
    };
    const cookie = extractCookieHeader(verifyRes);
    assert.ok(cookie.includes('session_token='));
    return { cookie, userId: verifyJson.user.id };
  }

  async function clearOtpCooldown(email: string) {
    await db
      .prepare('DELETE FROM email_otps WHERE LOWER(email) = ?')
      .bind(email.toLowerCase())
      .run();
  }

  it('rejects TOTP setup in production when TOTP_ENCRYPTION_KEY is missing', async () => {
    const email = `prod-guard-${Date.now()}@example.com`;
    const { cookie } = await registerAndLogin(email, '生产护栏测试');
    const prodEnv = makeEnv({
      TOTP_ENCRYPTION_KEY: undefined,
      ALLOW_DEV_OTP_FALLBACK: undefined,
    });

    const setupRes = await app.fetch(
      new Request('https://community.example.com/api/auth/2fa/totp/setup', {
        method: 'POST',
        headers: { Cookie: cookie },
      }),
      prodEnv,
    );
    assert.equal(setupRes.status, 503);
    const body = (await setupRes.json()) as { error: string };
    assert.match(body.error, /TOTP_ENCRYPTION_KEY/);
  });

  it('runs full 2FA lifecycle: setup, enable, anti-replay, 2-step login, brute-force limit, recovery code single-use, regenerate, email rebind, and permanent delete cleanup', async () => {
    const email = `totp-flow-${Date.now()}@example.com`;
    const newEmail = `totp-flow-new-${Date.now()}@example.com`;
    const env = makeEnv();
    const { cookie, userId } = await registerAndLogin(email, '双因素全流程');

    // 1. Initial status is disabled
    const status0 = await app.fetch(
      new Request('http://127.0.0.1/api/auth/2fa/status', {
        headers: { Cookie: cookie },
      }),
      env,
    );
    assert.equal(status0.status, 200);
    const status0Json = (await status0.json()) as {
      enabled: boolean;
      recoveryCodesRemaining: number;
    };
    assert.equal(status0Json.enabled, false);
    assert.equal(status0Json.recoveryCodesRemaining, 0);

    // 2. Setup TOTP and verify secret is stored encrypted (never plaintext)
    const setupRes = await app.fetch(
      new Request('http://127.0.0.1/api/auth/2fa/totp/setup', {
        method: 'POST',
        headers: { Cookie: cookie },
      }),
      env,
    );
    assert.equal(setupRes.status, 200);
    const setupJson = (await setupRes.json()) as {
      secret: string;
      otpauthUri: string;
    };
    assert.ok(setupJson.secret.length >= 32);
    assert.ok(setupJson.otpauthUri.includes(`secret=${setupJson.secret}`));

    const storedFactor = await db
      .prepare(
        'SELECT secret_ciphertext, secret_iv, enabled FROM user_totp_factors WHERE user_id = ?',
      )
      .bind(userId)
      .first<{
        secret_ciphertext: string;
        secret_iv: string;
        enabled: number;
      }>();
    assert.ok(storedFactor);
    assert.equal(storedFactor.enabled, 0);
    assert.notEqual(storedFactor.secret_ciphertext, setupJson.secret);

    // 3. Enable TOTP with valid 6-digit code
    const enableCode = await generateTotpCode(setupJson.secret, Date.now());
    const enableRes = await app.fetch(
      new Request('http://127.0.0.1/api/auth/2fa/totp/enable', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: cookie,
        },
        body: JSON.stringify({ code: enableCode }),
      }),
      env,
    );
    assert.equal(enableRes.status, 200);
    const enableJson = (await enableRes.json()) as {
      enabled: boolean;
      recoveryCodes: string[];
      recoveryCodesRemaining: number;
    };
    assert.equal(enableJson.enabled, true);
    assert.equal(enableJson.recoveryCodes.length, 10);
    assert.equal(enableJson.recoveryCodesRemaining, 10);

    // Ensure recovery codes in DB are hashed, never stored in plaintext
    const dbCodes = await db
      .prepare('SELECT code_hash FROM user_recovery_codes WHERE user_id = ?')
      .bind(userId)
      .all<{ code_hash: string }>();
    assert.equal(dbCodes.results.length, 10);
    for (const row of dbCodes.results) {
      assert.equal(enableJson.recoveryCodes.includes(row.code_hash), false);
    }

    // 4. Anti-replay: reusing the exact same TOTP code in the same 30s step must be rejected
    const replayRegenRes = await app.fetch(
      new Request('http://127.0.0.1/api/auth/2fa/recovery-codes/regenerate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: cookie,
        },
        body: JSON.stringify({ code: enableCode }),
      }),
      env,
    );
    assert.equal(replayRegenRes.status, 401);

    // 5. Two-step login challenge: verify-code returns requiresTwoFactor=true and sets NO session cookie
    await clearOtpCooldown(email);
    const send2Res = await app.fetch(
      new Request('http://127.0.0.1/api/auth/send-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      }),
      env,
    );
    const send2Json = (await send2Res.json()) as { devCode: string };

    const verify2Res = await app.fetch(
      new Request('http://127.0.0.1/api/auth/verify-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, code: send2Json.devCode }),
      }),
      env,
    );
    assert.equal(verify2Res.status, 200);
    assert.equal(extractCookieHeader(verify2Res), '');
    const challengeJson = (await verify2Res.json()) as {
      requiresTwoFactor: boolean;
      challengeToken: string;
    };
    assert.equal(challengeJson.requiresTwoFactor, true);
    assert.ok(challengeJson.challengeToken.length >= 32);

    // 6. Brute-force protection: 5 wrong attempts lock/consume challenge
    for (let i = 1; i <= 5; i++) {
      const badRes = await app.fetch(
        new Request('http://127.0.0.1/api/auth/verify-2fa', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            challengeToken: challengeJson.challengeToken,
            recoveryCode: 'AAAA-BBBB',
          }),
        }),
        env,
      );
      assert.equal(badRes.status, i < 5 ? 401 : 429);
    }

    // 7. Create a new login challenge and complete login using recovery code #0
    await clearOtpCooldown(email);
    const send3Res = await app.fetch(
      new Request('http://127.0.0.1/api/auth/send-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      }),
      env,
    );
    const send3Json = (await send3Res.json()) as { devCode: string };
    const verify3Res = await app.fetch(
      new Request('http://127.0.0.1/api/auth/verify-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, code: send3Json.devCode }),
      }),
      env,
    );
    const challenge3 = (await verify3Res.json()) as { challengeToken: string };

    const usedRecoveryCode = enableJson.recoveryCodes[0];
    const mfaSuccessRes = await app.fetch(
      new Request('http://127.0.0.1/api/auth/verify-2fa', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          challengeToken: challenge3.challengeToken,
          recoveryCode: usedRecoveryCode,
        }),
      }),
      env,
    );
    assert.equal(mfaSuccessRes.status, 200);
    const newCookie = extractCookieHeader(mfaSuccessRes);
    assert.ok(newCookie.includes('session_token='));
    const mfaSuccessJson = (await mfaSuccessRes.json()) as {
      usedRecoveryCode: boolean;
      recoveryCodesRemaining: number;
      user: { id: string };
    };
    assert.equal(mfaSuccessJson.usedRecoveryCode, true);
    assert.equal(mfaSuccessJson.recoveryCodesRemaining, 9);
    assert.equal(mfaSuccessJson.user.id, userId);

    // 8. Reusing the already-consumed recovery code fails
    const emailSendCurr = await app.fetch(
      new Request('http://127.0.0.1/api/auth/email/send-current-code', {
        method: 'POST',
        headers: { Cookie: newCookie },
      }),
      env,
    );
    const currOtp = ((await emailSendCurr.json()) as { devCode: string })
      .devCode;

    const emailSendNew = await app.fetch(
      new Request('http://127.0.0.1/api/auth/email/send-new-code', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: newCookie,
        },
        body: JSON.stringify({ newEmail, currentCode: currOtp }),
      }),
      env,
    );
    const newOtp = ((await emailSendNew.json()) as { devCode: string }).devCode;

    // Missing 2FA credential on email confirm is rejected
    const emailConfirmNo2fa = await app.fetch(
      new Request('http://127.0.0.1/api/auth/email/confirm', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: newCookie,
        },
        body: JSON.stringify({
          newEmail,
          currentCode: currOtp,
          newCode: newOtp,
        }),
      }),
      env,
    );
    assert.equal(emailConfirmNo2fa.status, 400);

    // Reusing consumed recovery code is rejected
    const emailConfirmReused = await app.fetch(
      new Request('http://127.0.0.1/api/auth/email/confirm', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: newCookie,
        },
        body: JSON.stringify({
          newEmail,
          currentCode: currOtp,
          newCode: newOtp,
          recoveryCode: usedRecoveryCode,
        }),
      }),
      env,
    );
    assert.equal(emailConfirmReused.status, 401);

    // Valid unused recovery code #1 succeeds for email rebinding
    const emailConfirmOk = await app.fetch(
      new Request('http://127.0.0.1/api/auth/email/confirm', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: newCookie,
        },
        body: JSON.stringify({
          newEmail,
          currentCode: currOtp,
          newCode: newOtp,
          recoveryCode: enableJson.recoveryCodes[1],
        }),
      }),
      env,
    );
    assert.equal(emailConfirmOk.status, 200);

    // 9. Regenerate recovery codes (using next time step to avoid same-step replay)
    const nextStepCode = await generateTotpCode(
      setupJson.secret,
      Date.now() + 30_000,
    );
    const regenRes = await app.fetch(
      new Request('http://127.0.0.1/api/auth/2fa/recovery-codes/regenerate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: newCookie,
        },
        body: JSON.stringify({ code: nextStepCode }),
      }),
      env,
    );
    assert.equal(regenRes.status, 200);
    const regenJson = (await regenRes.json()) as {
      recoveryCodes: string[];
      recoveryCodesRemaining: number;
    };
    assert.equal(regenJson.recoveryCodes.length, 10);
    assert.equal(regenJson.recoveryCodesRemaining, 10);

    // 10. Permanent deletion: blocked without 2FA, blocked with old invalidated recovery code, succeeds with new recovery code, and cleans up all 2FA tables
    const delSendRes = await app.fetch(
      new Request('http://127.0.0.1/api/auth/delete/send-code', {
        method: 'POST',
        headers: { Cookie: newCookie },
      }),
      env,
    );
    const delOtp = ((await delSendRes.json()) as { devCode: string }).devCode;

    const delBlockedNo2fa = await app.fetch(
      new Request('http://127.0.0.1/api/auth/delete/confirm', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: newCookie,
        },
        body: JSON.stringify({ code: delOtp, confirmAcknowledge: true }),
      }),
      env,
    );
    assert.equal(delBlockedNo2fa.status, 400);

    const delBlockedOldCode = await app.fetch(
      new Request('http://127.0.0.1/api/auth/delete/confirm', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: newCookie,
        },
        body: JSON.stringify({
          code: delOtp,
          confirmAcknowledge: true,
          recoveryCode: enableJson.recoveryCodes[2],
        }),
      }),
      env,
    );
    assert.equal(delBlockedOldCode.status, 401);

    const delOk = await app.fetch(
      new Request('http://127.0.0.1/api/auth/delete/confirm', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: newCookie,
        },
        body: JSON.stringify({
          code: delOtp,
          confirmAcknowledge: true,
          recoveryCode: regenJson.recoveryCodes[0],
        }),
      }),
      env,
    );
    assert.equal(delOk.status, 200);

    // Verify zero residual rows in all 2FA tables
    const leftFactors = await db
      .prepare(
        'SELECT COUNT(*) AS cnt FROM user_totp_factors WHERE user_id = ?',
      )
      .bind(userId)
      .first<{ cnt: number }>();
    const leftCodes = await db
      .prepare(
        'SELECT COUNT(*) AS cnt FROM user_recovery_codes WHERE user_id = ?',
      )
      .bind(userId)
      .first<{ cnt: number }>();
    const leftChallenges = await db
      .prepare(
        'SELECT COUNT(*) AS cnt FROM auth_mfa_challenges WHERE user_id = ?',
      )
      .bind(userId)
      .first<{ cnt: number }>();

    assert.equal(Number(leftFactors?.cnt ?? 0), 0);
    assert.equal(Number(leftCodes?.cnt ?? 0), 0);
    assert.equal(Number(leftChallenges?.cnt ?? 0), 0);
  });
});
