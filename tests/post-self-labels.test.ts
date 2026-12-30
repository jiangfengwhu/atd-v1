import assert from 'node:assert/strict';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import type { D1Database } from '@cloudflare/workers-types';
import { Hono } from 'hono';
import { getPlatformProxy } from 'wrangler';
import type { PostSelfLabel } from '../shared/display-preferences';
import { USER_SESSION_COOKIE } from '../src/lib/cookies';
import { sha256Hex } from '../src/lib/crypto';
import { postRoutes } from '../src/routes/posts';
import { scheduledPostRoutes } from '../src/routes/scheduled-posts';
import type { AppEnv } from '../src/types';

const app = new Hono<AppEnv>();
app.route('/api/posts', postRoutes);
app.route('/api/scheduled-posts', scheduledPostRoutes);

describe('Post self-labels API (posts, threads, quotes, edits, scheduled posts)', () => {
  let proxy: Awaited<ReturnType<typeof getPlatformProxy<{ DB: D1Database }>>>;
  let db: D1Database;
  const runId = `selflbl_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

  const userId = `${runId}_user`;
  const token = `${runId}_token`;
  const cookie = `${USER_SESSION_COOKIE}=${token}`;
  const createdPostIds: string[] = [];
  const createdScheduledIds: string[] = [];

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
    const hash = await sha256Hex(token);

    await db.batch([
      db
        .prepare(
          `INSERT INTO users (id, email, nickname, nickname_lower, avatar_seed, status, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, 'active', ?, ?)`,
        )
        .bind(
          userId,
          `${userId}@example.com`,
          'SelfLabelUser',
          'selflabeluser',
          'seed_sl',
          now,
          now,
        ),
      db
        .prepare(
          `INSERT INTO sessions (id, user_id, token_hash, device_label, client_type, last_active_at, expires_at, created_at)
           VALUES (?, ?, ?, 'Test Device', 'desktop', ?, ?, ?)`,
        )
        .bind(`${runId}_sess`, userId, hash, now, expiresAt, now),
    ]);
  });

  after(async () => {
    try {
      for (const id of createdScheduledIds) {
        await db
          .prepare('DELETE FROM scheduled_posts WHERE id = ?')
          .bind(id)
          .run();
      }
      for (const id of createdPostIds) {
        await db.prepare('DELETE FROM posts WHERE id = ?').bind(id).run();
      }
      await db.batch([
        db.prepare('DELETE FROM sessions WHERE user_id = ?').bind(userId),
        db.prepare('DELETE FROM users WHERE id = ?').bind(userId),
      ]);
    } finally {
      await proxy.dispose();
    }
  });

  it('rejects invalid selfLabels payloads on POST /api/posts with 400', async () => {
    const invalidPayloads: unknown[] = [
      { content: 'bad type', selfLabels: 'spoiler' },
      { content: 'unknown key', selfLabels: ['unknown_category'] },
      { content: 'non-string item', selfLabels: [123] },
      {
        content: 'too many labels',
        selfLabels: ['spoiler', 'nudity', 'sexual', 'graphic_media', 'spoiler'],
      },
    ];

    for (const payload of invalidPayloads) {
      const res = await app.request(
        'http://localhost/api/posts',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Cookie: cookie,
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

  it('persists selfLabels, deduplicates in canonical order, auto-derives isSensitive for media-sensitive labels, and exposes on quotes & edits', async () => {
    // 1. Spoiler-only post: does NOT auto-derive isSensitive
    const resSpoiler = await app.request(
      'http://localhost/api/posts',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: cookie,
        },
        body: JSON.stringify({
          content: '电影结局剧透讨论',
          selfLabels: ['spoiler'],
        }),
      },
      { DB: db },
    );
    assert.equal(resSpoiler.status, 201);
    const spoilerData = (await resSpoiler.json()) as {
      post: { id: string; selfLabels: PostSelfLabel[]; isSensitive: boolean };
    };
    createdPostIds.push(spoilerData.post.id);
    assert.deepEqual(spoilerData.post.selfLabels, ['spoiler']);
    assert.equal(spoilerData.post.isSensitive, false);

    // 2. Media-sensitive labels with duplicates: deduplicates & auto-derives isSensitive = true
    const resMedia = await app.request(
      'http://localhost/api/posts',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: cookie,
        },
        body: JSON.stringify({
          content: '包含艺术裸露与剧透的图片动态',
          selfLabels: ['nudity', 'spoiler', 'nudity'],
          isSensitive: false,
        }),
      },
      { DB: db },
    );
    assert.equal(resMedia.status, 201);
    const mediaData = (await resMedia.json()) as {
      post: { id: string; selfLabels: PostSelfLabel[]; isSensitive: boolean };
    };
    createdPostIds.push(mediaData.post.id);
    assert.deepEqual(mediaData.post.selfLabels, ['nudity', 'spoiler']);
    assert.equal(mediaData.post.isSensitive, true);

    // 3. Quote the labeled post and verify quotedPost.selfLabels is serialized
    const resQuote = await app.request(
      'http://localhost/api/posts',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: cookie,
        },
        body: JSON.stringify({
          content: '引用一下这条带标签的动态',
          quotedPostId: mediaData.post.id,
        }),
      },
      { DB: db },
    );
    assert.equal(resQuote.status, 201);
    const quoteData = (await resQuote.json()) as {
      post: {
        id: string;
        quotedPost: { id: string; selfLabels?: PostSelfLabel[] } | null;
      };
    };
    createdPostIds.push(quoteData.post.id);
    assert.deepEqual(quoteData.post.quotedPost?.selfLabels, [
      'nudity',
      'spoiler',
    ]);

    // 4. PATCH /api/posts/:id updates selfLabels and auto-derives isSensitive
    const resPatch = await app.request(
      `http://localhost/api/posts/${spoilerData.post.id}`,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Cookie: cookie,
        },
        body: JSON.stringify({
          content: '电影结局剧透讨论（补充血腥画面）',
          selfLabels: ['spoiler', 'graphic_media'],
        }),
      },
      { DB: db },
    );
    assert.equal(resPatch.status, 200);
    const patchData = (await resPatch.json()) as {
      post: { selfLabels: PostSelfLabel[]; isSensitive: boolean };
    };
    assert.deepEqual(patchData.post.selfLabels, ['spoiler', 'graphic_media']);
    assert.equal(patchData.post.isSensitive, true);
  });

  it('persists selfLabels in thread creation and scheduled posts', async () => {
    // 1. Thread creation
    const resThread = await app.request(
      'http://localhost/api/posts/threads',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: cookie,
        },
        body: JSON.stringify({
          posts: [
            { content: '串联第一条（剧透）', selfLabels: ['spoiler'] },
            { content: '串联第二条（成人内容）', selfLabels: ['sexual'] },
          ],
        }),
      },
      { DB: db },
    );
    assert.equal(resThread.status, 201);
    const threadData = (await resThread.json()) as {
      posts: Array<{
        id: string;
        selfLabels: PostSelfLabel[];
        isSensitive: boolean;
      }>;
    };
    for (const p of threadData.posts) {
      createdPostIds.push(p.id);
    }
    assert.deepEqual(threadData.posts[0]?.selfLabels, ['spoiler']);
    assert.equal(threadData.posts[0]?.isSensitive, false);
    assert.deepEqual(threadData.posts[1]?.selfLabels, ['sexual']);
    assert.equal(threadData.posts[1]?.isSensitive, true);

    // 2. Scheduled post create & update
    const futureIso = new Date(Date.now() + 3600_000).toISOString();
    const resSched = await app.request(
      'http://localhost/api/scheduled-posts',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: cookie,
        },
        body: JSON.stringify({
          content: '定时发布的带标签动态',
          scheduledAt: futureIso,
          selfLabels: ['spoiler', 'nudity'],
        }),
      },
      { DB: db },
    );
    assert.equal(resSched.status, 201);
    const schedData = (await resSched.json()) as {
      scheduledPost: {
        id: string;
        selfLabels: PostSelfLabel[];
        isSensitive: boolean;
      };
    };
    createdScheduledIds.push(schedData.scheduledPost.id);
    assert.deepEqual(schedData.scheduledPost.selfLabels, ['spoiler', 'nudity']);
    assert.equal(schedData.scheduledPost.isSensitive, true);

    const resSchedPatch = await app.request(
      `http://localhost/api/scheduled-posts/${schedData.scheduledPost.id}`,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Cookie: cookie,
        },
        body: JSON.stringify({
          selfLabels: ['graphic_media'],
        }),
      },
      { DB: db },
    );
    assert.equal(resSchedPatch.status, 200);
    const schedPatchData = (await resSchedPatch.json()) as {
      scheduledPost: { selfLabels: PostSelfLabel[]; isSensitive: boolean };
    };
    assert.deepEqual(schedPatchData.scheduledPost.selfLabels, [
      'graphic_media',
    ]);
    assert.equal(schedPatchData.scheduledPost.isSensitive, true);
  });
});
