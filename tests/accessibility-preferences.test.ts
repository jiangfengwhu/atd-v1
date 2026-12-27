import assert from 'node:assert/strict';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import type { D1Database } from '@cloudflare/workers-types';
import { Hono } from 'hono';
import { getPlatformProxy } from 'wrangler';
import { USER_SESSION_COOKIE } from '../src/lib/cookies';
import { sha256Hex } from '../src/lib/crypto';
import { authRoutes } from '../src/routes/auth';
import { uploadRoutes } from '../src/routes/uploads';
import { userRoutes } from '../src/routes/users';
import type {
  AppEnv,
  ContrastModePreference,
  FontFamilyPreference,
  FontScalePreference,
  ReduceMotionPreference,
} from '../src/types';

const app = new Hono<AppEnv>();
app.route('/api/auth', authRoutes);
app.route('/api/users', userRoutes);
app.route('/api/uploads', uploadRoutes);

describe('Accessibility preferences API (PUT /api/users/me/accessibility, GET /api/auth/me, HEAD /api/uploads/:id)', () => {
  let proxy: Awaited<ReturnType<typeof getPlatformProxy<{ DB: D1Database }>>>;
  let db: D1Database;
  const runId = `a11y_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

  const userAId = `${runId}_user_a`;
  const userBId = `${runId}_user_b`;
  const tokenA = `${runId}_token_a`;
  const tokenB = `${runId}_token_b`;
  const gifAssetId = `${runId}_gif_asset`;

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

    // Minimal 1x1 GIF89a bytes
    const tinyGif = new Uint8Array([
      0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 0x01, 0x00, 0x01, 0x00, 0x80, 0x00,
      0x00, 0xff, 0xff, 0xff, 0x00, 0x00, 0x00, 0x2c, 0x00, 0x00, 0x00, 0x00,
      0x01, 0x00, 0x01, 0x00, 0x00, 0x02, 0x02, 0x44, 0x01, 0x00, 0x3b,
    ]);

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
      db
        .prepare(
          `INSERT INTO media_assets (id, uploader_id, filename, mime_type, size_bytes, data, created_at)
           VALUES (?, ?, 'sample.gif', 'image/gif', ?, ?, ?)`,
        )
        .bind(gifAssetId, userAId, tinyGif.byteLength, tinyGif, now),
    ]);
  });

  after(async () => {
    try {
      await db.batch([
        db.prepare('DELETE FROM media_assets WHERE id = ?').bind(gifAssetId),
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

  it('validates requireAltText, autoplayGifs, reduceMotion, fontScale, fontFamily, and contrastMode payloads', async () => {
    for (const payload of [
      {},
      { requireAltText: 'true' },
      { requireAltText: 1 },
      { requireAltText: null },
      { autoplayGifs: 'false' },
      { autoplayGifs: 0 },
      { autoplayGifs: null },
      { reduceMotion: 'always' },
      { reduceMotion: true },
      { reduceMotion: '' },
      { reduceMotion: null },
      { fontScale: 'xxl' },
      { fontScale: 125 },
      { fontScale: '' },
      { fontScale: null },
      { fontFamily: 'serif' },
      { fontFamily: true },
      { fontFamily: null },
      { contrastMode: 'ultra' },
      { contrastMode: false },
      { contrastMode: null },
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
      assert.equal(
        res.status,
        400,
        `Expected 400 for payload: ${JSON.stringify(payload)}`,
      );
      const errBody = (await res.json()) as { error?: string };
      assert.ok(
        typeof errBody.error === 'string' && errBody.error.length > 0,
        `Expected Chinese error message for payload: ${JSON.stringify(payload)}`,
      );
    }
  });

  it('defaults new columns properly, supports partial & full updates, reflects in GET /api/auth/me, and isolates per user', async () => {
    // 1. Verify defaults for user A
    const meInitialA = await app.request(
      'http://localhost/api/auth/me',
      { headers: { Cookie: cookieA } },
      { DB: db },
    );
    assert.equal(meInitialA.status, 200);
    const initialBodyA = (await meInitialA.json()) as {
      authenticated: boolean;
      user: {
        requireAltText: boolean;
        autoplayGifs: boolean;
        reduceMotion: ReduceMotionPreference;
        fontScale: FontScalePreference;
        fontFamily: FontFamilyPreference;
        contrastMode: ContrastModePreference;
      };
    };
    assert.equal(initialBodyA.authenticated, true);
    assert.equal(initialBodyA.user.requireAltText, false);
    assert.equal(initialBodyA.user.autoplayGifs, true);
    assert.equal(initialBodyA.user.reduceMotion, 'system');
    assert.equal(initialBodyA.user.fontScale, 'md');
    assert.equal(initialBodyA.user.fontFamily, 'default');
    assert.equal(initialBodyA.user.contrastMode, 'system');

    // 2. Backwards-compatible call sending only requireAltText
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
    assert.deepEqual(await enableRes.json(), {
      ok: true,
      requireAltText: true,
      autoplayGifs: true,
      reduceMotion: 'system',
      fontScale: 'md',
      fontFamily: 'default',
      contrastMode: 'system',
    });

    // 3. Partial update for autoplayGifs only (preserves requireAltText=true)
    const disableGifRes = await app.request(
      'http://localhost/api/users/me/accessibility',
      {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Cookie: cookieA,
        },
        body: JSON.stringify({ autoplayGifs: false }),
      },
      { DB: db },
    );
    assert.equal(disableGifRes.status, 200);
    assert.deepEqual(await disableGifRes.json(), {
      ok: true,
      requireAltText: true,
      autoplayGifs: false,
      reduceMotion: 'system',
      fontScale: 'md',
      fontFamily: 'default',
      contrastMode: 'system',
    });

    // 4. Partial update for reduceMotion only (preserves requireAltText=true & autoplayGifs=false)
    const reduceOnRes = await app.request(
      'http://localhost/api/users/me/accessibility',
      {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Cookie: cookieA,
        },
        body: JSON.stringify({ reduceMotion: 'on' }),
      },
      { DB: db },
    );
    assert.equal(reduceOnRes.status, 200);
    assert.deepEqual(await reduceOnRes.json(), {
      ok: true,
      requireAltText: true,
      autoplayGifs: false,
      reduceMotion: 'on',
      fontScale: 'md',
      fontFamily: 'default',
      contrastMode: 'system',
    });

    // 4b. Partial updates for fontScale, fontFamily, and contrastMode
    const fontScaleRes = await app.request(
      'http://localhost/api/users/me/accessibility',
      {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Cookie: cookieA,
        },
        body: JSON.stringify({ fontScale: 'xl' }),
      },
      { DB: db },
    );
    assert.equal(fontScaleRes.status, 200);
    assert.deepEqual(await fontScaleRes.json(), {
      ok: true,
      requireAltText: true,
      autoplayGifs: false,
      reduceMotion: 'on',
      fontScale: 'xl',
      fontFamily: 'default',
      contrastMode: 'system',
    });

    const readingComboRes = await app.request(
      'http://localhost/api/users/me/accessibility',
      {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Cookie: cookieA,
        },
        body: JSON.stringify({ fontFamily: 'system', contrastMode: 'high' }),
      },
      { DB: db },
    );
    assert.equal(readingComboRes.status, 200);
    assert.deepEqual(await readingComboRes.json(), {
      ok: true,
      requireAltText: true,
      autoplayGifs: false,
      reduceMotion: 'on',
      fontScale: 'xl',
      fontFamily: 'system',
      contrastMode: 'high',
    });

    // Verify D1 columns updated
    const dbRowA = await db
      .prepare(
        'SELECT require_alt_text, autoplay_gifs, reduce_motion, font_scale, font_family, contrast_mode FROM users WHERE id = ?',
      )
      .bind(userAId)
      .first<{
        require_alt_text: number;
        autoplay_gifs: number;
        reduce_motion: string;
        font_scale: string;
        font_family: string;
        contrast_mode: string;
      }>();
    assert.equal(dbRowA?.require_alt_text, 1);
    assert.equal(dbRowA?.autoplay_gifs, 0);
    assert.equal(dbRowA?.reduce_motion, 'on');
    assert.equal(dbRowA?.font_scale, 'xl');
    assert.equal(dbRowA?.font_family, 'system');
    assert.equal(dbRowA?.contrast_mode, 'high');

    // Verify GET /api/auth/me reflects all six preferences for user A
    const meAfterUpdateA = await app.request(
      'http://localhost/api/auth/me',
      { headers: { Cookie: cookieA } },
      { DB: db },
    );
    assert.equal(meAfterUpdateA.status, 200);
    const afterUpdateBodyA = (await meAfterUpdateA.json()) as {
      user: {
        requireAltText: boolean;
        autoplayGifs: boolean;
        reduceMotion: ReduceMotionPreference;
        fontScale: FontScalePreference;
        fontFamily: FontFamilyPreference;
        contrastMode: ContrastModePreference;
      };
    };
    assert.equal(afterUpdateBodyA.user.requireAltText, true);
    assert.equal(afterUpdateBodyA.user.autoplayGifs, false);
    assert.equal(afterUpdateBodyA.user.reduceMotion, 'on');
    assert.equal(afterUpdateBodyA.user.fontScale, 'xl');
    assert.equal(afterUpdateBodyA.user.fontFamily, 'system');
    assert.equal(afterUpdateBodyA.user.contrastMode, 'high');

    // Verify user B remains isolated with defaults
    const meUserB = await app.request(
      'http://localhost/api/auth/me',
      { headers: { Cookie: cookieB } },
      { DB: db },
    );
    assert.equal(meUserB.status, 200);
    const bodyB = (await meUserB.json()) as {
      user: {
        requireAltText: boolean;
        autoplayGifs: boolean;
        reduceMotion: ReduceMotionPreference;
        fontScale: FontScalePreference;
        fontFamily: FontFamilyPreference;
        contrastMode: ContrastModePreference;
      };
    };
    assert.equal(bodyB.user.requireAltText, false);
    assert.equal(bodyB.user.autoplayGifs, true);
    assert.equal(bodyB.user.reduceMotion, 'system');
    assert.equal(bodyB.user.fontScale, 'md');
    assert.equal(bodyB.user.fontFamily, 'default');
    assert.equal(bodyB.user.contrastMode, 'system');

    // 5. Multi-field update back to off / false / true / lg / default / normal
    const multiUpdateRes = await app.request(
      'http://localhost/api/users/me/accessibility',
      {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Cookie: cookieA,
        },
        body: JSON.stringify({
          requireAltText: false,
          autoplayGifs: true,
          reduceMotion: 'off',
          fontScale: 'lg',
          fontFamily: 'default',
          contrastMode: 'normal',
        }),
      },
      { DB: db },
    );
    assert.equal(multiUpdateRes.status, 200);
    assert.deepEqual(await multiUpdateRes.json(), {
      ok: true,
      requireAltText: false,
      autoplayGifs: true,
      reduceMotion: 'off',
      fontScale: 'lg',
      fontFamily: 'default',
      contrastMode: 'normal',
    });
  });

  it('supports lightweight HEAD /api/uploads/:id returning accurate Content-Type', async () => {
    const headRes = await app.request(
      `http://localhost/api/uploads/${gifAssetId}`,
      { method: 'HEAD' },
      { DB: db },
    );
    assert.equal(headRes.status, 200);
    assert.equal(headRes.headers.get('content-type'), 'image/gif');
    assert.equal(headRes.headers.get('content-length'), '35');
    assert.equal(await headRes.text(), '');

    const missingHeadRes = await app.request(
      `http://localhost/api/uploads/${runId}_missing`,
      { method: 'HEAD' },
      { DB: db },
    );
    assert.equal(missingHeadRes.status, 404);
  });
});
