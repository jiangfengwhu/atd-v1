import assert from 'node:assert/strict';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import type { D1Database } from '@cloudflare/workers-types';
import { Hono } from 'hono';
import { getPlatformProxy } from 'wrangler';
import {
  normalizeLanguageCode,
  parsePreferredLanguagesJson,
  sanitizePostLanguage,
  sanitizePreferredLanguages,
} from '../shared/languages';
import { USER_SESSION_COOKIE } from '../src/lib/cookies';
import { sha256Hex } from '../src/lib/crypto';
import { publishScheduledPostRecord } from '../src/lib/scheduled-posts';
import { parsePostSearchQuery } from '../src/lib/search-query';
import { authRoutes } from '../src/routes/auth';
import { postRoutes } from '../src/routes/posts';
import { scheduledPostRoutes } from '../src/routes/scheduled-posts';
import { userRoutes } from '../src/routes/users';
import type { AppEnv } from '../src/types';

const app = new Hono<AppEnv>();
app.route('/api/auth', authRoutes);
app.route('/api/users', userRoutes);
app.route('/api/posts', postRoutes);
app.route('/api/scheduled-posts', scheduledPostRoutes);

describe('shared/languages helpers & search-query lang: operator', () => {
  it('normalizes BCP-47 region tags and rejects unsupported codes', () => {
    assert.equal(normalizeLanguageCode('zh-CN'), 'zh');
    assert.equal(normalizeLanguageCode('EN_us'), 'en');
    assert.equal(normalizeLanguageCode('ja-JP'), 'ja');
    assert.equal(normalizeLanguageCode(''), null);
    assert.equal(normalizeLanguageCode('xx-INVALID'), null);

    assert.deepEqual(sanitizePostLanguage(undefined), {
      ok: true,
      value: null,
    });
    assert.deepEqual(sanitizePostLanguage('fr-FR'), {
      ok: true,
      value: 'fr',
    });
    const badPostLang = sanitizePostLanguage('klingon');
    assert.equal(badPostLang.ok, false);

    assert.deepEqual(sanitizePreferredLanguages(['en-US', 'ZH', 'en']), {
      ok: true,
      value: ['en', 'zh'],
    });
    assert.equal(sanitizePreferredLanguages(['en', 'invalid_code']).ok, false);
    assert.deepEqual(parsePreferredLanguagesJson('["ja","ZH","bad","ja"]'), [
      'ja',
      'zh',
    ]);
  });

  it('parses lang query param and lang: operator with deduplication and validation', () => {
    const parsed = parsePostSearchQuery({
      q: 'Cloudflare lang:EN,zh-CN lang:en',
      lang: 'ja',
    });
    assert.equal(parsed.ok, true);
    if (!parsed.ok) return;
    assert.deepEqual(parsed.keywords, ['Cloudflare']);
    assert.deepEqual(parsed.languages, ['ja', 'en', 'zh']);
    assert.equal(parsed.ignorePreferredLanguages, false);
    assert.equal(parsed.hasFilters, true);

    const langAllParam = parsePostSearchQuery({ lang: 'ALL' });
    assert.equal(langAllParam.ok, true);
    if (!langAllParam.ok) return;
    assert.deepEqual(langAllParam.languages, []);
    assert.equal(langAllParam.ignorePreferredLanguages, true);
    assert.equal(langAllParam.hasFilters, false);

    const langAllOp = parsePostSearchQuery({ q: 'lang:All' });
    assert.equal(langAllOp.ok, true);
    if (!langAllOp.ok) return;
    assert.deepEqual(langAllOp.keywords, []);
    assert.deepEqual(langAllOp.languages, []);
    assert.equal(langAllOp.ignorePreferredLanguages, true);
    assert.equal(langAllOp.hasFilters, false);

    const langAllWithKeyword = parsePostSearchQuery({
      q: 'Cloudflare lang:all',
    });
    assert.equal(langAllWithKeyword.ok, true);
    if (!langAllWithKeyword.ok) return;
    assert.deepEqual(langAllWithKeyword.keywords, ['Cloudflare']);
    assert.deepEqual(langAllWithKeyword.languages, []);
    assert.equal(langAllWithKeyword.ignorePreferredLanguages, true);
    assert.equal(langAllWithKeyword.hasFilters, true);

    const invalid = parsePostSearchQuery({ q: 'lang:zz' });
    assert.equal(invalid.ok, false);
    if (!invalid.ok) {
      assert.match(invalid.error, /不支持的语言代码/);
    }

    const invalidParam = parsePostSearchQuery({ lang: 'notvalid' });
    assert.equal(invalidParam.ok, false);
  });
});

