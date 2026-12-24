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

describe('Accessibility preferences API (PUT /api/users/me/accessibility & GET /api/auth/me)', () => {
  let proxy: Awaited<ReturnType<typeof getPlatformProxy<{ DB: D1Database }>>>;
  let db: D1Database;
  const runId = `a11y_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

  const userAId = `${runId}_user_a`;
  const userBId = `${runId}_user_b`;
  const tokenA = `${runId}_token_a`;
  const tokenB = `${runId}_token_b`;

  const cookieA = `${USER_SESSION_COOKIE}=${tokenA}`;
  const cookieB = `${USER_SESSION_COOKIE}=${tokenB}`;

  before(async () => {
    proxy = await getPlatformProxy<{ DB: D1Database }>({
      configPath: path.resolve(process.cwd(), 'wrangler.toml'),
      persist: {
        path: path.resolve(process.cwd(), '.wrangler/state/v3'),
      },
    });
    db = proxy.env.DB;

    const now = new Date().toISOString();
    const expiresAt = new Date(Date.now() + 86400_000).toISOString();
    const hashA = await sha256Hex(tokenA);
    const hashB = await sha256Hex(tokenB);

    await db.batch([
      db
        .prepare(
          `INSERT INTO users (id, email, nickname, nickname_lower, avatar_seed, status, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, 'active', ?, ?)`,
        )
        .bind(
          userAId,
          `${userAId}@example.com`,
          'A11yUserA',
          'a11yusera',
          'seed_a',
          now,
          now,
        ),
      db
        .prepare(
          `INSERT INTO users (id, email, nickname, nickname_lower, avatar_seed, status, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, 'active', ?, ?)`,
        )
        .bind(
          userBId,
          `${userBId}@example.com`,
          'A11yUserB',
          'a11yuserb',
          'seed_b',
          now,
          now,
        ),
      db
        .prepare(
          `INSERT INTO sessions (id, user_id, token_hash, device_label, client_type, last_active_at, expires_at, created_at)
           VALUES (?, ?, ?, 'Test Device', 'desktop', ?, ?, ?)`,
        )
        .bind(`${runId}_sess_a`, userAId, hashA, now, expiresAt, now),
      db
        .prepare(
          `INSERT INTO sessions (id, user_id, token_hash, device_label, client_type, last_active_at, expires_at, created_at)
           VALUES (?, ?, ?, 'Test Device', 'desktop', ?, ?, ?)`,
        )
        .bind(`${runId}_sess_b`, userBId, hashB, now, expiresAt, now),
    ]);
  });

  after(async () => {
    try {
      await db.batch([
        db
          .prepare('DELETE FROM sessions WHERE user_id IN (?, ?)')
          .bind(userAId, userBId),
        db
          .prepare('DELETE FROM users WHERE id IN (?, ?)')
          .bind(userAId, userBId),
      ]);
    } finally {
      await proxy.dispose();
    }
  });

  it('rejects unauthenticated requests with 401', async () => {
    const res = await app.request(
      'http://localhost/api/users/me/accessibility',
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ requireAltText: true }),
      },
      { DB: db },
    );
    assert.equal(res.status, 401);
  });

  it('validates requireAltText must be a boolean', async () => {
    for (const payload of [
      {},
      { requireAltText: 'true' },
      { requireAltText: 1 },
      { requireAltText: null },
    ]) {
      const res = await app.request(
        'http://localhost/api/users/me/accessibility',
        {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Cookie: cookieA,
          },
          body: JSON.stringify(payload),
        },
        { DB: db },
      );
      assert.equal(res.status, 400);
    }
  });

  it('defaults to false, persists updates to D1, reflects in GET /api/auth/me, and isolates per user', async () => {
    // 1. Default is false for both users
    const meInitialA = await app.request(
      'http://localhost/api/auth/me',
      { headers: { Cookie: cookieA } },
      { DB: db },
    );
    assert.equal(meInitialA.status, 200);
    const initialBodyA = (await meInitialA.json()) as {
      authenticated: boolean;
      user: { requireAltText: boolean };
    };
    assert.equal(initialBodyA.authenticated, true);
    assert.equal(initialBodyA.user.requireAltText, false);

    // 2. Enable requireAltText for user A
    const enableRes = await app.request(
      'http://localhost/api/users/me/accessibility',
      {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Cookie: cookieA,
        },
        body: JSON.stringify({ requireAltText: true }),
      },
      { DB: db },
    );
    assert.equal(enableRes.status, 200);
    const enableBody = (await enableRes.json()) as {
      ok: boolean;
      requireAltText: boolean;
    };
    assert.deepEqual(enableBody, { ok: true, requireAltText: true });

    // Verify D1 column updated
    const dbRowA = await db
      .prepare('SELECT require_alt_text FROM users WHERE id = ?')
      .bind(userAId)
      .first<{ require_alt_text: number }>();
    assert.equal(dbRowA?.require_alt_text, 1);

    // Verify GET /api/auth/me returns requireAltText: true for user A
    const meAfterEnableA = await app.request(
      'http://localhost/api/auth/me',
      { headers: { Cookie: cookieA } },
      { DB: db },
    );
    assert.equal(meAfterEnableA.status, 200);
    const afterEnableBodyA = (await meAfterEnableA.json()) as {
      user: { requireAltText: boolean };
    };
    assert.equal(afterEnableBodyA.user.requireAltText, true);

    // Verify user B remains isolated (still false)
    const meUserB = await app.request(
      'http://localhost/api/auth/me',
      { headers: { Cookie: cookieB } },
      { DB: db },
    );
    assert.equal(meUserB.status, 200);
    const bodyB = (await meUserB.json()) as {
      user: { requireAltText: boolean };
    };
    assert.equal(bodyB.user.requireAltText, false);

    // 3. Disable requireAltText for user A
    const disableRes = await app.request(
      'http://localhost/api/users/me/accessibility',
      {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Cookie: cookieA,
        },
        body: JSON.stringify({ requireAltText: false }),
      },
      { DB: db },
    );
    assert.equal(disableRes.status, 200);
    assert.deepEqual(await disableRes.json(), {
      ok: true,
      requireAltText: false,
    });

    const meAfterDisableA = await app.request(
      'http://localhost/api/auth/me',
      { headers: { Cookie: cookieA } },
      { DB: db },
    );
    const afterDisableBodyA = (await meAfterDisableA.json()) as {
      user: { requireAltText: boolean };
    };
    assert.equal(afterDisableBodyA.user.requireAltText, false);
  });
});
