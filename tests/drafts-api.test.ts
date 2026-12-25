import assert from 'node:assert/strict';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import type { D1Database } from '@cloudflare/workers-types';
import { Hono } from 'hono';
import { getPlatformProxy } from 'wrangler';
import {
  type CloudPostDraftDto,
  MAX_SAVED_DRAFTS,
} from '../shared/post-drafts';
import { USER_SESSION_COOKIE } from '../src/lib/cookies';
import { sha256Hex } from '../src/lib/crypto';
import { draftRoutes } from '../src/routes/drafts';
import type { AppEnv } from '../src/types';

const app = new Hono<AppEnv>();
app.route('/api/drafts', draftRoutes);

interface DraftListResponse {
  drafts: CloudPostDraftDto[];
  total: number;
  maxLimit: number;
}

interface DraftMutationResponse {
  ok?: boolean;
  conflict?: boolean;
  draft?: CloudPostDraftDto;
  error?: string;
}

interface DraftMigrateResponse {
  ok: boolean;
  importedCount: number;
  skippedCount: number;
  drafts: CloudPostDraftDto[];
  total: number;
  maxLimit: number;
}

describe('Cloud post drafts API (/api/drafts)', () => {
  let disposeProxy: (() => Promise<void>) | undefined;
  let db: D1Database;

  const prefix = `drafts_api_${Date.now()}`;
  const userAId = `${prefix}_user_a`;
  const userBId = `${prefix}_user_b`;
  const tokenA = `${prefix}_token_a`;
  const tokenB = `${prefix}_token_b`;

  const nowIso = '2026-06-01T00:00:00.000Z';
  const futureExp = '2099-01-01T00:00:00.000Z';

  async function req(
    pathname: string,
    options: {
      method?: string;
      token?: string;
      body?: unknown;
      userAgent?: string;
    } = {},
  ): Promise<Response> {
    const headers: Record<string, string> = {};
    if (options.token) {
      headers.Cookie = `${USER_SESSION_COOKIE}=${options.token}`;
    }
    if (options.userAgent) {
      headers['User-Agent'] = options.userAgent;
    }
    let bodyStr: string | undefined;
    if (options.body !== undefined) {
      headers['Content-Type'] = 'application/json';
      bodyStr = JSON.stringify(options.body);
    }
    return app.fetch(
      new Request(`http://localhost${pathname}`, {
        method: options.method ?? 'GET',
        headers,
        body: bodyStr,
      }),
      { DB: db },
    );
  }

  before(async () => {
    const proxy = await getPlatformProxy<{ DB: D1Database }>({
      configPath: path.resolve(process.cwd(), 'wrangler.toml'),
    });
    db = proxy.env.DB;
    disposeProxy = proxy.dispose;

    const users = [
      { id: userAId, nick: 'DraftUserA' },
      { id: userBId, nick: 'DraftUserB' },
    ];
    for (const u of users) {
      await db
        .prepare(
          `INSERT INTO users (id, email, nickname, nickname_lower, avatar_seed, status, is_private, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, 'active', 0, ?, ?)`,
        )
        .bind(
          u.id,
          `${u.id}@example.com`,
          u.nick,
          u.nick.toLowerCase(),
          `seed_${u.id}`,
          nowIso,
          nowIso,
        )
        .run();
    }

    for (const [uid, tok] of [
      [userAId, tokenA],
      [userBId, tokenB],
    ] as const) {
      const tokenHash = await sha256Hex(tok);
      await db
        .prepare(
          `INSERT INTO sessions (id, user_id, token_hash, expires_at, created_at, last_active_at)
           VALUES (?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          crypto.randomUUID(),
          uid,
          tokenHash,
          futureExp,
          nowIso,
          new Date().toISOString(),
        )
        .run();
    }
  });

  after(async () => {
    try {
      await db
        .prepare('DELETE FROM user_post_drafts WHERE user_id IN (?, ?)')
        .bind(userAId, userBId)
        .run();
      await db
        .prepare('DELETE FROM sessions WHERE user_id IN (?, ?)')
        .bind(userAId, userBId)
        .run();
      await db
        .prepare('DELETE FROM users WHERE id IN (?, ?)')
        .bind(userAId, userBId)
        .run();
    } finally {
      await disposeProxy?.();
    }
  });

  it('rejects unauthenticated requests with 401 and private no-store headers', async () => {
    const endpoints: Array<[string, string, unknown?]> = [
      ['GET', '/api/drafts'],
      ['POST', '/api/drafts', { payload: { content: 'unauth' } }],
      [
        'PUT',
        '/api/drafts/d1',
        { payload: { content: 'unauth' }, expectedRevision: 1 },
      ],
      ['POST', '/api/drafts/migrate', { drafts: [] }],
      ['DELETE', '/api/drafts/d1'],
    ];

    for (const [method, pathname, body] of endpoints) {
      const res = await req(pathname, { method, body });
      assert.equal(res.status, 401, `${method} ${pathname} should return 401`);
      assert.equal(res.headers.get('cache-control'), 'private, no-store');
      assert.equal(res.headers.get('vary'), 'Cookie');
    }
  });

  it('creates, lists, updates, detects 409 conflicts, enforces account isolation, and deletes drafts', async () => {
    const createRes = await req('/api/drafts', {
      method: 'POST',
      token: tokenA,
      userAgent:
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/130.0.0.0 Safari/537.36',
      body: {
        id: 'thread-draft-1',
        payload: {
          content: '第一条串推 #云草稿',
          posts: [
            {
              content: '第一条串推 #云草稿',
              dismissedImageUrls: ['https://example.com/skip.png'],
              poll: {
                enabled: true,
                options: ['方案 A', '方案 B'],
                multiple: false,
                durationSeconds: 86400,
              },
              cwEnabled: true,
              contentWarning: '剧透警告',
            },
            {
              content: '第二条串推内容',
              dismissedImageUrls: [],
            },
          ],
          activeIndex: 1,
          visibility: 'followers',
          replyPolicy: 'following',
          quotePolicy: 'followers',
        },
      },
    });
    assert.equal(createRes.status, 201);
    assert.equal(createRes.headers.get('cache-control'), 'private, no-store');
    assert.equal(createRes.headers.get('vary'), 'Cookie');

    const created = (await createRes.json()) as DraftMutationResponse;
    assert.equal(created.ok, true);
    assert.ok(created.draft);
    assert.equal(created.draft.id, 'thread-draft-1');
    assert.equal(created.draft.revision, 1);
    assert.equal(created.draft.deviceLabel, 'Chrome · macOS');
    assert.equal(created.draft.payload.posts?.length, 2);
    assert.equal(created.draft.payload.poll?.options.length, 2);
    assert.equal(created.draft.payload.contentWarning, '剧透警告');
    assert.equal(created.draft.payload.visibility, 'followers');
    assert.equal(created.draft.payload.replyPolicy, 'following');
    assert.equal(created.draft.payload.quotePolicy, 'followers');

    // User B cannot see, update, or delete User A's draft
    const listB = await req('/api/drafts', { token: tokenB });
    assert.equal(listB.status, 200);
    const listBJson = (await listB.json()) as DraftListResponse;
    assert.equal(listBJson.drafts.length, 0);

    const putB = await req('/api/drafts/thread-draft-1', {
      method: 'PUT',
      token: tokenB,
      body: {
        expectedRevision: 1,
        payload: { content: 'hijack attempt' },
      },
    });
    assert.equal(putB.status, 404);

    const delB = await req('/api/drafts/thread-draft-1', {
      method: 'DELETE',
      token: tokenB,
    });
    assert.equal(delB.status, 404);

    // Device 1 updates with expectedRevision = 1 -> revision = 2
    const update1 = await req('/api/drafts/thread-draft-1', {
      method: 'PUT',
      token: tokenA,
      body: {
        expectedRevision: 1,
        deviceLabel: 'Safari · iOS',
        payload: {
          content: '设备 1 的最新修改',
        },
      },
    });
    assert.equal(update1.status, 200);
    const update1Json = (await update1.json()) as DraftMutationResponse;
    assert.equal(update1Json.ok, true);
    assert.equal(update1Json.draft?.revision, 2);
    assert.equal(update1Json.draft?.deviceLabel, 'Safari · iOS');
    assert.equal(update1Json.draft?.payload.content, '设备 1 的最新修改');

    // Device 2 updates with stale expectedRevision = 1 -> 409 Conflict with latest snapshot
    const conflictRes = await req('/api/drafts/thread-draft-1', {
      method: 'PUT',
      token: tokenA,
      body: {
        expectedRevision: 1,
        deviceLabel: 'Chrome · macOS',
        payload: {
          content: '设备 2 的并发修改',
        },
      },
    });
    assert.equal(conflictRes.status, 409);
    const conflictJson = (await conflictRes.json()) as DraftMutationResponse;
    assert.equal(conflictJson.conflict, true);
    assert.equal(conflictJson.draft?.revision, 2);
    assert.equal(conflictJson.draft?.payload.content, '设备 1 的最新修改');
    assert.equal(conflictJson.draft?.deviceLabel, 'Safari · iOS');

    // Delete by owner succeeds; second delete returns 404
    const delA = await req('/api/drafts/thread-draft-1', {
      method: 'DELETE',
      token: tokenA,
    });
    assert.equal(delA.status, 200);

    const delA2 = await req('/api/drafts/thread-draft-1', {
      method: 'DELETE',
      token: tokenA,
    });
    assert.equal(delA2.status, 404);
  });

  it('rejects empty payloads (400) and payloads exceeding 64 KiB (413)', async () => {
    const emptyRes = await req('/api/drafts', {
      method: 'POST',
      token: tokenA,
      body: { payload: { content: '   ' } },
    });
    assert.equal(emptyRes.status, 400);

    // 10 thread posts * 5000 chars of 3-byte UTF-8 CJK chars => ~150 KiB > 64 KiB
    const hugePosts = Array.from({ length: 10 }, () => ({
      content: '中'.repeat(4000),
      dismissedImageUrls: [],
    }));
    const largeRes = await req('/api/drafts', {
      method: 'POST',
      token: tokenA,
      body: {
        payload: {
          content: hugePosts[0].content,
          posts: hugePosts,
        },
      },
    });
    assert.equal(largeRes.status, 413);
  });

  it('supports idempotent migration and enforces MAX_SAVED_DRAFTS (20) limit', async () => {
    const baseMs = Date.now() - 100_000;
    const localDrafts = [
      {
        id: 'mig-1',
        updatedAt: baseMs + 1000,
        payload: { content: '迁移草稿 1' },
      },
      {
        id: 'mig-1',
        updatedAt: baseMs + 2000,
        payload: { content: '迁移草稿 1（更新版本）' },
      },
      {
        id: 'mig-2',
        updatedAt: baseMs + 3000,
        payload: { content: '迁移草稿 2' },
      },
      {
        id: 'mig-empty',
        updatedAt: baseMs + 4000,
        payload: { content: '   ' },
      },
    ];

    const firstMig = await req('/api/drafts/migrate', {
      method: 'POST',
      token: tokenB,
      body: { drafts: localDrafts, deviceLabel: 'Chrome · Linux' },
    });
    assert.equal(firstMig.status, 200);
    const firstMigJson = (await firstMig.json()) as DraftMigrateResponse;
    assert.equal(firstMigJson.ok, true);
    assert.equal(firstMigJson.importedCount, 2);
    assert.equal(firstMigJson.skippedCount, 1);
    assert.equal(firstMigJson.total, 2);
    assert.equal(firstMigJson.drafts[0].id, 'mig-2');
    assert.equal(
      firstMigJson.drafts[1].payload.content,
      '迁移草稿 1（更新版本）',
    );

    // Second migration with the same IDs must be idempotent (0 newly imported, no duplicates)
    const secondMig = await req('/api/drafts/migrate', {
      method: 'POST',
      token: tokenB,
      body: { drafts: localDrafts },
    });
    assert.equal(secondMig.status, 200);
    const secondMigJson = (await secondMig.json()) as DraftMigrateResponse;
    assert.equal(secondMigJson.importedCount, 0);
    assert.equal(secondMigJson.total, 2);

    // Create 20 more drafts to verify MAX_SAVED_DRAFTS (20) cap evicts oldest
    for (let i = 1; i <= MAX_SAVED_DRAFTS; i++) {
      const r = await req('/api/drafts', {
        method: 'POST',
        token: tokenB,
        body: {
          id: `cap-draft-${i}`,
          payload: { content: `上限测试草稿 #${i}` },
        },
      });
      assert.equal(r.status, 201);
    }

    const finalList = await req('/api/drafts', { token: tokenB });
    assert.equal(finalList.status, 200);
    const finalListJson = (await finalList.json()) as DraftListResponse;
    assert.equal(finalListJson.total, MAX_SAVED_DRAFTS);
    assert.equal(finalListJson.drafts.length, MAX_SAVED_DRAFTS);
    // Oldest migrated drafts should have been evicted
    assert.equal(
      finalListJson.drafts.some((d) => d.id === 'mig-1'),
      false,
    );
  });
});
