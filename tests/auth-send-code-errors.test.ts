import assert from 'node:assert/strict';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import type { D1Database } from '@cloudflare/workers-types';
import { Hono } from 'hono';
import { getPlatformProxy } from 'wrangler';
import { authRoutes } from '../src/routes/auth';
import type { AppEnv } from '../src/types';

const app = new Hono<AppEnv>();
app.route('/api/auth', authRoutes);

function assertNoInternalJargon(message: string): void {
  assert.doesNotMatch(message, /resend/i);
  assert.doesNotMatch(message, /\/admin/i);
  assert.doesNotMatch(message, /api\s*key/i);
}

describe('POST /api/auth/send-code user-facing error responses and OTP rollback', () => {
  let disposeProxy: () => Promise<void>;
  let db: D1Database;
  let originalResendKey = '';

  const prefix = `sendcode_err_${Date.now()}`;

  async function postSendCode(
    email: string,
    options: {
      origin?: string;
      resendApiKey?: string;
      allowDevFallback?: string;
    } = {},
  ): Promise<Response> {
    const origin = options.origin ?? 'https://community.example.com';
    return app.fetch(
      new Request(`${origin}/api/auth/send-code`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      }),
      {
        DB: db,
        RESEND_API_KEY: options.resendApiKey,
        ALLOW_DEV_OTP_FALLBACK: options.allowDevFallback,
      },
    );
  }

  async function countOtpsForEmail(email: string): Promise<number> {
    const row = await db
      .prepare('SELECT COUNT(*) AS cnt FROM email_otps WHERE email = ?')
      .bind(email.trim().toLowerCase())
      .first<{ cnt: number }>();
    return Number(row?.cnt ?? 0);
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
    await db
      .prepare('DELETE FROM email_otps WHERE email LIKE ?')
      .bind(`${prefix}%`)
      .run();
    await disposeProxy();
  });

  it('returns 502 with user-facing copy and rolls back OTP when Resend responds with non-2xx', async () => {
    const email = `${prefix}_502_http@example.com`;
    const originalFetch = globalThis.fetch;
    globalThis.fetch = (async () =>
      new Response('upstream failure', { status: 500 })) as typeof fetch;

    try {
      const res = await postSendCode(email, {
        resendApiKey: 're_test_dummy_key_123456',
      });
      assert.equal(res.status, 502);
      const body = (await res.json()) as { error: string };
      assert.equal(body.error, '验证码发送失败，请稍后重试');
      assertNoInternalJargon(body.error);
      assert.equal(await countOtpsForEmail(email), 0);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it('returns 502 with user-facing copy and rolls back OTP when email provider request throws', async () => {
    const email = `${prefix}_502_net@example.com`;
    const originalFetch = globalThis.fetch;
    globalThis.fetch = (async () => {
      throw new Error('network unreachable');
    }) as typeof fetch;

    try {
      const res = await postSendCode(email, {
        resendApiKey: 're_test_dummy_key_123456',
      });
      assert.equal(res.status, 502);
      const body = (await res.json()) as { error: string };
      assert.equal(body.error, '邮件服务暂时不可用，请稍后重试');
      assertNoInternalJargon(body.error);
      assert.equal(await countOtpsForEmail(email), 0);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it('returns 503 with user-facing copy and rolls back OTP when email service is not configured on non-localhost', async () => {
    const email = `${prefix}_503_unconfigured@example.com`;
    const res = await postSendCode(email, {
      origin: 'https://community.example.com',
      resendApiKey: '',
      allowDevFallback: 'false',
    });

    assert.equal(res.status, 503);
    const body = (await res.json()) as { error: string };
    assert.equal(
      body.error,
      '登录邮件服务暂不可用，请稍后重试或联系站点管理员',
    );
    assertNoInternalJargon(body.error);
    assert.equal(await countOtpsForEmail(email), 0);
  });

  it('preserves deliveryMode=resend contract when provider succeeds', async () => {
    const email = `${prefix}_200_resend@example.com`;
    const originalFetch = globalThis.fetch;
    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ id: 'email_123' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })) as typeof fetch;

    try {
      const res = await postSendCode(email, {
        resendApiKey: 're_test_dummy_key_123456',
      });
      assert.equal(res.status, 200);
      const body = (await res.json()) as {
        ok: boolean;
        expiresInSeconds: number;
        deliveryMode: string;
      };
      assert.equal(body.ok, true);
      assert.equal(body.expiresInSeconds, 600);
      assert.equal(body.deliveryMode, 'resend');
      assert.equal(await countOtpsForEmail(email), 1);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});
