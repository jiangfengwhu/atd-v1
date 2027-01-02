import assert from 'node:assert/strict';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import type {
  D1Database,
  D1PreparedStatement,
  D1Result,
} from '@cloudflare/workers-types';
import { Hono } from 'hono';
import { getPlatformProxy } from 'wrangler';
import { ensureAdminConfig } from '../src/lib/admin-config';
import {
  ADMIN_SESSION_COOKIE,
  USER_SESSION_COOKIE,
  USER_SESSION_VAULT_COOKIE,
} from '../src/lib/cookies';
import { hashPasswordPBKDF2, sha256Hex } from '../src/lib/crypto';
import { invalidatePublicApiCache } from '../src/lib/public-api-cache';
import { adminRoutes } from '../src/routes/admin';
import { announcementRoutes } from '../src/routes/announcements';
import type { AppEnv } from '../src/types';

const app = new Hono<AppEnv>();
app.route('/api/admin', adminRoutes);
app.route('/api/announcements', announcementRoutes);

describe('Site announcements admin CRUD, scheduling window, and server-side dismissals', () => {
  let disposeProxy: () => Promise<void>;
  let db: D1Database;
  let originalPasswordHash = '';
  let originalIsDefaultPassword = 1;
  let hadOriginalAdminConfig = false;

  const prefix = `ann_${Date.now()}`;
  const adminToken = `${prefix}_admin_token`;
  const userAId = `${prefix}_user_a`;
  const userBId = `${prefix}_user_b`;
  const userAToken = `${prefix}_user_a_token`;
  const userBToken = `${prefix}_user_b_token`;
  const createdAnnouncementIds: string[] = [];

  async function requestApi(
    pathname: string,
    options?: {
      method?: string;
      body?: unknown;
      adminAuth?: boolean;
      userToken?: string | null;
      vaultToken?: string | null;
      customDb?: D1Database;
    },
  ) {
    const headers = new Headers();
    const cookies: string[] = [];
    if (options?.adminAuth) {
      cookies.push(`${ADMIN_SESSION_COOKIE}=${adminToken}`);
    }
    if (options?.userToken) {
      cookies.push(`${USER_SESSION_COOKIE}=${options.userToken}`);
    }
    if (options?.vaultToken) {
      cookies.push(`${USER_SESSION_VAULT_COOKIE}=${options.vaultToken}`);
    }
    if (cookies.length > 0) {
      headers.set('Cookie', cookies.join('; '));
    }
    if (options?.body !== undefined) {
      headers.set('Content-Type', 'application/json');
    }
    const req = new Request(`http://127.0.0.1${pathname}`, {
      method: options?.method ?? 'GET',
      headers,
      ...(options?.body !== undefined
        ? { body: JSON.stringify(options.body) }
        : {}),
    });
    return app.fetch(req, {
      DB: options?.customDb ?? db,
    } as AppEnv['Bindings']);
  }

  function createInstrumentedDb(rawDb: D1Database, sqls: string[]): D1Database {
    function wrapStatement(
      stmt: D1PreparedStatement,
      sql: string,
    ): D1PreparedStatement {
      return new Proxy(stmt, {
        get(target, prop, receiver) {
          if (prop === 'bind') {
            return (...values: unknown[]) =>
              wrapStatement(target.bind(...values), sql);
          }
          if (
            prop === 'first' ||
            prop === 'all' ||
            prop === 'run' ||
            prop === 'raw'
          ) {
            return async (...args: unknown[]) => {
              sqls.push(sql);
              return (target[prop] as (...a: unknown[]) => unknown)(...args);
            };
          }
          if (prop === '__rawStmt') return target;
          if (prop === '__sql') return sql;
          const val = Reflect.get(target, prop, receiver);
          return typeof val === 'function' ? val.bind(target) : val;
        },
      });
    }

    return new Proxy(rawDb, {
      get(target, prop, receiver) {
        if (prop === 'prepare') {
          return (query: string) => wrapStatement(target.prepare(query), query);
        }
        if (prop === 'batch') {
          return async <T = unknown>(
            statements: D1PreparedStatement[],
          ): Promise<D1Result<T>[]> => {
            for (const stmt of statements) {
              sqls.push(
                String((stmt as unknown as { __sql?: string }).__sql ?? ''),
              );
            }
            const rawStatements = statements.map((stmt) => {
              const wrapped = stmt as unknown as {
                __rawStmt?: D1PreparedStatement;
              };
              return wrapped.__rawStmt ?? stmt;
            });
            return target.batch<T>(rawStatements);
          };
        }
        const val = Reflect.get(target, prop, receiver);
        return typeof val === 'function' ? val.bind(target) : val;
      },
    });
  }

  before(async () => {
    const proxy = await getPlatformProxy<{ DB: D1Database }>({
      configPath: path.resolve(process.cwd(), 'wrangler.toml'),
      persist: { path: path.resolve(process.cwd(), '.wrangler/state/v3') },
    });
    disposeProxy = proxy.dispose;
    db = proxy.env.DB;

    const existingCfg = await db
      .prepare(
        'SELECT password_hash, is_default_password FROM admin_config WHERE id = 1',
      )
      .first<{ password_hash: string; is_default_password: number }>();
    if (existingCfg) {
      hadOriginalAdminConfig = true;
      originalPasswordHash = existingCfg.password_hash;
      originalIsDefaultPassword = existingCfg.is_default_password;
    }

    const now = new Date().toISOString();
    const expiresAt = new Date(Date.now() + 3600_000).toISOString();
    const initialHash = await hashPasswordPBKDF2('StrongAdminPass123!');
    await ensureAdminConfig(db, 'StrongAdminPass123!');
    await db
      .prepare(
        'UPDATE admin_config SET password_hash = ?, is_default_password = 0, failed_attempts = 0, locked_until = NULL, updated_at = ? WHERE id = 1',
      )
      .bind(initialHash, now)
      .run();

    const [adminHash, userAHash, userBHash] = await Promise.all([
      sha256Hex(adminToken),
      sha256Hex(userAToken),
      sha256Hex(userBToken),
    ]);

    await db.batch([
      db
        .prepare(
          'INSERT INTO admin_sessions (id, token_hash, expires_at, created_at) VALUES (?, ?, ?, ?)',
        )
        .bind(`${prefix}_admin_sess`, adminHash, expiresAt, now),
      db
        .prepare(
          `INSERT INTO users (id, email, nickname, avatar_seed, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?), (?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          userAId,
          `${prefix}_a@example.com`,
          `AnnUserA_${prefix}`,
          'seed-a',
          now,
          now,
          userBId,
          `${prefix}_b@example.com`,
          `AnnUserB_${prefix}`,
          'seed-b',
          now,
          now,
        ),
      db
        .prepare(
          'INSERT INTO sessions (id, user_id, token_hash, expires_at, created_at) VALUES (?, ?, ?, ?, ?), (?, ?, ?, ?, ?)',
        )
        .bind(
          `${prefix}_sess_a`,
          userAId,
          userAHash,
          expiresAt,
          now,
          `${prefix}_sess_b`,
          userBId,
          userBHash,
          expiresAt,
          now,
        ),
    ]);
    invalidatePublicApiCache('announcements:');
  });

  after(async () => {
    invalidatePublicApiCache('announcements:');
    try {
      for (const id of createdAnnouncementIds) {
        await db.batch([
          db
            .prepare(
              'DELETE FROM user_announcement_dismissals WHERE announcement_id = ?',
            )
            .bind(id),
          db.prepare('DELETE FROM site_announcements WHERE id = ?').bind(id),
        ]);
      }
      await db.batch([
        db
          .prepare('DELETE FROM admin_sessions WHERE id = ?')
          .bind(`${prefix}_admin_sess`),
        db
          .prepare('DELETE FROM sessions WHERE id IN (?, ?)')
          .bind(`${prefix}_sess_a`, `${prefix}_sess_b`),
        db
          .prepare('DELETE FROM users WHERE id IN (?, ?)')
          .bind(userAId, userBId),
      ]);
      if (hadOriginalAdminConfig) {
        await db
          .prepare(
            'UPDATE admin_config SET password_hash = ?, is_default_password = ? WHERE id = 1',
          )
          .bind(originalPasswordHash, originalIsDefaultPassword)
          .run();
      }
    } finally {
      await disposeProxy();
    }
  });

  it('rejects unauthenticated admin announcement requests', async () => {
    const res = await requestApi('/api/admin/announcements');
    assert.equal(res.status, 401);
  });

  it('validates content and time window (endsAt <= startsAt) with HTTP 400 Chinese errors', async () => {
    const emptyContentRes = await requestApi('/api/admin/announcements', {
      method: 'POST',
      adminAuth: true,
      body: { title: '维护通知', content: '   ', tone: 'warning' },
    });
    assert.equal(emptyContentRes.status, 400);
    const emptyData = (await emptyContentRes.json()) as { error: string };
    assert.match(emptyData.error, /正文不能为空/);

    const invalidWindowRes = await requestApi('/api/admin/announcements', {
      method: 'POST',
      adminAuth: true,
      body: {
        title: '排期错误',
        content: '测试时间窗口校验',
        startsAt: '2027-01-02T10:00:00.000Z',
        endsAt: '2027-01-02T10:00:00.000Z',
      },
    });
    assert.equal(invalidWindowRes.status, 400);
    const windowData = (await invalidWindowRes.json()) as { error: string };
    assert.match(windowData.error, /结束时间必须晚于开始时间/);

    const invalidToneRes = await requestApi('/api/admin/announcements', {
      method: 'POST',
      adminAuth: true,
      body: {
        title: '级别错误',
        content: '测试提醒级别校验',
        tone: 'critical',
      },
    });
    assert.equal(invalidToneRes.status, 400);
  });

  it('filters active announcements by time window and publish state, and supports idempotent per-user dismissals', async () => {
    const nowMs = Date.now();
    const pastIso = new Date(nowMs - 3600_000).toISOString();
    const pastEndIso = new Date(nowMs - 600_000).toISOString();
    const futureStartIso = new Date(nowMs + 3600_000).toISOString();
    const futureEndIso = new Date(nowMs + 7200_000).toISOString();

    // 1. Active published announcement
    const activeRes = await requestApi('/api/admin/announcements', {
      method: 'POST',
      adminAuth: true,
      body: {
        title: `${prefix} 生效中维护公告`,
        content: '系统将于今晚 02:00 进行例行维护。',
        tone: 'warning',
        startsAt: pastIso,
        endsAt: futureEndIso,
        isPublished: true,
      },
    });
    assert.equal(activeRes.status, 201);
    const activeBody = (await activeRes.json()) as {
      ok: true;
      announcement: { id: string; status: string };
    };
    const activeId = activeBody.announcement.id;
    createdAnnouncementIds.push(activeId);
    assert.equal(activeBody.announcement.status, 'active');

    // 2. Scheduled future announcement
    const scheduledRes = await requestApi('/api/admin/announcements', {
      method: 'POST',
      adminAuth: true,
      body: {
        title: `${prefix} 待生效公告`,
        content: '未来才生效的通知',
        tone: 'info',
        startsAt: futureStartIso,
        endsAt: futureEndIso,
        isPublished: true,
      },
    });
    assert.equal(scheduledRes.status, 201);
    const scheduledId = (
      (await scheduledRes.json()) as { announcement: { id: string } }
    ).announcement.id;
    createdAnnouncementIds.push(scheduledId);

    // 3. Expired announcement
    const expiredRes = await requestApi('/api/admin/announcements', {
      method: 'POST',
      adminAuth: true,
      body: {
        title: `${prefix} 已过期公告`,
        content: '已经过期的旧通知',
        tone: 'info',
        startsAt: pastIso,
        endsAt: pastEndIso,
        isPublished: true,
      },
    });
    assert.equal(expiredRes.status, 201);
    const expiredId = (
      (await expiredRes.json()) as { announcement: { id: string } }
    ).announcement.id;
    createdAnnouncementIds.push(expiredId);

    // 4. Draft announcement
    const draftRes = await requestApi('/api/admin/announcements', {
      method: 'POST',
      adminAuth: true,
      body: {
        title: `${prefix} 草稿公告`,
        content: '尚未发布的草稿',
        tone: 'success',
        isPublished: false,
      },
    });
    assert.equal(draftRes.status, 201);
    const draftId = (
      (await draftRes.json()) as { announcement: { id: string } }
    ).announcement.id;
    createdAnnouncementIds.push(draftId);

    // Admin list with status filter
    const adminScheduledRes = await requestApi(
      '/api/admin/announcements?status=scheduled',
      { adminAuth: true },
    );
    assert.equal(adminScheduledRes.status, 200);
    const adminScheduledBody = (await adminScheduledRes.json()) as {
      announcements: Array<{ id: string; status: string }>;
      counts: {
        all: number;
        active: number;
        scheduled: number;
        expired: number;
        draft: number;
      };
    };
    assert.ok(
      adminScheduledBody.announcements.some((a) => a.id === scheduledId),
    );
    assert.ok(
      adminScheduledBody.announcements.every((a) => a.status === 'scheduled'),
    );
    assert.ok(adminScheduledBody.counts.active >= 1);
    assert.ok(adminScheduledBody.counts.scheduled >= 1);
    assert.ok(adminScheduledBody.counts.expired >= 1);
    assert.ok(adminScheduledBody.counts.draft >= 1);

    // Public GET /api/announcements returns ONLY active published announcements
    const guestRes = await requestApi('/api/announcements');
    assert.equal(guestRes.status, 200);
    const guestBody = (await guestRes.json()) as {
      announcements: Array<{ id: string; dismissed: boolean }>;
    };
    const guestIds = new Set(guestBody.announcements.map((a) => a.id));
    assert.equal(guestIds.has(activeId), true);
    assert.equal(guestIds.has(scheduledId), false);
    assert.equal(guestIds.has(expiredId), false);
    assert.equal(guestIds.has(draftId), false);
    assert.equal(
      guestBody.announcements.find((a) => a.id === activeId)?.dismissed,
      false,
    );

    // Guest dismiss -> 401
    const guestDismissRes = await requestApi(
      `/api/announcements/${activeId}/dismiss`,
      { method: 'POST' },
    );
    assert.equal(guestDismissRes.status, 401);

    // Authenticated user A dismisses active announcement (idempotent)
    const dismiss1 = await requestApi(
      `/api/announcements/${activeId}/dismiss`,
      { method: 'POST', userToken: userAToken },
    );
    assert.equal(dismiss1.status, 200);
    const dismiss2 = await requestApi(
      `/api/announcements/${activeId}/dismiss`,
      { method: 'POST', userToken: userAToken },
    );
    assert.equal(dismiss2.status, 200);

    // User A sees dismissed: true; User B still sees dismissed: false
    const userAGet = await requestApi('/api/announcements', {
      userToken: userAToken,
    });
    const userABody = (await userAGet.json()) as {
      announcements: Array<{ id: string; dismissed: boolean }>;
    };
    assert.equal(
      userABody.announcements.find((a) => a.id === activeId)?.dismissed,
      true,
    );

    const userBGet = await requestApi('/api/announcements', {
      userToken: userBToken,
    });
    const userBBody = (await userBGet.json()) as {
      announcements: Array<{ id: string; dismissed: boolean }>;
    };
    assert.equal(
      userBBody.announcements.find((a) => a.id === activeId)?.dismissed,
      false,
    );

    // Admin updates announcement with resetDismissals: true -> User A sees dismissed: false again
    const updateRes = await requestApi(`/api/admin/announcements/${activeId}`, {
      method: 'PUT',
      adminAuth: true,
      body: {
        title: `${prefix} 维护时间更新`,
        content: '系统维护推迟至明晚 03:00。',
        tone: 'danger',
        startsAt: pastIso,
        endsAt: futureEndIso,
        isPublished: true,
        resetDismissals: true,
      },
    });
    assert.equal(updateRes.status, 200);
    const updatedBody = (await updateRes.json()) as {
      ok: true;
      announcement: { dismissalsCount: number; tone: string };
    };
    assert.equal(updatedBody.announcement.dismissalsCount, 0);
    assert.equal(updatedBody.announcement.tone, 'danger');

    const userAAfterReset = await requestApi('/api/announcements', {
      userToken: userAToken,
    });
    const userAAfterResetBody = (await userAAfterReset.json()) as {
      announcements: Array<{ id: string; dismissed: boolean }>;
    };
    assert.equal(
      userAAfterResetBody.announcements.find((a) => a.id === activeId)
        ?.dismissed,
      false,
    );

    // Admin deletes announcement -> 404 on subsequent dismiss
    const deleteRes = await requestApi(`/api/admin/announcements/${activeId}`, {
      method: 'DELETE',
      adminAuth: true,
    });
    assert.equal(deleteRes.status, 200);

    const dismissDeletedRes = await requestApi(
      `/api/announcements/${activeId}/dismiss`,
      { method: 'POST', userToken: userAToken },
    );
    assert.equal(dismissDeletedRes.status, 404);
  });

  it('caches guest GET /api/announcements with Vary: Cookie, skips session lookup, isolates authenticated requests, and invalidates on admin mutations', async () => {
    invalidatePublicApiCache('announcements:');

    const nowMs = Date.now();
    const pastIso = new Date(nowMs - 3600_000).toISOString();
    const futureEndIso = new Date(nowMs + 7200_000).toISOString();

    // Warm empty/baseline guest cache first, then verify admin POST invalidates it
    const warmupSqls: string[] = [];
    const warmupRes = await requestApi('/api/announcements', {
      customDb: createInstrumentedDb(db, warmupSqls),
    });
    assert.equal(warmupRes.status, 200);
    assert.equal(warmupRes.headers.get('X-Cache-Status'), 'MISS');
    assert.equal(
      warmupRes.headers.get('Cache-Control'),
      'public, s-maxage=30, stale-while-revalidate=60',
    );
    assert.equal(warmupRes.headers.get('Vary'), 'Cookie');
    assert.equal(warmupSqls.length, 1);
    assert.match(warmupSqls[0], /FROM site_announcements/i);
    assert.equal(
      warmupSqls.some((sql) => /FROM sessions/i.test(sql)),
      false,
    );

    // Second guest request hits in-memory public cache with 0 D1 queries
    const hitSqls: string[] = [];
    const hitRes = await requestApi('/api/announcements', {
      customDb: createInstrumentedDb(db, hitSqls),
    });
    assert.equal(hitRes.status, 200);
    assert.equal(hitRes.headers.get('X-Cache-Status'), 'HIT-MEM');
    assert.equal(
      hitRes.headers.get('Cache-Control'),
      'public, s-maxage=30, stale-while-revalidate=60',
    );
    assert.equal(hitRes.headers.get('Vary'), 'Cookie');
    assert.equal(hitSqls.length, 0);

    // Admin POST creates an active announcement -> invalidates 'announcements:' cache
    const createRes = await requestApi('/api/admin/announcements', {
      method: 'POST',
      adminAuth: true,
      body: {
        title: `${prefix} 缓存测试公告`,
        content: '初始公告内容',
        tone: 'info',
        startsAt: pastIso,
        endsAt: futureEndIso,
        isPublished: true,
      },
    });
    assert.equal(createRes.status, 201);
    const createdId = (
      (await createRes.json()) as { announcement: { id: string } }
    ).announcement.id;
    createdAnnouncementIds.push(createdId);

    const afterCreateSqls: string[] = [];
    const guestAfterCreate = await requestApi('/api/announcements', {
      customDb: createInstrumentedDb(db, afterCreateSqls),
    });
    assert.equal(guestAfterCreate.status, 200);
    assert.equal(guestAfterCreate.headers.get('X-Cache-Status'), 'MISS');
    assert.equal(afterCreateSqls.length, 1);
    const guestAfterCreateBody = (await guestAfterCreate.json()) as {
      announcements: Array<{ id: string; title: string; dismissed: boolean }>;
    };
    const createdItem = guestAfterCreateBody.announcements.find(
      (a) => a.id === createdId,
    );
    assert.ok(createdItem);
    assert.equal(createdItem.title, `${prefix} 缓存测试公告`);
    assert.equal(createdItem.dismissed, false);

    // Dismiss for user A, then verify authenticated request bypasses public cache and returns private headers + dismissed: true
    const dismissRes = await requestApi(
      `/api/announcements/${createdId}/dismiss`,
      { method: 'POST', userToken: userAToken },
    );
    assert.equal(dismissRes.status, 200);

    const authRes = await requestApi('/api/announcements', {
      userToken: userAToken,
    });
    assert.equal(authRes.status, 200);
    assert.equal(authRes.headers.get('Cache-Control'), 'private, no-store');
    assert.equal(authRes.headers.get('Vary'), 'Cookie');
    assert.equal(authRes.headers.get('X-Cache-Status'), null);
    const authBody = (await authRes.json()) as {
      announcements: Array<{ id: string; dismissed: boolean }>;
    };
    assert.equal(
      authBody.announcements.find((a) => a.id === createdId)?.dismissed,
      true,
    );

    // Invalid session cookie and vault cookie bypass public cache without polluting it
    const invalidCookieRes = await requestApi('/api/announcements', {
      userToken: 'expired-or-invalid-token',
    });
    assert.equal(invalidCookieRes.status, 200);
    assert.equal(
      invalidCookieRes.headers.get('Cache-Control'),
      'private, no-store',
    );
    assert.equal(invalidCookieRes.headers.get('Vary'), 'Cookie');
    assert.equal(invalidCookieRes.headers.get('X-Cache-Status'), null);
    const invalidCookieBody = (await invalidCookieRes.json()) as {
      announcements: Array<{ id: string; dismissed: boolean }>;
    };
    assert.equal(
      invalidCookieBody.announcements.find((a) => a.id === createdId)
        ?.dismissed,
      false,
    );

    const vaultCookieRes = await requestApi('/api/announcements', {
      vaultToken: 'vault-only-cookie',
    });
    assert.equal(vaultCookieRes.status, 200);
    assert.equal(
      vaultCookieRes.headers.get('Cache-Control'),
      'private, no-store',
    );
    assert.equal(vaultCookieRes.headers.get('Vary'), 'Cookie');
    assert.equal(vaultCookieRes.headers.get('X-Cache-Status'), null);

    // Guest cache is still intact and serves dismissed: false from memory
    const guestStillHit = await requestApi('/api/announcements');
    assert.equal(guestStillHit.headers.get('X-Cache-Status'), 'HIT-MEM');
    const guestStillHitBody = (await guestStillHit.json()) as {
      announcements: Array<{ id: string; dismissed: boolean }>;
    };
    assert.equal(
      guestStillHitBody.announcements.find((a) => a.id === createdId)
        ?.dismissed,
      false,
    );

    // Admin PUT invalidates cache -> next guest GET is MISS with updated content
    const updateRes = await requestApi(
      `/api/admin/announcements/${createdId}`,
      {
        method: 'PUT',
        adminAuth: true,
        body: {
          title: `${prefix} 缓存测试公告（已更新）`,
          content: '更新后的公告内容',
          tone: 'warning',
          startsAt: pastIso,
          endsAt: futureEndIso,
          isPublished: true,
        },
      },
    );
    assert.equal(updateRes.status, 200);

    const guestAfterUpdate = await requestApi('/api/announcements');
    assert.equal(guestAfterUpdate.status, 200);
    assert.equal(guestAfterUpdate.headers.get('X-Cache-Status'), 'MISS');
    const guestAfterUpdateBody = (await guestAfterUpdate.json()) as {
      announcements: Array<{ id: string; title: string }>;
    };
    assert.equal(
      guestAfterUpdateBody.announcements.find((a) => a.id === createdId)?.title,
      `${prefix} 缓存测试公告（已更新）`,
    );

    // Re-warm cache then Admin DELETE invalidates it
    const guestRewarmed = await requestApi('/api/announcements');
    assert.equal(guestRewarmed.headers.get('X-Cache-Status'), 'HIT-MEM');

    const deleteRes = await requestApi(
      `/api/admin/announcements/${createdId}`,
      {
        method: 'DELETE',
        adminAuth: true,
      },
    );
    assert.equal(deleteRes.status, 200);

    const guestAfterDelete = await requestApi('/api/announcements');
    assert.equal(guestAfterDelete.status, 200);
    assert.equal(guestAfterDelete.headers.get('X-Cache-Status'), 'MISS');
    const guestAfterDeleteBody = (await guestAfterDelete.json()) as {
      announcements: Array<{ id: string }>;
    };
    assert.equal(
      guestAfterDeleteBody.announcements.some((a) => a.id === createdId),
      false,
    );
  });
});
