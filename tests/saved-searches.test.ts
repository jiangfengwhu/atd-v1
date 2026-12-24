import assert from 'node:assert/strict';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import type { D1Database } from '@cloudflare/workers-types';
import { Hono } from 'hono';
import { getPlatformProxy } from 'wrangler';
import {
  buildSavedSearchNormalizedKey,
  MAX_SAVED_SEARCHES,
} from '../shared/saved-searches';
import { USER_SESSION_COOKIE } from '../src/lib/cookies';
import { sha256Hex } from '../src/lib/crypto';
import { savedSearchRoutes } from '../src/routes/saved-searches';
import type { AppEnv } from '../src/types';

const app = new Hono<AppEnv>();
app.route('/api/saved-searches', savedSearchRoutes);

describe('Saved searches API integration tests', () => {
  let proxy: Awaited<ReturnType<typeof getPlatformProxy<AppEnv['Bindings']>>>;
  let db: D1Database;
  let env: AppEnv['Bindings'];

  const suffix = crypto.randomUUID().slice(0, 8);
  const userAId = `ss_user_a_${suffix}`;
  const userBId = `ss_user_b_${suffix}`;
  const limitUserId = `ss_limit_${suffix}`;

  const tokenA = `tok_ss_a_${suffix}`;
  const tokenB = `tok_ss_b_${suffix}`;
  const tokenLimit = `tok_ss_limit_${suffix}`;

  const createdUserIds = [userAId, userBId, limitUserId];

  async function seedUser(id: string, nickname: string, sessionToken: string) {
    const nowIso = new Date().toISOString();
    const tokenHash = await sha256Hex(sessionToken);
    const expiresAt = new Date(Date.now() + 7 * 86400_000).toISOString();
    await db.batch([
      db
        .prepare(
          `INSERT INTO users (id, email, nickname, nickname_lower, avatar_seed, status, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, 'active', ?, ?)`,
        )
        .bind(
          id,
          `${id}@example.com`,
          nickname,
          nickname.toLowerCase(),
          id,
          nowIso,
          nowIso,
        ),
      db
        .prepare(
          `INSERT INTO sessions (id, user_id, token_hash, expires_at, created_at)
           VALUES (?, ?, ?, ?, ?)`,
        )
        .bind(crypto.randomUUID(), id, tokenHash, expiresAt, nowIso),
    ]);
  }

  function authedHeaders(token?: string): Record<string, string> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (token) {
      headers.Cookie = `${USER_SESSION_COOKIE}=${token}`;
    }
    return headers;
  }

  before(async () => {
    proxy = await getPlatformProxy<AppEnv['Bindings']>({
      configPath: path.resolve(process.cwd(), 'wrangler.toml'),
      persist: {
        path: path.resolve(process.cwd(), '.wrangler/state/v3'),
      },
    });
    db = proxy.env.DB;
    env = proxy.env;

    await seedUser(userAId, `SavedUserA_${suffix}`, tokenA);
    await seedUser(userBId, `SavedUserB_${suffix}`, tokenB);
    await seedUser(limitUserId, `SavedLimit_${suffix}`, tokenLimit);
  });

  after(async () => {
    try {
      const placeholders = createdUserIds.map(() => '?').join(', ');
      await db.batch([
        db
          .prepare(
            `DELETE FROM user_saved_searches WHERE user_id IN (${placeholders})`,
          )
          .bind(...createdUserIds),
        db
          .prepare(`DELETE FROM sessions WHERE user_id IN (${placeholders})`)
          .bind(...createdUserIds),
        db
          .prepare(`DELETE FROM users WHERE id IN (${placeholders})`)
          .bind(...createdUserIds),
      ]);
    } finally {
      await proxy.dispose();
    }
  });

  it('rejects unauthenticated requests with 401 and sets private no-store headers', async () => {
    const getRes = await app.request('/api/saved-searches', {}, env);
    assert.equal(getRes.status, 401);
    assert.equal(getRes.headers.get('Cache-Control'), 'private, no-store');
    assert.equal(getRes.headers.get('Vary'), 'Cookie');

    const postRes = await app.request(
      '/api/saved-searches',
      {
        method: 'POST',
        headers: authedHeaders(),
        body: JSON.stringify({ query: 'typescript' }),
      },
      env,
    );
    assert.equal(postRes.status, 401);

    const delRes = await app.request(
      '/api/saved-searches/non-existent',
      { method: 'DELETE' },
      env,
    );
    assert.equal(delRes.status, 401);
  });

  it('validates empty criteria and invalid JSON payloads', async () => {
    const emptyRes = await app.request(
      '/api/saved-searches',
      {
        method: 'POST',
        headers: authedHeaders(tokenA),
        body: JSON.stringify({ query: '   ', author: '', lang: '' }),
      },
      env,
    );
    assert.equal(emptyRes.status, 400);

    const badJsonRes = await app.request(
      '/api/saved-searches',
      {
        method: 'POST',
        headers: authedHeaders(tokenA),
        body: '{invalid-json',
      },
      env,
    );
    assert.equal(badJsonRes.status, 400);
  });

  it('creates, deduplicates by normalized key, updates label/timestamp, and orders by updated_at DESC', async () => {
    const firstRes = await app.request(
      '/api/saved-searches',
      {
        method: 'POST',
        headers: authedHeaders(tokenA),
        body: JSON.stringify({
          query: '  TypeScript   Vite  ',
          author: '@alice',
          since: '2026-01-01',
          until: '2026-12-31',
          lang: 'ZH',
          label: '前端工具链',
        }),
      },
      env,
    );
    assert.equal(firstRes.status, 201);
    assert.equal(firstRes.headers.get('Cache-Control'), 'private, no-store');
    assert.equal(firstRes.headers.get('Vary'), 'Cookie');

    const firstBody = (await firstRes.json()) as {
      ok: boolean;
      alreadySaved: boolean;
      savedSearch: {
        id: string;
        query: string;
        author: string;
        since: string;
        until: string;
        lang: string;
        label: string;
        normalizedKey: string;
        updatedAt: string;
      };
      total: number;
      maxLimit: number;
    };
    assert.equal(firstBody.ok, true);
    assert.equal(firstBody.alreadySaved, false);
    assert.equal(firstBody.total, 1);
    assert.equal(firstBody.maxLimit, MAX_SAVED_SEARCHES);
    assert.equal(firstBody.savedSearch.author, 'alice');
    assert.equal(firstBody.savedSearch.lang, 'zh');
    assert.equal(firstBody.savedSearch.label, '前端工具链');
    assert.equal(
      firstBody.savedSearch.normalizedKey,
      buildSavedSearchNormalizedKey({
        query: 'typescript vite',
        author: 'ALICE',
        since: '2026-01-01',
        until: '2026-12-31',
        lang: 'zh',
      }),
    );

    // Wait briefly so updated_at strictly increases
    await new Promise((resolve) => setTimeout(resolve, 15));

    const secondRes = await app.request(
      '/api/saved-searches',
      {
        method: 'POST',
        headers: authedHeaders(tokenA),
        body: JSON.stringify({
          query: '#Rust',
          lang: 'en',
        }),
      },
      env,
    );
    assert.equal(secondRes.status, 201);
    const secondBody = (await secondRes.json()) as {
      savedSearch: { id: string };
      total: number;
    };
    assert.equal(secondBody.total, 2);

    await new Promise((resolve) => setTimeout(resolve, 15));

    // Re-save first query with different casing/whitespace -> deduplicated & moved to top with updated label
    const dupRes = await app.request(
      '/api/saved-searches',
      {
        method: 'POST',
        headers: authedHeaders(tokenA),
        body: JSON.stringify({
          query: 'typescript vite',
          author: 'ALICE',
          since: '2026-01-01',
          until: '2026-12-31',
          lang: 'zh',
          label: '更新后的标签',
        }),
      },
      env,
    );
    assert.equal(dupRes.status, 200);
    const dupBody = (await dupRes.json()) as {
      alreadySaved: boolean;
      savedSearch: { id: string; label: string; updatedAt: string };
      total: number;
    };
    assert.equal(dupBody.alreadySaved, true);
    assert.equal(dupBody.savedSearch.id, firstBody.savedSearch.id);
    assert.equal(dupBody.savedSearch.label, '更新后的标签');
    assert.equal(dupBody.total, 2);
    assert.ok(dupBody.savedSearch.updatedAt > firstBody.savedSearch.updatedAt);

    // List should return deduped item first (most recently updated)
    const listRes = await app.request(
      '/api/saved-searches',
      { headers: authedHeaders(tokenA) },
      env,
    );
    assert.equal(listRes.status, 200);
    assert.equal(listRes.headers.get('Cache-Control'), 'private, no-store');
    assert.equal(listRes.headers.get('Vary'), 'Cookie');
    const listBody = (await listRes.json()) as {
      savedSearches: Array<{ id: string; label: string }>;
      total: number;
      maxLimit: number;
    };
    assert.equal(listBody.total, 2);
    assert.equal(listBody.maxLimit, MAX_SAVED_SEARCHES);
    assert.equal(listBody.savedSearches[0]?.id, firstBody.savedSearch.id);
    assert.equal(listBody.savedSearches[1]?.id, secondBody.savedSearch.id);
  });

  it('prevents cross-user deletion and allows owner deletion', async () => {
    const createRes = await app.request(
      '/api/saved-searches',
      {
        method: 'POST',
        headers: authedHeaders(tokenA),
        body: JSON.stringify({ query: 'private-search-owner-check' }),
      },
      env,
    );
    assert.equal(createRes.status, 201);
    const created = (await createRes.json()) as {
      savedSearch: { id: string };
    };
    const savedId = created.savedSearch.id;

    // User B tries to delete User A's saved search -> 404
    const crossDelRes = await app.request(
      `/api/saved-searches/${encodeURIComponent(savedId)}`,
      {
        method: 'DELETE',
        headers: authedHeaders(tokenB),
      },
      env,
    );
    assert.equal(crossDelRes.status, 404);

    // User A still sees their record
    const listStillThere = await app.request(
      '/api/saved-searches',
      { headers: authedHeaders(tokenA) },
      env,
    );
    const listStillBody = (await listStillThere.json()) as {
      savedSearches: Array<{ id: string }>;
    };
    assert.ok(listStillBody.savedSearches.some((item) => item.id === savedId));

    // User A deletes their own record -> 200
    const ownerDelRes = await app.request(
      `/api/saved-searches/${encodeURIComponent(savedId)}`,
      {
        method: 'DELETE',
        headers: authedHeaders(tokenA),
      },
      env,
    );
    assert.equal(ownerDelRes.status, 200);
    const delBody = (await ownerDelRes.json()) as { ok: boolean; id: string };
    assert.equal(delBody.ok, true);
    assert.equal(delBody.id, savedId);

    // Deleting again returns 404
    const secondDelRes = await app.request(
      `/api/saved-searches/${encodeURIComponent(savedId)}`,
      {
        method: 'DELETE',
        headers: authedHeaders(tokenA),
      },
      env,
    );
    assert.equal(secondDelRes.status, 404);
  });

  it('enforces the 50 saved searches limit per user with Chinese error message', async () => {
    const nowIso = new Date().toISOString();
    const inserts = [];
    for (let i = 0; i < MAX_SAVED_SEARCHES; i++) {
      const q = `limit-query-${i}`;
      inserts.push(
        db
          .prepare(
            `INSERT INTO user_saved_searches
               (id, user_id, query, author, since, until, lang, label, normalized_key, created_at, updated_at)
             VALUES (?, ?, ?, '', '', '', '', '', ?, ?, ?)`,
          )
          .bind(
            crypto.randomUUID(),
            limitUserId,
            q,
            buildSavedSearchNormalizedKey({ query: q }),
            nowIso,
            nowIso,
          ),
      );
    }
    await db.batch(inserts);

    // 51st distinct search should return 400 with Chinese message
    const overLimitRes = await app.request(
      '/api/saved-searches',
      {
        method: 'POST',
        headers: authedHeaders(tokenLimit),
        body: JSON.stringify({ query: 'limit-query-overflow' }),
      },
      env,
    );
    assert.equal(overLimitRes.status, 400);
    const overLimitBody = (await overLimitRes.json()) as { error: string };
    assert.match(overLimitBody.error, /最多只能保存 50 条/);

    // Updating an existing saved search at capacity should still succeed
    const updateExistingRes = await app.request(
      '/api/saved-searches',
      {
        method: 'POST',
        headers: authedHeaders(tokenLimit),
        body: JSON.stringify({
          query: 'limit-query-0',
          label: '置顶更新',
        }),
      },
      env,
    );
    assert.equal(updateExistingRes.status, 200);
    const updateBody = (await updateExistingRes.json()) as {
      alreadySaved: boolean;
      savedSearch: { label: string };
    };
    assert.equal(updateBody.alreadySaved, true);
    assert.equal(updateBody.savedSearch.label, '置顶更新');
  });
});
