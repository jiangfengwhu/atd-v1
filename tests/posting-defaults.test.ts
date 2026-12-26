import assert from 'node:assert/strict';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import type { D1Database } from '@cloudflare/workers-types';
import { Hono } from 'hono';
import { getPlatformProxy } from 'wrangler';
import { USER_SESSION_COOKIE } from '../src/lib/cookies';
import { sha256Hex } from '../src/lib/crypto';
import { authRoutes } from '../src/routes/auth';
import { userRoutes } from '../src/routes/users';
import type { AppEnv } from '../src/types';

const app = new Hono<AppEnv>();
app.route('/api/auth', authRoutes);
app.route('/api/users', userRoutes);

describe('User default posting policies API & D1 migration 0102', () => {
  let proxy: Awaited<ReturnType<typeof getPlatformProxy<{ DB: D1Database }>>>;
  let db: D1Database;
  const runId = `postdef_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const userId = `${runId}_user`;
  const sessionId = `${runId}_sess`;
  const sessionToken = `${runId}_tok`;
  const cookieHeader = `${USER_SESSION_COOKIE}=${sessionToken}`;

  before(async () => {
    proxy = await getPlatformProxy<{ DB: D1Database }>({
      configPath: path.resolve(process.cwd(), 'wrangler.toml'),
    });
    db = proxy.env.DB;

    const nowIso = new Date().toISOString();
    const expiresIso = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
    const tokenHash = await sha256Hex(sessionToken);

    await db
      .prepare(
        `INSERT INTO users (id, email, nickname, nickname_lower, avatar_seed, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        userId,
        `${userId}@example.com`,
        `User_${runId}`,
        `user_${runId}`.toLowerCase(),
        userId,
        nowIso,
        nowIso,
      )
      .run();

    await db
      .prepare(
        `INSERT INTO sessions (id, user_id, token_hash, created_at, last_active_at, expires_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
      )
      .bind(sessionId, userId, tokenHash, nowIso, nowIso, expiresIso)
      .run();
  });

  after(async () => {
    try {
      if (db) {
        await db
          .prepare('DELETE FROM sessions WHERE user_id = ?')
          .bind(userId)
          .run();
        await db.prepare('DELETE FROM users WHERE id = ?').bind(userId).run();
      }
    } finally {
      await proxy?.dispose();
    }
  });

  it('applies safe schema defaults and exposes them in GET /api/auth/me', async () => {
    const row = await db
      .prepare(
        `SELECT default_post_visibility, default_reply_policy, default_quote_policy, default_sensitive_media
         FROM users WHERE id = ?`,
      )
      .bind(userId)
      .first<{
        default_post_visibility: string;
        default_reply_policy: string;
        default_quote_policy: string;
        default_sensitive_media: number;
      }>();

    assert.equal(row?.default_post_visibility, 'public');
    assert.equal(row?.default_reply_policy, 'everyone');
    assert.equal(row?.default_quote_policy, 'everyone');
    assert.equal(row?.default_sensitive_media, 0);

    const meRes = await app.fetch(
      new Request('http://localhost/api/auth/me', {
        headers: { Cookie: cookieHeader },
      }),
      { DB: db },
    );
    assert.equal(meRes.status, 200);
    const meJson = (await meRes.json()) as {
      authenticated: boolean;
      user: {
        defaultPostVisibility: string;
        defaultReplyPolicy: string;
        defaultQuotePolicy: string;
        defaultSensitiveMedia: boolean;
      };
    };
    assert.equal(meJson.authenticated, true);
    assert.equal(meJson.user.defaultPostVisibility, 'public');
    assert.equal(meJson.user.defaultReplyPolicy, 'everyone');
    assert.equal(meJson.user.defaultQuotePolicy, 'everyone');
    assert.equal(meJson.user.defaultSensitiveMedia, false);
  });

  it('rejects unauthenticated requests with 401', async () => {
    const res = await app.fetch(
      new Request('http://localhost/api/users/me/posting-defaults', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ defaultPostVisibility: 'followers' }),
      }),
      { DB: db },
    );
    assert.equal(res.status, 401);
  });

  it('rejects empty or invalid payloads with 400', async () => {
    const invalidPayloads: unknown[] = [
      {},
      [],
      { defaultPostVisibility: 'friends' },
      { defaultReplyPolicy: 'friends' },
      { defaultQuotePolicy: 'everyone_else' },
      { defaultSensitiveMedia: 'true' },
      { defaultSensitiveMedia: 1 },
    ];

    for (const payload of invalidPayloads) {
      const res = await app.fetch(
        new Request('http://localhost/api/users/me/posting-defaults', {
          method: 'PUT',
          headers: {
            Cookie: cookieHeader,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(payload),
        }),
        { DB: db },
      );
      assert.equal(
        res.status,
        400,
        `expected 400 for payload ${JSON.stringify(payload)}`,
      );
    }
  });

  it('supports partial updates and persists across /api/auth/me', async () => {
    const firstRes = await app.fetch(
      new Request('http://localhost/api/users/me/posting-defaults', {
        method: 'PUT',
        headers: {
          Cookie: cookieHeader,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          defaultPostVisibility: 'followers',
          defaultSensitiveMedia: true,
        }),
      }),
      { DB: db },
    );
    assert.equal(firstRes.status, 200);
    assert.deepEqual(await firstRes.json(), {
      ok: true,
      defaultPostVisibility: 'followers',
      defaultReplyPolicy: 'everyone',
      defaultQuotePolicy: 'everyone',
      defaultSensitiveMedia: true,
    });

    const secondRes = await app.fetch(
      new Request('http://localhost/api/users/me/posting-defaults', {
        method: 'PUT',
        headers: {
          Cookie: cookieHeader,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          defaultReplyPolicy: 'following',
          defaultQuotePolicy: 'nobody',
        }),
      }),
      { DB: db },
    );
    assert.equal(secondRes.status, 200);
    assert.deepEqual(await secondRes.json(), {
      ok: true,
      defaultPostVisibility: 'followers',
      defaultReplyPolicy: 'following',
      defaultQuotePolicy: 'nobody',
      defaultSensitiveMedia: true,
    });

    const meRes = await app.fetch(
      new Request('http://localhost/api/auth/me', {
        headers: { Cookie: cookieHeader },
      }),
      { DB: db },
    );
    assert.equal(meRes.status, 200);
    const meJson = (await meRes.json()) as {
      authenticated: boolean;
      user: {
        defaultPostVisibility: string;
        defaultReplyPolicy: string;
        defaultQuotePolicy: string;
        defaultSensitiveMedia: boolean;
      };
    };
    assert.equal(meJson.user.defaultPostVisibility, 'followers');
    assert.equal(meJson.user.defaultReplyPolicy, 'following');
    assert.equal(meJson.user.defaultQuotePolicy, 'nobody');
    assert.equal(meJson.user.defaultSensitiveMedia, true);
  });
});
