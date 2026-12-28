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
import { USER_SESSION_COOKIE } from '../src/lib/cookies';
import { sha256Hex } from '../src/lib/crypto';
import {
  DEFAULT_WORKERS_AI_TRANSLATION_MODEL,
  parseAcceptLanguageHeader,
  protectInlineEntities,
  resolveTargetLanguage,
  restoreInlineEntities,
  TRANSLATION_UNCONFIGURED_MESSAGE,
  TranslationServiceError,
  translatePostRecord,
  translateWithConfiguredProvider,
} from '../src/lib/post-translation';
import { deletePostCascade } from '../src/lib/posts';
import { postRoutes } from '../src/routes/posts';
import type { AppEnv, Bindings, WorkersAiBinding } from '../src/types';

const app = new Hono<AppEnv>();
app.route('/api/posts', postRoutes);

describe('post-translation pure helpers', () => {
  it('protects and restores #hashtags, @mentions, URLs, and newlines', () => {
    const original =
      'Hello @Alice_dev! Check out #CloudflareWorkers and #前端开发 at https://example.com/docs?a=1.\nSecond line.';
    const protectedRes = protectInlineEntities(original);
    assert.equal(protectedRes.hasTranslatableText, true);
    assert.equal(protectedRes.placeholders.length, 4);
    assert.equal(protectedRes.protectedText.includes('@Alice_dev'), false);
    assert.equal(
      protectedRes.protectedText.includes('#CloudflareWorkers'),
      false,
    );
    assert.equal(protectedRes.protectedText.includes('#前端开发'), false);
    assert.equal(
      protectedRes.protectedText.includes('https://example.com/docs?a=1'),
      false,
    );

    // Simulate upstream MT adding whitespace and changing placeholder case
    const simulatedTranslated = protectedRes.protectedText
      .replace('Hello', '你好')
      .replace('Check out', '快来看看')
      .replace('and', '和')
      .replace('at', '访问')
      .replace('Second line.', '第二行。')
      .replace('[[ATD_ENT_0]]', '[[ atd_ent_0 ]]');

    const restored = restoreInlineEntities(
      simulatedTranslated,
      protectedRes.placeholders,
    );
    assert.match(restored, /@Alice_dev/);
    assert.match(restored, /#CloudflareWorkers/);
    assert.match(restored, /#前端开发/);
    assert.match(restored, /https:\/\/example\.com\/docs\?a=1\./);
    assert.match(restored, /\n第二行。/);
  });

  it('resolves targetLang in priority order: explicit > preferredLanguages > Accept-Language > zh', () => {
    assert.deepEqual(
      resolveTargetLanguage({
        requestedTargetLang: 'ja-JP',
        userPreferredLanguages: ['en'],
        acceptLanguageHeader: 'fr-FR,fr;q=0.9',
      }),
      { ok: true, targetLang: 'ja' },
    );

    assert.deepEqual(
      resolveTargetLanguage({
        userPreferredLanguages: ['ko', 'en'],
        acceptLanguageHeader: 'fr-FR,fr;q=0.9',
      }),
      { ok: true, targetLang: 'ko' },
    );

    assert.deepEqual(
      resolveTargetLanguage({
        acceptLanguageHeader: 'xx-YY;q=0.9, de-DE;q=0.8, en-US;q=0.5',
      }),
      { ok: true, targetLang: 'de' },
    );

    assert.deepEqual(resolveTargetLanguage({}), {
      ok: true,
      targetLang: 'zh',
    });

    assert.equal(
      parseAcceptLanguageHeader('es-ES;q=0.4, fr-CA;q=0.9, en;q=0.7'),
      'fr',
    );

    const invalid = resolveTargetLanguage({ requestedTargetLang: 'klingon' });
    assert.equal(invalid.ok, false);
  });

  it('strips trailing URL punctuation and rewinds regex.lastIndex so adjacent entities are preserved', () => {
    const original = 'See (https://example.com/docs), #Cloudflare and @alice!';
    const protectedRes = protectInlineEntities(original);
    assert.equal(protectedRes.hasTranslatableText, true);
    assert.deepEqual(protectedRes.placeholders, [
      'https://example.com/docs',
      '#Cloudflare',
      '@alice',
    ]);
    assert.equal(
      protectedRes.protectedText,
      'See ([[ATD_ENT_0]]), [[ATD_ENT_1]] and [[ATD_ENT_2]]!',
    );
    assert.equal(
      restoreInlineEntities(
        protectedRes.protectedText,
        protectedRes.placeholders,
      ),
      original,
    );
  });

  it('dispatches providers in configured priority order and maps timeout/upstream errors', async () => {
    const makeAi = (label: string): WorkersAiBinding => ({
      async run(_model, inputs) {
        return { translated_text: `[${label}] ${String(inputs.text)}` };
      },
    });
    const makeFetch =
      (label: string): typeof fetch =>
      async () =>
        new Response(JSON.stringify({ translatedText: `[${label}] ok` }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
    const dummyDb = {} as D1Database;

    // Default prefers HTTP when both HTTP and Workers AI are configured
    const defaultHttp = await translateWithConfiguredProvider({
      env: {
        DB: dummyDb,
        AI: makeAi('ai'),
        TRANSLATION_API_URL: 'https://translator.test/v1/translate',
      },
      text: 'hello',
      sourceLang: 'en',
      targetLang: 'zh',
      fetchImpl: makeFetch('http'),
    });
    assert.equal(defaultHttp.provider, 'custom-http');
    assert.equal(defaultHttp.translatedText, '[http] ok');

    // Explicit workers-ai preference picks Workers AI first
    const preferAi = await translateWithConfiguredProvider({
      env: {
        DB: dummyDb,
        AI: makeAi('ai'),
        TRANSLATION_PROVIDER: 'workers-ai',
        TRANSLATION_API_URL: 'https://translator.test/v1/translate',
      },
      text: 'hello',
      sourceLang: 'en',
      targetLang: 'zh',
      fetchImpl: makeFetch('http'),
    });
    assert.equal(preferAi.provider, 'workers-ai');
    assert.equal(preferAi.translatedText, '[ai] hello');

    // Falls back to configured HTTP when workers-ai is preferred but AI binding is absent
    const fallbackHttp = await translateWithConfiguredProvider({
      env: {
        DB: dummyDb,
        TRANSLATION_PROVIDER: 'workers-ai',
        TRANSLATION_API_URL: 'https://translator.test/v1/translate',
      },
      text: 'hello',
      sourceLang: 'en',
      targetLang: 'zh',
      fetchImpl: makeFetch('http'),
    });
    assert.equal(fallbackHttp.provider, 'workers-ai');
    assert.equal(fallbackHttp.translatedText, '[http] ok');

    // Preserves UPSTREAM_TIMEOUT when upstream exceeds timeoutMs
    await assert.rejects(
      () =>
        translateWithConfiguredProvider({
          env: {
            DB: dummyDb,
            TRANSLATION_TIMEOUT_MS: 500,
            AI: {
              run: () => new Promise(() => {}),
            },
          },
          text: 'hello',
          sourceLang: 'en',
          targetLang: 'zh',
        }),
      (err: unknown) =>
        err instanceof TranslationServiceError &&
        err.code === 'UPSTREAM_TIMEOUT',
    );

    // Maps non-TranslationServiceError exceptions to UPSTREAM_ERROR
    await assert.rejects(
      () =>
        translateWithConfiguredProvider({
          env: {
            DB: dummyDb,
            AI: {
              run: async () => {
                throw new Error('network boom');
              },
            },
          },
          text: 'hello',
          sourceLang: 'en',
          targetLang: 'zh',
        }),
      (err: unknown) =>
        err instanceof TranslationServiceError && err.code === 'UPSTREAM_ERROR',
    );
  });
});

describe('POST /api/posts/:id/translate D1 cache, providers, permissions, rate limit & cascade delete', () => {
  let disposeProxy: () => Promise<void>;
  let db: D1Database;

  const prefix = `post_tr_${Date.now()}`;
  const authorId = `${prefix}_author`;
  const followerId = `${prefix}_follower`;
  const strangerId = `${prefix}_stranger`;
  const blockedUserId = `${prefix}_blocked`;

  const authorToken = `${prefix}_author_token`;
  const followerToken = `${prefix}_follower_token`;
  const strangerToken = `${prefix}_stranger_token`;
  const blockedToken = `${prefix}_blocked_token`;

  const publicPostId = `${prefix}_public_post`;
  const unlabeledPostId = `${prefix}_unlabeled_post`;
  const followersPostId = `${prefix}_followers_post`;
  const deletePostId = `${prefix}_delete_post`;
  const now = '2026-06-15T10:00:00.000Z';

  before(async () => {
    const proxy = await getPlatformProxy<{ DB: D1Database }>({
      configPath: path.resolve(process.cwd(), 'wrangler.toml'),
    });
    disposeProxy = proxy.dispose;
    db = proxy.env.DB;

    const users = [
      { id: authorId, nick: `${prefix}_Author`, prefs: '["en"]' },
      { id: followerId, nick: `${prefix}_Follower`, prefs: '["zh","en"]' },
      { id: strangerId, nick: `${prefix}_Stranger`, prefs: '["ja"]' },
      { id: blockedUserId, nick: `${prefix}_Blocked`, prefs: '["zh"]' },
    ];

    for (const u of users) {
      await db
        .prepare(
          `INSERT INTO users (
             id, email, nickname, nickname_lower, avatar_seed,
             preferred_languages_json, created_at, updated_at
           ) VALUES (?, ?, ?, ?, 'seed', ?, ?, ?)`,
        )
        .bind(
          u.id,
          `${u.id}@example.com`,
          u.nick,
          u.nick.toLowerCase(),
          u.prefs,
          now,
          now,
        )
        .run();
    }

    const sessions = [
      { id: `${prefix}_s_a`, userId: authorId, token: authorToken },
      { id: `${prefix}_s_f`, userId: followerId, token: followerToken },
      { id: `${prefix}_s_s`, userId: strangerId, token: strangerToken },
      { id: `${prefix}_s_b`, userId: blockedUserId, token: blockedToken },
    ];
    for (const s of sessions) {
      const tokenHash = await sha256Hex(s.token);
      await db
        .prepare(
          `INSERT INTO sessions (id, user_id, token_hash, expires_at, created_at, last_active_at)
           VALUES (?, ?, ?, '2099-01-01T00:00:00.000Z', ?, ?)`,
        )
        .bind(s.id, s.userId, tokenHash, now, now)
        .run();
    }

    await db
      .prepare(
        `INSERT INTO user_follows (follower_id, following_id, created_at)
         VALUES (?, ?, ?)`,
      )
      .bind(followerId, authorId, now)
      .run();

    await db
      .prepare(
        `INSERT INTO user_blocks (blocker_id, blocked_id, created_at)
         VALUES (?, ?, ?)`,
      )
      .bind(authorId, blockedUserId, now)
      .run();

    await db
      .prepare(
        `INSERT INTO posts (
           id, author_id, content, image_url, tags_json, language, visibility,
           likes_count, comments_count, created_at, updated_at
         ) VALUES (?, ?, ?, '', '["AI"]', 'en', 'public', 0, 0, ?, ?)`,
      )
      .bind(
        publicPostId,
        authorId,
        'Building #AI apps with @dev_team at https://cloudflare.com/workers',
        now,
        now,
      )
      .run();

    await db
      .prepare(
        `INSERT INTO posts (
           id, author_id, content, image_url, tags_json, language, visibility,
           likes_count, comments_count, created_at, updated_at
         ) VALUES (?, ?, ?, '', '[]', 'en', 'followers', 0, 0, ?, ?)`,
      )
      .bind(
        followersPostId,
        authorId,
        'Secret update for followers only',
        now,
        now,
      )
      .run();

    await db
      .prepare(
        `INSERT INTO posts (
           id, author_id, content, image_url, tags_json, language, visibility,
           likes_count, comments_count, created_at, updated_at
         ) VALUES (?, ?, ?, '', '[]', NULL, 'public', 0, 0, ?, ?)`,
      )
      .bind(
        unlabeledPostId,
        authorId,
        'Unlabeled English post with #AutoDetect',
        now,
        now,
      )
      .run();

    await db
      .prepare(
        `INSERT INTO posts (
           id, author_id, content, image_url, tags_json, language, visibility,
           likes_count, comments_count, created_at, updated_at
         ) VALUES (?, ?, ?, '', '[]', 'en', 'public', 0, 0, ?, ?)`,
      )
      .bind(deletePostId, authorId, 'Post to be deleted soon', now, now)
      .run();
  });

  after(async () => {
    try {
      await db
        .prepare('DELETE FROM post_translations WHERE post_id IN (?, ?, ?, ?)')
        .bind(publicPostId, unlabeledPostId, followersPostId, deletePostId)
        .run();
      await db
        .prepare(
          'DELETE FROM post_translation_rate_limits WHERE actor_key LIKE ?',
        )
        .bind(`%${prefix}%`)
        .run();
      await db
        .prepare('DELETE FROM posts WHERE id IN (?, ?, ?, ?)')
        .bind(publicPostId, unlabeledPostId, followersPostId, deletePostId)
        .run();
      await db
        .prepare(
          'DELETE FROM user_follows WHERE follower_id = ? AND following_id = ?',
        )
        .bind(followerId, authorId)
        .run();
      await db
        .prepare(
          'DELETE FROM user_blocks WHERE blocker_id = ? AND blocked_id = ?',
        )
        .bind(authorId, blockedUserId)
        .run();
      await db
        .prepare('DELETE FROM sessions WHERE user_id IN (?, ?, ?, ?)')
        .bind(authorId, followerId, strangerId, blockedUserId)
        .run();
      await db
        .prepare('DELETE FROM users WHERE id IN (?, ?, ?, ?)')
        .bind(authorId, followerId, strangerId, blockedUserId)
        .run();
    } finally {
      await disposeProxy();
    }
  });

  function makeEnv(overrides?: Partial<Bindings>): Bindings {
    return {
      DB: db,
      ...overrides,
    };
  }

  function createTracingDb(rawDb: D1Database) {
    const queries: string[] = [];
    let roundTrips = 0;
    const stmtSql = new WeakMap<D1PreparedStatement, string>();

    const wrapStmt = (
      stmt: D1PreparedStatement,
      sql: string,
    ): D1PreparedStatement => {
      const proxy = new Proxy(stmt, {
        get(target, prop, receiver) {
          if (prop === 'bind') {
            return (...params: unknown[]) =>
              wrapStmt(target.bind(...params), sql);
          }
          if (prop === 'first' || prop === 'all' || prop === 'run') {
            return async (...args: unknown[]) => {
              roundTrips += 1;
              queries.push(sql);
              return (target[prop] as (...a: unknown[]) => Promise<unknown>)(
                ...args,
              );
            };
          }
          const value = Reflect.get(target, prop, receiver);
          return typeof value === 'function' ? value.bind(target) : value;
        },
      });
      stmtSql.set(proxy, sql);
      return proxy;
    };

    const tracedDb = new Proxy(rawDb, {
      get(target, prop, receiver) {
        if (prop === 'prepare') {
          return (sql: string) => wrapStmt(target.prepare(sql), sql);
        }
        if (prop === 'batch') {
          return async <T = unknown>(
            stmts: D1PreparedStatement[],
          ): Promise<D1Result<T>[]> => {
            roundTrips += 1;
            for (const stmt of stmts) {
              queries.push(stmtSql.get(stmt) ?? '<unknown>');
            }
            return target.batch<T>(stmts);
          };
        }
        const value = Reflect.get(target, prop, receiver);
        return typeof value === 'function' ? value.bind(target) : value;
      },
    });

    return {
      db: tracedDb,
      get roundTrips() {
        return roundTrips;
      },
      get queries() {
        return queries;
      },
      reset() {
        roundTrips = 0;
        queries.length = 0;
      },
    };
  }

  it('returns 503 with clear Chinese message when no translation provider is configured', async () => {
    const res = await app.fetch(
      new Request(`http://localhost/api/posts/${publicPostId}/translate`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: `${USER_SESSION_COOKIE}=${followerToken}`,
        },
        body: JSON.stringify({ targetLang: 'zh' }),
      }),
      makeEnv(),
    );

    assert.equal(res.status, 503);
    assert.equal(res.headers.get('cache-control'), 'private, no-store');
    const data = (await res.json()) as { error: string; code: string };
    assert.equal(data.error, TRANSLATION_UNCONFIGURED_MESSAGE);
    assert.equal(data.code, 'UNCONFIGURED');
  });

  it('translates via Workers AI, preserves inline entities, and hits D1 cache on repeat calls', async () => {
    const aiCalls: Array<{ model: string; inputs: Record<string, unknown> }> =
      [];
    const mockAi: WorkersAiBinding = {
      async run(model, inputs) {
        aiCalls.push({ model, inputs });
        const text = String(inputs.text ?? '');
        return {
          translated_text: text
            .replace('Building', '正在构建')
            .replace('apps with', '应用，携手')
            .replace('at', '详见'),
        };
      },
    };

    const firstRes = await app.fetch(
      new Request(`http://localhost/api/posts/${publicPostId}/translate`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: `${USER_SESSION_COOKIE}=${followerToken}`,
        },
        body: JSON.stringify({}),
      }),
      makeEnv({ AI: mockAi }),
    );

    assert.equal(firstRes.status, 200);
    const first = (await firstRes.json()) as {
      postId: string;
      sourceLang: string | null;
      targetLang: string;
      translatedContent: string;
      provider: string;
      providerLabel: string;
      cached: boolean;
    };
    assert.equal(first.postId, publicPostId);
    assert.equal(first.sourceLang, 'en');
    assert.equal(first.targetLang, 'zh'); // derived from follower's preferredLanguages[0]
    assert.equal(first.provider, 'workers-ai');
    assert.equal(first.providerLabel, 'Cloudflare Workers AI');
    assert.equal(first.cached, false);
    assert.match(first.translatedContent, /#AI/);
    assert.match(first.translatedContent, /@dev_team/);
    assert.match(first.translatedContent, /https:\/\/cloudflare\.com\/workers/);
    assert.equal(aiCalls.length, 1);
    assert.equal(aiCalls[0]?.model, DEFAULT_WORKERS_AI_TRANSLATION_MODEL);

    // Second request should hit D1 cache without calling Workers AI again
    const secondRes = await app.fetch(
      new Request(`http://localhost/api/posts/${publicPostId}/translate`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: `${USER_SESSION_COOKIE}=${followerToken}`,
        },
        body: JSON.stringify({ targetLang: 'zh' }),
      }),
      makeEnv({ AI: mockAi }),
    );

    assert.equal(secondRes.status, 200);
    const second = (await secondRes.json()) as typeof first;
    assert.equal(second.cached, true);
    assert.equal(second.translatedContent, first.translatedContent);
    assert.equal(aiCalls.length, 1);
  });

  it('invalidates cache when post content changes (new content_hash)', async () => {
    let calls = 0;
    const mockAi: WorkersAiBinding = {
      async run(_model, inputs) {
        calls += 1;
        return { translated_text: `译文(${calls}): ${String(inputs.text)}` };
      },
    };

    const updatedContent = 'Updated English body with #TypeScript';
    await db
      .prepare('UPDATE posts SET content = ?, updated_at = ? WHERE id = ?')
      .bind(updatedContent, '2026-06-15T11:00:00.000Z', publicPostId)
      .run();

    const res = await app.fetch(
      new Request(`http://localhost/api/posts/${publicPostId}/translate`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: `${USER_SESSION_COOKIE}=${followerToken}`,
        },
        body: JSON.stringify({ targetLang: 'zh' }),
      }),
      makeEnv({ AI: mockAi }),
    );

    assert.equal(res.status, 200);
    const data = (await res.json()) as {
      cached: boolean;
      translatedContent: string;
    };
    assert.equal(data.cached, false);
    assert.equal(calls, 1);
    assert.match(data.translatedContent, /#TypeScript/);
  });

  it('enforces follower-only visibility and bidirectional block isolation', async () => {
    const mockAi: WorkersAiBinding = {
      async run(_model, inputs) {
        return { translated_text: `ZH: ${String(inputs.text)}` };
      },
    };

    // Unauthenticated viewer cannot translate followers-only post
    const anonRes = await app.fetch(
      new Request(`http://localhost/api/posts/${followersPostId}/translate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ targetLang: 'zh' }),
      }),
      makeEnv({ AI: mockAi }),
    );
    assert.equal(anonRes.status, 404);
    assert.equal(anonRes.headers.get('cache-control'), 'private, no-store');

    // Non-follower cannot translate followers-only post
    const strangerRes = await app.fetch(
      new Request(`http://localhost/api/posts/${followersPostId}/translate`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: `${USER_SESSION_COOKIE}=${strangerToken}`,
        },
        body: JSON.stringify({ targetLang: 'ja' }),
      }),
      makeEnv({ AI: mockAi }),
    );
    assert.equal(strangerRes.status, 404);

    // Blocked user cannot translate even a public post from blocker
    const blockedRes = await app.fetch(
      new Request(`http://localhost/api/posts/${publicPostId}/translate`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: `${USER_SESSION_COOKIE}=${blockedToken}`,
        },
        body: JSON.stringify({ targetLang: 'zh' }),
      }),
      makeEnv({ AI: mockAi }),
    );
    assert.equal(blockedRes.status, 404);

    // Follower CAN translate followers-only post, and response is private, no-store
    const followerRes = await app.fetch(
      new Request(`http://localhost/api/posts/${followersPostId}/translate`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: `${USER_SESSION_COOKIE}=${followerToken}`,
        },
        body: JSON.stringify({ targetLang: 'zh' }),
      }),
      makeEnv({ AI: mockAi }),
    );
    assert.equal(followerRes.status, 200);
    assert.equal(followerRes.headers.get('cache-control'), 'private, no-store');
  });

  it('supports custom HTTP translation adapter and sliding-window rate limit (cached hits bypass quota)', async () => {
    const httpCalls: Array<{ url: string; auth: string | null }> = [];
    const customFetch: typeof fetch = async (input, init) => {
      const headers = new Headers(init?.headers);
      httpCalls.push({
        url: String(input),
        auth: headers.get('Authorization'),
      });
      const body = JSON.parse(String(init?.body ?? '{}')) as {
        text: string;
        target: string;
      };
      return new Response(
        JSON.stringify({
          translatedText: `[${body.target}] ${body.text}`,
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    };

    const rateLimitEnv = makeEnv({
      TRANSLATION_API_URL: 'https://translator.internal.test/v1/translate',
      TRANSLATION_API_KEY: 'secret-token-123',
      TRANSLATION_PROVIDER: 'libretranslate',
      TRANSLATION_RATE_LIMIT_WINDOW_SECONDS: 60,
      TRANSLATION_RATE_LIMIT_MAX_PER_WINDOW: 1,
    });

    const actorKey = `user:${prefix}_rl_actor`;
    const first = await translatePostRecord({
      env: rateLimitEnv,
      postId: deletePostId,
      content: 'Post to be deleted soon',
      sourceLang: 'en',
      targetLang: 'fr',
      actorKey,
      fetchImpl: customFetch,
    });
    assert.equal(first.ok, true);
    if (!first.ok) return;
    assert.equal(first.data.provider, 'libretranslate');
    assert.equal(first.data.providerLabel, 'LibreTranslate');
    assert.equal(first.data.cached, false);
    assert.equal(httpCalls.length, 1);
    assert.equal(httpCalls[0]?.auth, 'Bearer secret-token-123');

    // Cached hit for 'fr' must succeed even when quota (1) is exhausted
    const cachedRepeat = await translatePostRecord({
      env: rateLimitEnv,
      postId: deletePostId,
      content: 'Post to be deleted soon',
      sourceLang: 'en',
      targetLang: 'fr',
      actorKey,
      fetchImpl: customFetch,
    });
    assert.equal(cachedRepeat.ok, true);
    if (cachedRepeat.ok) {
      assert.equal(cachedRepeat.data.cached, true);
    }
    assert.equal(httpCalls.length, 1);

    // Uncached request for another targetLang ('de') must hit 429 rate limit
    const rateLimited = await translatePostRecord({
      env: rateLimitEnv,
      postId: deletePostId,
      content: 'Post to be deleted soon',
      sourceLang: 'en',
      targetLang: 'de',
      actorKey,
      fetchImpl: customFetch,
    });
    assert.equal(rateLimited.ok, false);
    if (!rateLimited.ok) {
      assert.equal(rateLimited.status, 429);
    }
    assert.equal(httpCalls.length, 1);
  });

  it('auto-detects source language for unlabeled posts (language: null) via Workers AI', async () => {
    const aiInputs: Array<Record<string, unknown>> = [];
    const mockAi: WorkersAiBinding = {
      async run(_model, inputs) {
        aiInputs.push(inputs);
        const text = String(inputs.text ?? '');
        return {
          translated_text: text.replace(
            'Unlabeled English post with',
            '未标注语言的英文帖子，含',
          ),
        };
      },
    };

    const res = await app.fetch(
      new Request(`http://localhost/api/posts/${unlabeledPostId}/translate`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: `${USER_SESSION_COOKIE}=${followerToken}`,
        },
        body: JSON.stringify({ targetLang: 'zh' }),
      }),
      makeEnv({ AI: mockAi }),
    );

    assert.equal(res.status, 200);
    const data = (await res.json()) as {
      postId: string;
      sourceLang: string | null;
      targetLang: string;
      translatedContent: string;
      cached: boolean;
    };
    assert.equal(data.postId, unlabeledPostId);
    assert.equal(data.sourceLang, null);
    assert.equal(data.targetLang, 'zh');
    assert.equal(data.cached, false);
    assert.match(data.translatedContent, /未标注语言的英文帖子/);
    assert.match(data.translatedContent, /#AutoDetect/);
    assert.equal(aiInputs.length, 1);
    assert.equal('source_lang' in (aiInputs[0] ?? {}), false);
  });

  it('returns passthrough response for same-language and entity-only posts without invoking upstream', async () => {
    let aiCalls = 0;
    const mockAi: WorkersAiBinding = {
      async run() {
        aiCalls += 1;
        return { translated_text: 'should not be called' };
      },
    };

    const sameLang = await translatePostRecord({
      env: makeEnv({ AI: mockAi }),
      postId: publicPostId,
      content: '已经是中文内容',
      sourceLang: 'zh',
      targetLang: 'zh',
      actorKey: `user:${prefix}_passthrough`,
    });
    assert.equal(sameLang.ok, true);
    if (sameLang.ok) {
      assert.equal(sameLang.data.provider, 'passthrough');
      assert.equal(sameLang.data.providerLabel, '原文直出');
      assert.equal(sameLang.data.cached, true);
      assert.equal(sameLang.data.translatedContent, '已经是中文内容');
    }

    const entityOnly = await translatePostRecord({
      env: makeEnv({ AI: mockAi }),
      postId: publicPostId,
      content: 'https://cloudflare.com/workers #AI @dev_team',
      sourceLang: 'en',
      targetLang: 'zh',
      actorKey: `user:${prefix}_passthrough`,
    });
    assert.equal(entityOnly.ok, true);
    if (entityOnly.ok) {
      assert.equal(entityOnly.data.provider, 'passthrough');
      assert.equal(entityOnly.data.providerLabel, '原文直出');
      assert.equal(entityOnly.data.cached, true);
      assert.equal(
        entityOnly.data.translatedContent,
        'https://cloudflare.com/workers #AI @dev_team',
      );
    }

    assert.equal(aiCalls, 0);
  });

  it('cascades deletion of post_translations when deleting a post', async () => {
    const beforeCount = await db
      .prepare(
        'SELECT COUNT(*) AS cnt FROM post_translations WHERE post_id = ?',
      )
      .bind(deletePostId)
      .first<{ cnt: number }>();
    assert.ok((beforeCount?.cnt ?? 0) >= 1);

    await deletePostCascade(makeEnv(), deletePostId);

    const afterCount = await db
      .prepare(
        'SELECT COUNT(*) AS cnt FROM post_translations WHERE post_id = ?',
      )
      .bind(deletePostId)
      .first<{ cnt: number }>();
    assert.equal(afterCount?.cnt ?? 0, 0);
  });

  it('bounds D1 round-trips on cache hits, permission denials, edits, and cold misses', async () => {
    const traced = createTracingDb(db);
    let aiCalls = 0;
    const mockAi: WorkersAiBinding = {
      async run(_model, inputs) {
        aiCalls += 1;
        return {
          translated_text: `AI(${aiCalls}): ${String(inputs.text ?? '')}`,
        };
      },
    };

    // 1. Authenticated public post cache hit: 2 D1 round-trips (session + merged post/block/visibility/cache)
    traced.reset();
    const publicHitRes = await app.fetch(
      new Request(`http://localhost/api/posts/${publicPostId}/translate`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: `${USER_SESSION_COOKIE}=${followerToken}`,
        },
        body: JSON.stringify({ targetLang: 'zh' }),
      }),
      makeEnv({ DB: traced.db, AI: mockAi }),
    );
    assert.equal(publicHitRes.status, 200);
    const publicHit = (await publicHitRes.json()) as {
      cached: boolean;
      translatedContent: string;
    };
    assert.equal(publicHit.cached, true);
    assert.equal(aiCalls, 0);
    assert.equal(traced.roundTrips, 2);

    // 2. Unauthenticated guest public post cache hit: 1 D1 round-trip, no viewer-dependent subqueries
    traced.reset();
    const guestHitRes = await app.fetch(
      new Request(`http://localhost/api/posts/${publicPostId}/translate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ targetLang: 'zh' }),
      }),
      makeEnv({ DB: traced.db, AI: mockAi }),
    );
    assert.equal(guestHitRes.status, 200);
    const guestHit = (await guestHitRes.json()) as {
      cached: boolean;
      translatedContent: string;
    };
    assert.equal(guestHit.cached, true);
    assert.equal(guestHit.translatedContent, publicHit.translatedContent);
    assert.equal(aiCalls, 0);
    assert.equal(traced.roundTrips, 1);
    assert.equal(traced.queries.length, 1);
    assert.equal(traced.queries[0]?.includes('user_blocks'), false);
    assert.equal(traced.queries[0]?.includes('user_follows'), false);
    assert.equal(traced.queries[0]?.includes('post_mentions'), false);

    // 3. Followers-only post cache hit (follower): 2 D1 round-trips
    traced.reset();
    const followersHitRes = await app.fetch(
      new Request(`http://localhost/api/posts/${followersPostId}/translate`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: `${USER_SESSION_COOKIE}=${followerToken}`,
        },
        body: JSON.stringify({ targetLang: 'zh' }),
      }),
      makeEnv({ DB: traced.db, AI: mockAi }),
    );
    assert.equal(followersHitRes.status, 200);
    const followersHit = (await followersHitRes.json()) as { cached: boolean };
    assert.equal(followersHit.cached, true);
    assert.equal(aiCalls, 0);
    assert.equal(traced.roundTrips, 2);

    // 4. Followers-only post cache hit via post_mentions (non-follower mentioned user): 2 D1 round-trips
    await db
      .prepare(
        `INSERT INTO post_mentions (post_id, mentioned_user_id, created_at)
         VALUES (?, ?, ?)`,
      )
      .bind(followersPostId, strangerId, now)
      .run();
    try {
      traced.reset();
      const mentionedHitRes = await app.fetch(
        new Request(`http://localhost/api/posts/${followersPostId}/translate`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Cookie: `${USER_SESSION_COOKIE}=${strangerToken}`,
          },
          body: JSON.stringify({ targetLang: 'zh' }),
        }),
        makeEnv({ DB: traced.db, AI: mockAi }),
      );
      assert.equal(mentionedHitRes.status, 200);
      const mentionedHit = (await mentionedHitRes.json()) as {
        cached: boolean;
      };
      assert.equal(mentionedHit.cached, true);
      assert.equal(aiCalls, 0);
      assert.equal(traced.roundTrips, 2);
    } finally {
      await db
        .prepare(
          'DELETE FROM post_mentions WHERE post_id = ? AND mentioned_user_id = ?',
        )
        .bind(followersPostId, strangerId)
        .run();
    }

    // 5. Blocked user denied with 404 in 2 D1 round-trips
    traced.reset();
    const blockedRes = await app.fetch(
      new Request(`http://localhost/api/posts/${publicPostId}/translate`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: `${USER_SESSION_COOKIE}=${blockedToken}`,
        },
        body: JSON.stringify({ targetLang: 'zh' }),
      }),
      makeEnv({ DB: traced.db, AI: mockAi }),
    );
    assert.equal(blockedRes.status, 404);
    assert.equal(aiCalls, 0);
    assert.equal(traced.roundTrips, 2);

    // 6. Unauthorized non-follower denied on followers-only post with 404 in 2 D1 round-trips
    traced.reset();
    const unauthorizedRes = await app.fetch(
      new Request(`http://localhost/api/posts/${followersPostId}/translate`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: `${USER_SESSION_COOKIE}=${strangerToken}`,
        },
        body: JSON.stringify({ targetLang: 'zh' }),
      }),
      makeEnv({ DB: traced.db, AI: mockAi }),
    );
    assert.equal(unauthorizedRes.status, 404);
    assert.equal(aiCalls, 0);
    assert.equal(traced.roundTrips, 2);

    // 7. Guest denied on followers-only post with 404 in 1 D1 round-trip
    traced.reset();
    const guestFollowersRes = await app.fetch(
      new Request(`http://localhost/api/posts/${followersPostId}/translate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ targetLang: 'zh' }),
      }),
      makeEnv({ DB: traced.db, AI: mockAi }),
    );
    assert.equal(guestFollowersRes.status, 404);
    assert.equal(aiCalls, 0);
    assert.equal(traced.roundTrips, 1);

    // 8. Edited post content_hash mismatch fallback:
    //    (a) Revert post content back to original V1 while V2 is the latest post_translations row.
    //        Preloaded row has V2 hash != V1 hash -> falls back to exact lookup and hits V1 cache.
    const originalV1Content =
      'Building #AI apps with @dev_team at https://cloudflare.com/workers';
    await db
      .prepare('UPDATE posts SET content = ?, updated_at = ? WHERE id = ?')
      .bind(originalV1Content, '2026-06-15T12:00:00.000Z', publicPostId)
      .run();

    traced.reset();
    const revertedHitRes = await app.fetch(
      new Request(`http://localhost/api/posts/${publicPostId}/translate`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: `${USER_SESSION_COOKIE}=${followerToken}`,
        },
        body: JSON.stringify({ targetLang: 'zh' }),
      }),
      makeEnv({ DB: traced.db, AI: mockAi }),
    );
    assert.equal(revertedHitRes.status, 200);
    const revertedHit = (await revertedHitRes.json()) as {
      cached: boolean;
      translatedContent: string;
    };
    assert.equal(revertedHit.cached, true);
    assert.match(revertedHit.translatedContent, /正在构建/);
    assert.equal(aiCalls, 0);
    // 1 session + 1 merged lookup + 1 exact content_hash fallback
    assert.equal(traced.roundTrips, 3);

    //    (b) Edit post to brand-new V3 content -> mismatch fallback misses and invokes AI
    await db
      .prepare('UPDATE posts SET content = ?, updated_at = ? WHERE id = ?')
      .bind(
        'Fresh third revision with #WorkersD1',
        '2026-06-15T13:00:00.000Z',
        publicPostId,
      )
      .run();

    traced.reset();
    const editedMissRes = await app.fetch(
      new Request(`http://localhost/api/posts/${publicPostId}/translate`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: `${USER_SESSION_COOKIE}=${followerToken}`,
        },
        body: JSON.stringify({ targetLang: 'zh' }),
      }),
      makeEnv({ DB: traced.db, AI: mockAi }),
    );
    assert.equal(editedMissRes.status, 200);
    const editedMiss = (await editedMissRes.json()) as {
      cached: boolean;
      translatedContent: string;
    };
    assert.equal(editedMiss.cached, false);
    assert.match(editedMiss.translatedContent, /#WorkersD1/);
    assert.equal(aiCalls, 1);

    // 9. Cold cache miss for a never-translated targetLang skips redundant post_translations SELECT
    traced.reset();
    const coldMissRes = await app.fetch(
      new Request(`http://localhost/api/posts/${publicPostId}/translate`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: `${USER_SESSION_COOKIE}=${followerToken}`,
        },
        body: JSON.stringify({ targetLang: 'ja' }),
      }),
      makeEnv({ DB: traced.db, AI: mockAi }),
    );
    assert.equal(coldMissRes.status, 200);
    const coldMiss = (await coldMissRes.json()) as {
      cached: boolean;
      targetLang: string;
    };
    assert.equal(coldMiss.cached, false);
    assert.equal(coldMiss.targetLang, 'ja');
    assert.equal(aiCalls, 2);
    // Must not execute a standalone SELECT ... FROM post_translations when preloadedCache is null
    assert.equal(
      traced.queries.some((sql) =>
        /SELECT\s+source_lang,\s*target_lang,\s*translated_content/i.test(sql),
      ),
      false,
    );

    // Follow-up request for 'ja' hits cache in 2 D1 round-trips
    traced.reset();
    const warmJaHitRes = await app.fetch(
      new Request(`http://localhost/api/posts/${publicPostId}/translate`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: `${USER_SESSION_COOKIE}=${followerToken}`,
        },
        body: JSON.stringify({ targetLang: 'ja' }),
      }),
      makeEnv({ DB: traced.db, AI: mockAi }),
    );
    assert.equal(warmJaHitRes.status, 200);
    const warmJaHit = (await warmJaHitRes.json()) as { cached: boolean };
    assert.equal(warmJaHit.cached, true);
    assert.equal(aiCalls, 2);
    assert.equal(traced.roundTrips, 2);
  });
});