describe('Post language, preferences & feed filtering integration (D1)', () => {
  let proxy: Awaited<ReturnType<typeof getPlatformProxy<{ DB: D1Database }>>>;
  let db: D1Database;
  const runId = `lang_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

  const authorId = `${runId}_author`;
  const readerId = `${runId}_reader`;
  const authorToken = `${runId}_author_tok`;
  const readerToken = `${runId}_reader_tok`;
  const authorCookie = `${USER_SESSION_COOKIE}=${authorToken}`;
  const readerCookie = `${USER_SESSION_COOKIE}=${readerToken}`;

  const createdPostIds: string[] = [];
  const createdScheduledIds: string[] = [];
  const listId = `${runId}_list`;
  const topicTag = `langtopic${runId.slice(-6)}`;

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
    const authorHash = await sha256Hex(authorToken);
    const readerHash = await sha256Hex(readerToken);

    await db.batch([
      db
        .prepare(
          `INSERT INTO users (id, email, nickname, nickname_lower, avatar_seed, status, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, 'active', ?, ?)`,
        )
        .bind(
          authorId,
          `${authorId}@example.com`,
          `LangAuthor_${runId.slice(-4)}`,
          `langauthor_${runId.slice(-4)}`.toLowerCase(),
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
          readerId,
          `${readerId}@example.com`,
          `LangReader_${runId.slice(-4)}`,
          `langreader_${runId.slice(-4)}`.toLowerCase(),
          'seed_r',
          now,
          now,
        ),
      db
        .prepare(
          `INSERT INTO sessions (id, user_id, token_hash, device_label, client_type, last_active_at, expires_at, created_at)
           VALUES (?, ?, ?, 'Test Device', 'desktop', ?, ?, ?)`,
        )
        .bind(`${runId}_sess_a`, authorId, authorHash, now, expiresAt, now),
      db
        .prepare(
          `INSERT INTO sessions (id, user_id, token_hash, device_label, client_type, last_active_at, expires_at, created_at)
           VALUES (?, ?, ?, 'Test Device', 'desktop', ?, ?, ?)`,
        )
        .bind(`${runId}_sess_r`, readerId, readerHash, now, expiresAt, now),
      db
        .prepare(
          `INSERT INTO user_follows (follower_id, following_id, created_at) VALUES (?, ?, ?)`,
        )
        .bind(readerId, authorId, now),
    ]);
  });

  after(async () => {
    try {
      const statements = [
        db
          .prepare('DELETE FROM user_list_members WHERE list_id = ?')
          .bind(listId),
        db.prepare('DELETE FROM user_lists WHERE id = ?').bind(listId),
        db
          .prepare('DELETE FROM post_bookmarks WHERE user_id IN (?, ?)')
          .bind(authorId, readerId),
        db
          .prepare('DELETE FROM user_follows WHERE follower_id = ?')
          .bind(readerId),
        db
          .prepare('DELETE FROM scheduled_posts WHERE author_id IN (?, ?)')
          .bind(authorId, readerId),
        db
          .prepare('DELETE FROM post_edit_history WHERE editor_id IN (?, ?)')
          .bind(authorId, readerId),
        db
          .prepare('DELETE FROM posts WHERE author_id IN (?, ?)')
          .bind(authorId, readerId),
        db
          .prepare('DELETE FROM sessions WHERE user_id IN (?, ?)')
          .bind(authorId, readerId),
        db
          .prepare('DELETE FROM users WHERE id IN (?, ?)')
          .bind(authorId, readerId),
      ];
      await db.batch(statements);
    } finally {
      await proxy.dispose();
    }
  });

  it('creates, edits, and threads posts with normalized language and validates invalid codes', async () => {
    // Invalid language rejected
    const badRes = await app.request(
      'http://localhost/api/posts',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: authorCookie },
        body: JSON.stringify({
          content: `bad lang post ${runId}`,
          language: 'invalid_lang',
        }),
      },
      { DB: db },
    );
    assert.equal(badRes.status, 400);

    // Create EN post
    const enRes = await app.request(
      'http://localhost/api/posts',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: authorCookie },
        body: JSON.stringify({
          content: `Hello English world ${runId}`,
          language: 'en-US',
        }),
      },
      { DB: db },
    );
    assert.equal(enRes.status, 201);
    const enBody = (await enRes.json()) as {
      post: { id: string; language: string | null };
    };
    assert.equal(enBody.post.language, 'en');
    createdPostIds.push(enBody.post.id);

    // Create JA post (with a hashtag so we can also test topic page recall)
    const jaRes = await app.request(
      'http://localhost/api/posts',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: authorCookie },
        body: JSON.stringify({
          content: `こんにちは日本語 #${topicTag} ${runId}`,
          language: 'ja',
        }),
      },
      { DB: db },
    );
    assert.equal(jaRes.status, 201);
    const jaBody = (await jaRes.json()) as {
      post: { id: string; language: string | null };
    };
    assert.equal(jaBody.post.language, 'ja');
    createdPostIds.push(jaBody.post.id);

    // Create legacy untagged (null) post
    const nullRes = await app.request(
      'http://localhost/api/posts',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: authorCookie },
        body: JSON.stringify({
          content: `Untagged legacy post ${runId}`,
        }),
      },
      { DB: db },
    );
    assert.equal(nullRes.status, 201);
    const nullBody = (await nullRes.json()) as {
      post: { id: string; language: string | null };
    };
    assert.equal(nullBody.post.language, null);
    createdPostIds.push(nullBody.post.id);

    // PATCH language-only update should not create edit history
    const patchRes = await app.request(
      `http://localhost/api/posts/${enBody.post.id}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Cookie: authorCookie },
        body: JSON.stringify({
          content: `Hello English world ${runId}`,
          language: 'fr',
        }),
      },
      { DB: db },
    );
    assert.equal(patchRes.status, 200);
    const patchBody = (await patchRes.json()) as {
      post: { id: string; language: string | null; editedAt: string | null };
    };
    assert.equal(patchBody.post.language, 'fr');
    assert.equal(patchBody.post.editedAt, null);

    // Restore back to 'en' for subsequent filter tests
    const restoreRes = await app.request(
      `http://localhost/api/posts/${enBody.post.id}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Cookie: authorCookie },
        body: JSON.stringify({
          content: `Hello English world ${runId}`,
          language: 'en',
        }),
      },
      { DB: db },
    );
    assert.equal(restoreRes.status, 200);

    // Thread creation with top-level default language + per-item override
    const threadRes = await app.request(
      'http://localhost/api/posts/threads',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: authorCookie },
        body: JSON.stringify({
          language: 'de',
          posts: [
            { content: `Thread root German ${runId}` },
            { content: `Thread child Spanish ${runId}`, language: 'es' },
          ],
        }),
      },
      { DB: db },
    );
    assert.equal(threadRes.status, 201);
    const threadBody = (await threadRes.json()) as {
      post: { id: string; language: string | null };
      posts: Array<{ id: string; language: string | null }>;
    };
    assert.equal(threadBody.posts.length, 2);
    assert.equal(threadBody.posts[0].language, 'de');
    assert.equal(threadBody.posts[1].language, 'es');
    createdPostIds.push(...threadBody.posts.map((p) => p.id));
  });

  it('persists language on scheduled posts and carries it through publishScheduledPostRecord', async () => {
    const scheduledAt = new Date(Date.now() + 2 * 3600_000).toISOString();
    const createRes = await app.request(
      'http://localhost/api/scheduled-posts',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: authorCookie },
        body: JSON.stringify({
          content: `Scheduled Korean post ${runId}`,
          scheduledAt,
          language: 'ko-KR',
        }),
      },
      { DB: db },
    );
    assert.equal(createRes.status, 201);
    const created = (await createRes.json()) as {
      scheduledPost: { id: string; language: string | null };
    };
    assert.equal(created.scheduledPost.language, 'ko');
    createdScheduledIds.push(created.scheduledPost.id);

    // Update scheduled post language to 'zh'
    const patchRes = await app.request(
      `http://localhost/api/scheduled-posts/${created.scheduledPost.id}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Cookie: authorCookie },
        body: JSON.stringify({ language: 'zh' }),
      },
      { DB: db },
    );
    assert.equal(patchRes.status, 200);
    const patched = (await patchRes.json()) as {
      scheduledPost: { id: string; language: string | null };
    };
    assert.equal(patched.scheduledPost.language, 'zh');

    // Publish scheduled post and verify language on posts table
    const row = await db
      .prepare('SELECT * FROM scheduled_posts WHERE id = ?')
      .bind(created.scheduledPost.id)
      .first();
    assert.ok(row);
    const publishResult = await publishScheduledPostRecord(
      { DB: db } as never,
      row as never,
      { nowIso: new Date().toISOString() },
    );
    assert.equal(publishResult.status, 'published');
    if (publishResult.status === 'published') {
      createdPostIds.push(publishResult.postId);
      const publishedRow = await db
        .prepare('SELECT language FROM posts WHERE id = ?')
        .bind(publishResult.postId)
        .first<{ language: string | null }>();
      assert.equal(publishedRow?.language, 'zh');
    }
  });

  it('updates language preferences, projects them in /api/auth/me, and filters timelines', async () => {
    // 1. Reject unauthenticated
    const unauthRes = await app.request(
      'http://localhost/api/users/me/language-preferences',
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ preferredLanguages: ['en'] }),
      },
      { DB: db },
    );
    assert.equal(unauthRes.status, 401);

    // 2. Reject invalid preferred language
    const badPrefRes = await app.request(
      'http://localhost/api/users/me/language-preferences',
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Cookie: readerCookie },
        body: JSON.stringify({ preferredLanguages: ['en', 'zz'] }),
      },
      { DB: db },
    );
    assert.equal(badPrefRes.status, 400);

    // 3. Save preferredLanguages=['en'] & defaultPostLanguage='zh'
    const saveRes = await app.request(
      'http://localhost/api/users/me/language-preferences',
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Cookie: readerCookie },
        body: JSON.stringify({
          preferredLanguages: ['EN-us', 'en'],
          defaultPostLanguage: 'zh-CN',
        }),
      },
      { DB: db },
    );
    assert.equal(saveRes.status, 200);
    const saveBody = (await saveRes.json()) as {
      preferredLanguages: string[];
      defaultPostLanguage: string | null;
    };
    assert.deepEqual(saveBody.preferredLanguages, ['en']);
    assert.equal(saveBody.defaultPostLanguage, 'zh');

    // 4. Verify GET /api/auth/me projects updated preferences
    const meRes = await app.request(
      'http://localhost/api/auth/me',
      { headers: { Cookie: readerCookie } },
      { DB: db },
    );
    assert.equal(meRes.status, 200);
    const meBody = (await meRes.json()) as {
      user: {
        preferredLanguages: string[];
        defaultPostLanguage: string | null;
      };
    };
    assert.deepEqual(meBody.user.preferredLanguages, ['en']);
    assert.equal(meBody.user.defaultPostLanguage, 'zh');

    // 5. Unfiltered home timeline (preferredLanguages=['en']) includes 'en' and NULL, excludes 'ja'/'de'/'zh'
    const homeFeedRes = await app.request(
      'http://localhost/api/posts?sort=latest&limit=50',
      { headers: { Cookie: readerCookie } },
      { DB: db },
    );
    assert.equal(homeFeedRes.status, 200);
    const homeFeedBody = (await homeFeedRes.json()) as {
      posts: Array<{ id: string; content: string; language?: string | null }>;
    };
    const homeRunPosts = homeFeedBody.posts.filter((p) =>
      p.content.includes(runId),
    );
    assert.ok(
      homeRunPosts.some((p) => p.language === 'en'),
      'unfiltered home feed should include preferred en post',
    );
    assert.ok(
      homeRunPosts.some((p) => (p.language ?? null) === null),
      'unfiltered home feed should preserve legacy untagged NULL post',
    );
    assert.ok(
      !homeRunPosts.some((p) => p.language === 'ja'),
      'unfiltered home feed should filter out non-preferred ja post',
    );
    assert.ok(
      !homeRunPosts.some((p) => p.language === 'de'),
      'unfiltered home feed should filter out non-preferred de post',
    );

    // 5b. Unfiltered home timeline with lang=all or q=lang:ALL bypasses preferredLanguages
    const homeAllParamRes = await app.request(
      'http://localhost/api/posts?sort=latest&lang=all&limit=50',
      { headers: { Cookie: readerCookie } },
      { DB: db },
    );
    assert.equal(homeAllParamRes.status, 200);
    const homeAllParamBody = (await homeAllParamRes.json()) as {
      posts: Array<{ id: string; content: string; language?: string | null }>;
    };
    const homeAllParamRunPosts = homeAllParamBody.posts.filter((p) =>
      p.content.includes(runId),
    );
    assert.ok(
      homeAllParamRunPosts.some((p) => p.language === 'ja'),
      'lang=all should include non-preferred ja post on home timeline',
    );
    assert.ok(
      homeAllParamRunPosts.some((p) => p.language === 'de'),
      'lang=all should include non-preferred de post on home timeline',
    );

    const homeAllOpRes = await app.request(
      `http://localhost/api/posts?sort=latest&q=${encodeURIComponent('lang:ALL')}&limit=50`,
      { headers: { Cookie: readerCookie } },
      { DB: db },
    );
    assert.equal(homeAllOpRes.status, 200);
    const homeAllOpBody = (await homeAllOpRes.json()) as {
      posts: Array<{ id: string; content: string; language?: string | null }>;
    };
    assert.ok(
      homeAllOpBody.posts.some(
        (p) => p.content.includes(runId) && p.language === 'ja',
      ),
      'q=lang:ALL should bypass preferredLanguages on home timeline',
    );

    // 5c. Keyword search skips preferredLanguages by default and recalls ja/de/en/null
    const keywordSearchRes = await app.request(
      `http://localhost/api/posts?q=${encodeURIComponent(runId)}&limit=20`,
      { headers: { Cookie: readerCookie } },
      { DB: db },
    );
    assert.equal(keywordSearchRes.status, 200);
    const keywordSearchBody = (await keywordSearchRes.json()) as {
      posts: Array<{ id: string; content: string; language?: string | null }>;
    };
    const keywordLangs = keywordSearchBody.posts.map((p) => p.language ?? null);
    assert.ok(keywordLangs.includes('en'), 'search should include en post');
    assert.ok(keywordLangs.includes('ja'), 'search should include ja post');
    assert.ok(keywordLangs.includes('de'), 'search should include de post');
    assert.ok(keywordLangs.includes(null), 'search should include null post');

    // 5d. Topic page (?tag=...) skips preferredLanguages by default
    const topicRes = await app.request(
      `http://localhost/api/posts?tag=${encodeURIComponent(topicTag)}&limit=20`,
      { headers: { Cookie: readerCookie } },
      { DB: db },
    );
    assert.equal(topicRes.status, 200);
    const topicBody = (await topicRes.json()) as {
      posts: Array<{ id: string; content: string; language?: string | null }>;
    };
    assert.ok(
      topicBody.posts.some((p) => p.language === 'ja'),
      'topic feed should include non-preferred ja post by default',
    );

    // 5e. Author filter, date filter, bookmark filter, and private list all skip preferredLanguages
    const authorFilterRes = await app.request(
      `http://localhost/api/posts?author=${encodeURIComponent(authorId)}&limit=20`,
      { headers: { Cookie: readerCookie } },
      { DB: db },
    );
    assert.equal(authorFilterRes.status, 200);
    const authorFilterBody = (await authorFilterRes.json()) as {
      posts: Array<{ id: string; language?: string | null }>;
    };
    assert.ok(
      authorFilterBody.posts.some((p) => p.language === 'ja'),
      'author filter should include non-preferred ja post',
    );

    const sinceFilterRes = await app.request(
      'http://localhost/api/posts?since=2020-01-01&limit=50',
      { headers: { Cookie: readerCookie } },
      { DB: db },
    );
    assert.equal(sinceFilterRes.status, 200);
    const sinceFilterBody = (await sinceFilterRes.json()) as {
      posts: Array<{ id: string; content: string; language?: string | null }>;
    };
    assert.ok(
      sinceFilterBody.posts.some(
        (p) => p.content.includes(runId) && p.language === 'ja',
      ),
      'date filter should include non-preferred ja post',
    );

    const jaPostId = createdPostIds[1];
    const nowIso = new Date().toISOString();
    await db.batch([
      db
        .prepare(
          'INSERT INTO post_bookmarks (user_id, post_id, created_at) VALUES (?, ?, ?)',
        )
        .bind(readerId, jaPostId, nowIso),
      db
        .prepare(
          `INSERT INTO user_lists (id, owner_id, name, description, created_at, updated_at)
           VALUES (?, ?, 'Lang Test List', '', ?, ?)`,
        )
        .bind(listId, readerId, nowIso, nowIso),
      db
        .prepare(
          `INSERT INTO user_list_members (list_id, member_user_id, added_at)
           VALUES (?, ?, ?)`,
        )
        .bind(listId, authorId, nowIso),
    ]);

    const bookmarkFilterRes = await app.request(
      `http://localhost/api/posts?q=${encodeURIComponent('in:bookmarks')}&limit=20`,
      { headers: { Cookie: readerCookie } },
      { DB: db },
    );
    assert.equal(bookmarkFilterRes.status, 200);
    const bookmarkFilterBody = (await bookmarkFilterRes.json()) as {
      posts: Array<{ id: string; language?: string | null }>;
    };
    assert.ok(
      bookmarkFilterBody.posts.some((p) => p.id === jaPostId),
      'in:bookmarks filter should include non-preferred ja post',
    );

    const listFeedRes = await app.request(
      `http://localhost/api/posts?listId=${encodeURIComponent(listId)}&limit=20`,
      { headers: { Cookie: readerCookie } },
      { DB: db },
    );
    assert.equal(listFeedRes.status, 200);
    const listFeedBody = (await listFeedRes.json()) as {
      posts: Array<{ id: string; language?: string | null }>;
    };
    assert.ok(
      listFeedBody.posts.some((p) => p.language === 'ja'),
      'private list feed should include non-preferred ja post',
    );

    // 6. Explicit lang=ja overrides default behavior and returns ONLY 'ja'
    const explicitRes = await app.request(
      `http://localhost/api/posts?q=${encodeURIComponent(runId)}&lang=ja&limit=20`,
      { headers: { Cookie: readerCookie } },
      { DB: db },
    );
    assert.equal(explicitRes.status, 200);
    const explicitBody = (await explicitRes.json()) as {
      posts: Array<{ id: string; language: string | null }>;
    };
    assert.equal(explicitBody.posts.length, 1);
    assert.equal(explicitBody.posts[0].language, 'ja');

    // 7. Search operator q="lang:de <runId>" returns ONLY 'de'
    const opRes = await app.request(
      `http://localhost/api/posts?q=${encodeURIComponent(`lang:de ${runId}`)}&limit=20`,
      {},
      { DB: db },
    );
    assert.equal(opRes.status, 200);
    const opBody = (await opRes.json()) as {
      posts: Array<{ id: string; language: string | null }>;
    };
    assert.equal(opBody.posts.length, 1);
    assert.equal(opBody.posts[0].language, 'de');

    // 8. Following feed also respects preferredLanguages when unfiltered, and lang=all bypasses it
    const followingRes = await app.request(
      'http://localhost/api/posts?sort=following&limit=20',
      { headers: { Cookie: readerCookie } },
      { DB: db },
    );
    assert.equal(followingRes.status, 200);
    const followingBody = (await followingRes.json()) as {
      posts: Array<{ id: string; content: string; language?: string | null }>;
    };
    const followingRunPosts = followingBody.posts.filter((p) =>
      p.content.includes(runId),
    );
    assert.ok(
      followingRunPosts.some((p) => p.language === 'en'),
      'following feed should include en post',
    );
    assert.ok(
      followingRunPosts.some((p) => (p.language ?? null) === null),
      'following feed should preserve legacy NULL post',
    );
    assert.ok(
      !followingRunPosts.some((p) => p.language === 'ja'),
      'following feed should filter out ja post',
    );

    const followingAllRes = await app.request(
      'http://localhost/api/posts?sort=following&lang=all&limit=20',
      { headers: { Cookie: readerCookie } },
      { DB: db },
    );
    assert.equal(followingAllRes.status, 200);
    const followingAllBody = (await followingAllRes.json()) as {
      posts: Array<{ id: string; content: string; language?: string | null }>;
    };
    assert.ok(
      followingAllBody.posts.some(
        (p) => p.content.includes(runId) && p.language === 'ja',
      ),
      'following feed with lang=all should include non-preferred ja post',
    );

    // 9. Invalid lang query param returns 400
    const invalidQueryRes = await app.request(
      'http://localhost/api/posts?lang=notalanguage',
      {},
      { DB: db },
    );
    assert.equal(invalidQueryRes.status, 400);
  });
});
