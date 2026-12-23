import assert from 'node:assert/strict';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import type { D1Database } from '@cloudflare/workers-types';
import { Hono } from 'hono';
import { getPlatformProxy } from 'wrangler';
import { ADMIN_SESSION_COOKIE, USER_SESSION_COOKIE } from '../src/lib/cookies';
import { sha256Hex } from '../src/lib/crypto';
import { adminRoutes } from '../src/routes/admin';
import { reportRoutes } from '../src/routes/reports';
import type { AppEnv } from '../src/types';

const app = new Hono<AppEnv>();
app.route('/api/admin', adminRoutes);
app.route('/api/reports', reportRoutes);

describe('Admin report workbench & multi-image snapshots', () => {
  let disposeProxy: () => Promise<void>;
  let db: D1Database;

  const prefix = `repwb_${Date.now()}`;
  const adminToken = `${prefix}_admin_token`;
  const reporterToken = `${prefix}_reporter_token`;
  const reporterId = `${prefix}_reporter`;
  const authorId = `${prefix}_author`;
  const multiImagePostId = `${prefix}_post_multi`;
  const legacyImagePostId = `${prefix}_post_legacy`;
  const extraPostIds: string[] = [];

  async function requestApi(
    pathname: string,
    options?: {
      method?: string;
      body?: unknown;
      role?: 'admin' | 'user' | 'none';
    },
  ) {
    const headers = new Headers();
    if (options?.role === 'admin') {
      headers.set('Cookie', `${ADMIN_SESSION_COOKIE}=${adminToken}`);
    } else if (options?.role === 'user') {
      headers.set('Cookie', `${USER_SESSION_COOKIE}=${reporterToken}`);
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
    return app.fetch(req, { DB: db } as AppEnv['Bindings']);
  }

  before(async () => {
    const proxy = await getPlatformProxy<{ DB: D1Database }>({
      configPath: path.resolve(process.cwd(), 'wrangler.toml'),
      persist: { path: path.resolve(process.cwd(), '.wrangler/state/v3') },
    });
    disposeProxy = proxy.dispose;
    db = proxy.env.DB;

    const now = new Date().toISOString();
    const expiresAt = new Date(Date.now() + 3600_000).toISOString();
    const adminHash = await sha256Hex(adminToken);
    const reporterHash = await sha256Hex(reporterToken);

    await db
      .prepare(
        `INSERT INTO users (id, email, nickname, avatar_seed, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?), (?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        reporterId,
        `${prefix}_rep@example.com`,
        `Reporter_${prefix.slice(-4)}`,
        'seed-rep',
        now,
        now,
        authorId,
        `${prefix}_auth@example.com`,
        `Author_${prefix.slice(-4)}`,
        'seed-auth',
        now,
        now,
      )
      .run();

    await db
      .prepare(
        'INSERT INTO admin_sessions (id, token_hash, expires_at, created_at) VALUES (?, ?, ?, ?)',
      )
      .bind(`${prefix}_admin_sess`, adminHash, expiresAt, now)
      .run();

    await db
      .prepare(
        'INSERT INTO sessions (id, user_id, token_hash, expires_at, created_at) VALUES (?, ?, ?, ?, ?)',
      )
      .bind(`${prefix}_user_sess`, reporterId, reporterHash, expiresAt, now)
      .run();

    const multiImagesJson = JSON.stringify([
      { url: 'https://example.com/img-1.png', alt: '图一说明' },
      { url: 'https://example.com/img-2.png', alt: '图二说明' },
      { url: 'https://example.com/img-3.png', alt: '' },
    ]);

    await db
      .prepare(
        `INSERT INTO posts (id, author_id, content, image_url, images_json, tags_json, likes_count, comments_count, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, '[]', 0, 0, ?, ?),
                (?, ?, ?, ?, '', '[]', 0, 0, ?, ?)`,
      )
      .bind(
        multiImagePostId,
        authorId,
        `${prefix} 多图动态内容`,
        'https://example.com/img-1.png',
        multiImagesJson,
        now,
        now,
        legacyImagePostId,
        authorId,
        `${prefix} 单图旧版动态内容`,
        'https://example.com/legacy.png',
        now,
        now,
      )
      .run();
  });

  after(async () => {
    try {
      await db
        .prepare('DELETE FROM content_reports WHERE reporter_id = ?')
        .bind(reporterId)
        .run();
      await db
        .prepare('DELETE FROM posts WHERE author_id = ?')
        .bind(authorId)
        .run();
      await db
        .prepare('DELETE FROM sessions WHERE id = ?')
        .bind(`${prefix}_user_sess`)
        .run();
      await db
        .prepare('DELETE FROM admin_sessions WHERE id = ?')
        .bind(`${prefix}_admin_sess`)
        .run();
      await db
        .prepare('DELETE FROM users WHERE id IN (?, ?)')
        .bind(reporterId, authorId)
        .run();
    } finally {
      await disposeProxy();
    }
  });

  it('POST /api/reports stores full multi-image array and imageUrl in post content_snapshot', async () => {
    const res = await requestApi('/api/reports', {
      method: 'POST',
      role: 'user',
      body: {
        targetType: 'post',
        targetId: multiImagePostId,
        reasonCategory: 'spam',
        details: '多图广告内容',
      },
    });
    assert.equal(res.status, 201);
    const created = (await res.json()) as { report: { id: string } };

    const row = await db
      .prepare('SELECT content_snapshot FROM content_reports WHERE id = ?')
      .bind(created.report.id)
      .first<{ content_snapshot: string }>();
    assert.ok(row?.content_snapshot);

    const snapshot = JSON.parse(row.content_snapshot) as {
      imageUrl: string;
      images: Array<{ url: string; alt: string }>;
    };
    assert.equal(snapshot.imageUrl, 'https://example.com/img-1.png');
    assert.equal(snapshot.images.length, 3);
    assert.deepEqual(snapshot.images[0], {
      url: 'https://example.com/img-1.png',
      alt: '图一说明',
    });
    assert.deepEqual(snapshot.images[1], {
      url: 'https://example.com/img-2.png',
      alt: '图二说明',
    });
    assert.deepEqual(snapshot.images[2], {
      url: 'https://example.com/img-3.png',
      alt: '',
    });
  });

  it('POST /api/reports remains backward compatible for single-image posts without images_json', async () => {
    const res = await requestApi('/api/reports', {
      method: 'POST',
      role: 'user',
      body: {
        targetType: 'post',
        targetId: legacyImagePostId,
        reasonCategory: 'inappropriate',
      },
    });
    assert.equal(res.status, 201);
    const created = (await res.json()) as { report: { id: string } };

    const row = await db
      .prepare('SELECT content_snapshot FROM content_reports WHERE id = ?')
      .bind(created.report.id)
      .first<{ content_snapshot: string }>();
    assert.ok(row?.content_snapshot);

    const snapshot = JSON.parse(row.content_snapshot) as {
      imageUrl: string;
      images: Array<{ url: string; alt: string }>;
    };
    assert.equal(snapshot.imageUrl, 'https://example.com/legacy.png');
    assert.deepEqual(snapshot.images, [
      { url: 'https://example.com/legacy.png', alt: '' },
    ]);
  });

  it('GET /api/admin/reports orders pending before resolved/dismissed in all-status view and paginates with offset', async () => {
    const baseMs = Date.now() + 60_000;
    const statements = [];
    // Insert 1 newer resolved report and 1 older pending report + 22 additional pending reports
    const resolvedId = `${prefix}_rep_resolved_newest`;
    const pendingOldId = `${prefix}_rep_pending_older`;
    statements.push(
      db
        .prepare(
          `INSERT INTO content_reports
             (id, reporter_id, target_type, target_id, target_author_id, reason_category, details, content_snapshot, status, resolution_note, handled_at, created_at, updated_at)
           VALUES (?, ?, 'post', ?, ?, 'spam', 'resolved newest', ?, 'resolved', 'done', ?, ?, ?)`,
        )
        .bind(
          resolvedId,
          reporterId,
          multiImagePostId,
          authorId,
          JSON.stringify({ type: 'post', content: 'resolved newest' }),
          new Date(baseMs + 90_000).toISOString(),
          new Date(baseMs + 90_000).toISOString(),
          new Date(baseMs + 90_000).toISOString(),
        ),
    );
    statements.push(
      db
        .prepare(
          `INSERT INTO content_reports
             (id, reporter_id, target_type, target_id, target_author_id, reason_category, details, content_snapshot, status, resolution_note, handled_at, created_at, updated_at)
           VALUES (?, ?, 'post', ?, ?, 'spam', 'pending older', ?, 'pending', '', NULL, ?, ?)`,
        )
        .bind(
          pendingOldId,
          reporterId,
          multiImagePostId,
          authorId,
          JSON.stringify({ type: 'post', content: 'pending older' }),
          new Date(baseMs + 10_000).toISOString(),
          new Date(baseMs + 10_000).toISOString(),
        ),
    );

    for (let i = 1; i <= 22; i += 1) {
      const postId = `${prefix}_extra_post_${i}`;
      extraPostIds.push(postId);
      const ts = new Date(baseMs + 20_000 + i * 1000).toISOString();
      statements.push(
        db
          .prepare(
            `INSERT INTO content_reports
               (id, reporter_id, target_type, target_id, target_author_id, reason_category, details, content_snapshot, status, resolution_note, handled_at, created_at, updated_at)
             VALUES (?, ?, 'post', ?, ?, 'other', ?, ?, 'pending', '', NULL, ?, ?)`,
          )
          .bind(
            `${prefix}_rep_extra_${String(i).padStart(2, '0')}`,
            reporterId,
            postId,
            authorId,
            `extra ${i}`,
            JSON.stringify({ type: 'post', content: `extra ${i}` }),
            ts,
            ts,
          ),
      );
    }
    await db.batch(statements);

    // All-status view: pending items must appear before resolved even when resolved has a newer created_at
    const allRes = await requestApi('/api/admin/reports?limit=50&offset=0', {
      role: 'admin',
    });
    assert.equal(allRes.status, 200);
    const allJson = (await allRes.json()) as {
      reports: Array<{ id: string; status: string }>;
      total: number;
    };
    const pendingIdx = allJson.reports.findIndex((r) => r.id === pendingOldId);
    const resolvedIdx = allJson.reports.findIndex((r) => r.id === resolvedId);
    assert.ok(pendingIdx >= 0, 'pending report should be present');
    assert.ok(resolvedIdx >= 0, 'resolved report should be present');
    assert.ok(
      pendingIdx < resolvedIdx,
      `expected pending report (${pendingIdx}) before newer resolved report (${resolvedIdx})`,
    );

    // Pending view pagination with limit=20
    const p1Res = await requestApi(
      '/api/admin/reports?status=pending&limit=20&offset=0',
      { role: 'admin' },
    );
    assert.equal(p1Res.status, 200);
    const p1 = (await p1Res.json()) as {
      reports: Array<{ id: string }>;
      total: number;
    };
    assert.equal(p1.reports.length, 20);
    assert.ok(p1.total >= 25);

    const p2Res = await requestApi(
      '/api/admin/reports?status=pending&limit=20&offset=20',
      { role: 'admin' },
    );
    assert.equal(p2Res.status, 200);
    const p2 = (await p2Res.json()) as {
      reports: Array<{ id: string }>;
      total: number;
    };
    assert.ok(p2.reports.length >= 5);
    const p1Ids = new Set(p1.reports.map((r) => r.id));
    for (const item of p2.reports) {
      assert.equal(p1Ids.has(item.id), false);
    }

    // Reopen resolved report -> status becomes pending and handledAt becomes null
    const reopenRes = await requestApi(`/api/admin/reports/${resolvedId}`, {
      method: 'PATCH',
      role: 'admin',
      body: { status: 'pending', resolutionNote: '误操作重新打开' },
    });
    assert.equal(reopenRes.status, 200);
    const reopenJson = (await reopenRes.json()) as {
      report: { status: string; handledAt: string | null };
    };
    assert.equal(reopenJson.report.status, 'pending');
    assert.equal(reopenJson.report.handledAt, null);
  });
});
