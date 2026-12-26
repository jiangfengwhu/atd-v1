import assert from 'node:assert/strict';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import type { D1Database } from '@cloudflare/workers-types';
import { Hono } from 'hono';
import { getPlatformProxy } from 'wrangler';
import type { MediaDisplayMode } from '../shared/display-preferences';
import { USER_SESSION_COOKIE } from '../src/lib/cookies';
import { sha256Hex } from '../src/lib/crypto';
import { authRoutes } from '../src/routes/auth';
import { userRoutes } from '../src/routes/users';
import type { AppEnv } from '../src/types';

const app = new Hono<AppEnv>();
app.route('/api/auth', authRoutes);
app.route('/api/users', userRoutes);

describe('Display preferences API (PUT /api/users/me/display-preferences & GET /api/auth/me)', () => {
  let proxy: Awaited<ReturnType<typeof getPlatformProxy<{ DB: D1Database }>>>;
  let db: D1Database;
  const runId = `disp_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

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
          'DisplayUserA',
          'displayusera',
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
          'DisplayUserB',
          'displayuserb',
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
      'http://localhost/api/users/me/display-preferences',
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ alwaysExpandCw: true }),
      },
      { DB: db },
    );
    assert.equal(res.status, 401);
  });

  it('validates payload format, boolean alwaysExpandCw, and enum mediaDisplayMode with 400', async () => {
    const invalidPayloads: unknown[] = [
      {},
      [],
      { alwaysExpandCw: 'true' },
      { alwaysExpandCw: 1 },
      { alwaysExpandCw: null },
      { mediaDisplayMode: 'invalid_mode' },
      { mediaDisplayMode: '' },
      { mediaDisplayMode: 123 },
      { mediaDisplayMode: null },
      { alwaysExpandCw: true, mediaDisplayMode: 'unknown' },
    ];

    for (const payload of invalidPayloads) {
      const res = await app.request(
        'http://localhost/api/users/me/display-preferences',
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
      assert.equal(
        res.status,
        400,
        `Expected 400 for ${JSON.stringify(payload)}`,
      );
    }
  });

  it('defaults to hide_sensitive & false, supports partial updates, persists in D1, reflects in /api/auth/me, and isolates per user', async () => {
    // 1. Verify defaults in GET /api/auth/me
    const meInitialA = await app.request(
      'http://localhost/api/auth/me',
      { headers: { Cookie: cookieA } },
      { DB: db },
    );
    assert.equal(meInitialA.status, 200);
    const initialBodyA = (await meInitialA.json()) as {
      authenticated: boolean;
      user: { alwaysExpandCw: boolean; mediaDisplayMode: MediaDisplayMode };
    };
    assert.equal(initialBodyA.authenticated, true);
    assert.equal(initialBodyA.user.alwaysExpandCw, false);
    assert.equal(initialBodyA.user.mediaDisplayMode, 'hide_sensitive');

    // 2. Partial update: only alwaysExpandCw
    const res1 = await app.request(
      'http://localhost/api/users/me/display-preferences',
      {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Cookie: cookieA,
        },
        body: JSON.stringify({ alwaysExpandCw: true }),
      },
      { DB: db },
    );
    assert.equal(res1.status, 200);
    assert.deepEqual(await res1.json(), {
      ok: true,
      alwaysExpandCw: true,
      mediaDisplayMode: 'hide_sensitive',
    });

    // 3. Partial update: only mediaDisplayMode -> preserves alwaysExpandCw: true
    const res2 = await app.request(
      'http://localhost/api/users/me/display-preferences',
      {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Cookie: cookieA,
        },
        body: JSON.stringify({ mediaDisplayMode: 'hide_all' }),
      },
      { DB: db },
    );
    assert.equal(res2.status, 200);
    assert.deepEqual(await res2.json(), {
      ok: true,
      alwaysExpandCw: true,
      mediaDisplayMode: 'hide_all',
    });

    // Verify D1 columns directly
    const dbRowA = await db
      .prepare(
        'SELECT always_expand_cw, media_display_mode FROM users WHERE id = ?',
      )
      .bind(userAId)
      .first<{ always_expand_cw: number; media_display_mode: string }>();
    assert.equal(dbRowA?.always_expand_cw, 1);
    assert.equal(dbRowA?.media_display_mode, 'hide_all');

    // Verify GET /api/auth/me reflects persisted values for user A
    const meAfterA = await app.request(
      'http://localhost/api/auth/me',
      { headers: { Cookie: cookieA } },
      { DB: db },
    );
    assert.equal(meAfterA.status, 200);
    const bodyAfterA = (await meAfterA.json()) as {
      user: { alwaysExpandCw: boolean; mediaDisplayMode: MediaDisplayMode };
    };
    assert.equal(bodyAfterA.user.alwaysExpandCw, true);
    assert.equal(bodyAfterA.user.mediaDisplayMode, 'hide_all');

    // Verify user B remains completely isolated
    const meUserB = await app.request(
      'http://localhost/api/auth/me',
      { headers: { Cookie: cookieB } },
      { DB: db },
    );
    assert.equal(meUserB.status, 200);
    const bodyB = (await meUserB.json()) as {
      user: { alwaysExpandCw: boolean; mediaDisplayMode: MediaDisplayMode };
    };
    assert.equal(bodyB.user.alwaysExpandCw, false);
    assert.equal(bodyB.user.mediaDisplayMode, 'hide_sensitive');

    // 4. Update both fields together
    const res3 = await app.request(
      'http://localhost/api/users/me/display-preferences',
      {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Cookie: cookieA,
        },
        body: JSON.stringify({
          alwaysExpandCw: false,
          mediaDisplayMode: 'show_all',
        }),
      },
      { DB: db },
    );
    assert.equal(res3.status, 200);
    assert.deepEqual(await res3.json(), {
      ok: true,
      alwaysExpandCw: false,
      mediaDisplayMode: 'show_all',
    });

    const meFinalA = await app.request(
      'http://localhost/api/auth/me',
      { headers: { Cookie: cookieA } },
      { DB: db },
    );
    const finalBodyA = (await meFinalA.json()) as {
      user: { alwaysExpandCw: boolean; mediaDisplayMode: MediaDisplayMode };
    };
    assert.equal(finalBodyA.user.alwaysExpandCw, false);
    assert.equal(finalBodyA.user.mediaDisplayMode, 'show_all');
  });
});
