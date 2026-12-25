import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import type {
  D1Database,
  D1PreparedStatement,
} from '@cloudflare/workers-types';
import { Hono } from 'hono';
import { getPlatformProxy } from 'wrangler';
import {
  buildPostSelectQuery,
  buildQuotedPostsStatementsForIds,
  buildUnavailableQuotedPost,
  hydratePosts,
  LIST_POST_CONTENT_MAX_CHARS,
  LIST_POST_CONTENT_SQL_PREFIX_CHARS,
  LIST_QUOTED_POST_CONTENT_MAX_CHARS,
  type PostRow,
  type QuotedPostRow,
  serializePost,
  serializeQuotedPost,
  truncatePostContentForList,
} from '../src/lib/posts-query';
import { postRoutes } from '../src/routes/posts';
import { userRoutes } from '../src/routes/users';

function createTestApp() {
  const app = new Hono<{ Bindings: { DB: D1Database } }>();
  app.route('/api/posts', postRoutes);
  app.route('/api/users', userRoutes);
  return app;
}

async function sha256Hex(input: string): Promise<string> {
  const buf = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(input),
  );
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function wrapDbWithSqlCapture(db: D1Database): {
  wrappedDb: D1Database;
  capturedSql: string[];
} {
  const capturedSql: string[] = [];
  const wrappedDb = new Proxy(db, {
    get(target, prop, receiver) {
      if (prop === 'prepare') {
        return (query: string) => {
          capturedSql.push(query);
          return target.prepare(query);
        };
      }
      const value = Reflect.get(target, prop, receiver);
      return typeof value === 'function' ? value.bind(target) : value;
    },
  });
  return { wrappedDb, capturedSql };
}

describe('list query SQL prefix truncation & bounded-window regex trimming', () => {
  it('buildPostSelectQuery projects SUBSTR prefix and content_pre_truncated only in list contentMode', () => {
    const fullSql = buildPostSelectQuery({
      includeViewerState: false,
      whereClause: 'WHERE p.id = ?',
    });
    assert.match(fullSql, /SELECT p\.id, p\.author_id, p\.content,/);
    assert.doesNotMatch(fullSql, /SUBSTR\(p\.content/);
    assert.doesNotMatch(fullSql, /content_pre_truncated/);

    const listSql = buildPostSelectQuery({
      includeViewerState: true,
      contentMode: 'list',
      whereClause: 'WHERE p.id = ?',
    });
    assert.match(
      listSql,
      new RegExp(
        `SUBSTR\\(p\\.content, 1, ${LIST_POST_CONTENT_SQL_PREFIX_CHARS}\\) AS content`,
      ),
    );
    assert.match(
      listSql,
      new RegExp(
        `CASE WHEN LENGTH\\(p\\.content\\) > ${LIST_POST_CONTENT_SQL_PREFIX_CHARS} THEN 1 ELSE 0 END AS content_pre_truncated`,
      ),
    );

    const customAliasSql = buildPostSelectQuery({
      includeViewerState: false,
      postAlias: 'posts_alias',
      contentMode: 'list',
    });
    assert.match(
      customAliasSql,
      new RegExp(
        `SUBSTR\\(posts_alias\\.content, 1, ${LIST_POST_CONTENT_SQL_PREFIX_CHARS}\\) AS content`,
      ),
    );
    assert.match(
      customAliasSql,
      new RegExp(
        `LENGTH\\(posts_alias\\.content\\) > ${LIST_POST_CONTENT_SQL_PREFIX_CHARS}`,
      ),
    );
  });

  it('buildQuotedPostsStatementsForIds projects lean SUBSTR columns in list mode while keeping visibility for permission checks', () => {
    const capturedSql: string[] = [];
    const mockDb = {
      prepare(sql: string) {
        capturedSql.push(sql);
        return {
          bind(..._args: unknown[]) {
            return { sql } as unknown as D1PreparedStatement;
          },
        };
      },
    } as unknown as D1Database;

    buildQuotedPostsStatementsForIds(mockDb, ['q1', 'q2'], { mode: 'list' });
    assert.equal(capturedSql.length, 1);
    assert.match(
      capturedSql[0],
      new RegExp(
        `SUBSTR\\(p\\.content, 1, ${LIST_QUOTED_POST_CONTENT_MAX_CHARS}\\) AS content`,
      ),
    );
    assert.match(capturedSql[0], /p\.visibility/);
    assert.doesNotMatch(capturedSql[0], /p\.tags_json/);
    assert.doesNotMatch(capturedSql[0], /p\.edited_at/);
    assert.doesNotMatch(capturedSql[0], /p\.quote_policy/);

    capturedSql.length = 0;
    buildQuotedPostsStatementsForIds(mockDb, ['q1'], { mode: 'full' });
    assert.equal(capturedSql.length, 1);
    assert.match(capturedSql[0], /p\.content,/);
    assert.match(capturedSql[0], /p\.tags_json/);
    assert.match(capturedSql[0], /p\.edited_at/);
  });

  it('serializeQuotedPost & buildUnavailableQuotedPost omit tags, visibility, editedAt in list mode and safely cap content', () => {
    const emojiTail = '😀'.repeat(150); // 300 UTF-16 code units, surrogate pairs across index 240
    const row: QuotedPostRow = {
      id: 'q-list-1',
      author_id: 'u-1',
      content: `${'a'.repeat(239)}${emojiTail}`,
      image_url: '/api/uploads/q1.webp',
      images_json: JSON.stringify([
        { url: '/api/uploads/q1.webp', alt: '引用配图' },
      ]),
      tags_json: '["性能","前端"]',
      content_warning: '剧透',
      is_sensitive: 1,
      visibility: 'followers',
      created_at: '2026-12-25T00:00:00.000Z',
      edited_at: '2026-12-25T01:00:00.000Z',
      author_nickname: 'Alice',
      author_avatar_seed: 'seed-a',
      author_avatar_url: '',
      author_is_official: 0,
    };

    const listQuoted = serializeQuotedPost(row, { mode: 'list' });
    assert.equal(
      listQuoted.content.length <= LIST_QUOTED_POST_CONTENT_MAX_CHARS,
      true,
    );
    const lastCode = listQuoted.content.charCodeAt(
      listQuoted.content.length - 1,
    );
    assert.equal(
      lastCode >= 0xd800 && lastCode <= 0xdbff,
      false,
      'must not leave a dangling high surrogate',
    );
    assert.equal('tags' in listQuoted, false);
    assert.equal('visibility' in listQuoted, false);
    assert.equal('editedAt' in listQuoted, false);
    assert.equal(listQuoted.contentWarning, '剧透');
    assert.equal(listQuoted.isSensitive, true);
    assert.equal(listQuoted.images.length, 1);
    assert.equal(listQuoted.createdAt, '2026-12-25T00:00:00.000Z');

    const fullQuoted = serializeQuotedPost(row, { mode: 'full' });
    assert.deepEqual(fullQuoted.tags, ['性能', '前端']);
    assert.equal(fullQuoted.visibility, 'followers');
    assert.equal(fullQuoted.editedAt, '2026-12-25T01:00:00.000Z');
    assert.equal(fullQuoted.content.length, row.content.length);

    const listDetached = buildUnavailableQuotedPost('q-det', {
      detached: true,
      mode: 'list',
    });
    assert.equal(listDetached.unavailable, true);
    assert.equal(listDetached.detached, true);
    assert.equal('tags' in listDetached, false);
    assert.equal('visibility' in listDetached, false);
    assert.equal('editedAt' in listDetached, false);
  });

  it('truncatePostContentForList preserves 5000-char boundary tokens, honors preTruncated, and stays constant-time at 10x length', () => {
    const tail = ' 后续长文补充说明。'.repeat(500); // ~4500 chars

    // 1. URL straddling chars 295-340
    const urlPrefix = 'a'.repeat(294);
    const urlContent = `${urlPrefix} https://example.com/articles/deep-dive-2026-perf${tail}`;
    const urlRes = truncatePostContentForList(urlContent, 300);
    assert.equal(urlRes.truncated, true);
    assert.equal(urlRes.content, urlPrefix);
    assert.equal(urlRes.content.includes('https://'), false);

    // 2. Hashtag straddling chars 295-340
    const tagPrefix = 'a'.repeat(294);
    const tagContent = `${tagPrefix} #CloudflareWorkersPerf2026${tail}`;
    const tagRes = truncatePostContentForList(tagContent, 300);
    assert.equal(tagRes.truncated, true);
    assert.equal(tagRes.content, tagPrefix);
    assert.equal(tagRes.content.includes('#Cloud'), false);

    // 3. Mention straddling chars 295-340
    const mentionPrefix = 'a'.repeat(295);
    const mentionContent = `${mentionPrefix} @Alice_Cloudflare_Dev${tail}`;
    const mentionRes = truncatePostContentForList(mentionContent, 300);
    assert.equal(mentionRes.truncated, true);
    assert.equal(mentionRes.content, mentionPrefix);
    assert.equal(mentionRes.content.includes('@Ali'), false);

    // 4. Emoji ZWJ straddling chars 295-306
    const familyEmoji = '👨‍👩‍👧‍👦';
    const emojiPrefix = 'a'.repeat(295);
    const emojiContent = `${emojiPrefix}${familyEmoji}${tail}`;
    const emojiRes = truncatePostContentForList(emojiContent, 300);
    assert.equal(emojiRes.truncated, true);
    assert.equal(emojiRes.content, emojiPrefix);
    assert.equal(emojiRes.content.includes('\uFFFD'), false);

    // 5. preTruncated flag ensures truncated: true even when content fits within maxChars
    const preTruncRes = truncatePostContentForList('a'.repeat(200), 300, {
      preTruncated: true,
    });
    assert.deepEqual(preTruncRes, {
      content: 'a'.repeat(200),
      truncated: true,
    });

    // 6. Constant-time check: 5,000 chars vs 50,000 chars (10x) with no tokens
    const text5k = '普通正文内容测试性能表现。'.repeat(400); // ~5,200 chars
    const text50k = text5k.repeat(10); // ~52,000 chars
    const iterations = 200;

    // Warm up JIT
    for (let i = 0; i < 20; i += 1) {
      truncatePostContentForList(text5k, 300);
      truncatePostContentForList(text50k, 300);
    }

    const t1Start = performance.now();
    for (let i = 0; i < iterations; i += 1) {
      truncatePostContentForList(text5k, 300);
    }
    const t5kMs = performance.now() - t1Start;

    const t2Start = performance.now();
    for (let i = 0; i < iterations; i += 1) {
      truncatePostContentForList(text50k, 300);
    }
    const t50kMs = performance.now() - t2Start;

    // With bounded window, 10x length should stay near constant (allow generous 3x jitter factor in CI)
    assert.ok(
      t50kMs < Math.max(t5kMs * 3.5, 15),
      `Expected constant-time truncation at 10x length: 5k=${t5kMs.toFixed(2)}ms, 50k=${t50kMs.toFixed(2)}ms`,
    );
  });

  it('serializePost mode=list restricts primaryPreviewUrl to bounded window and drops severed boundary URLs', () => {
    const baseRow: PostRow = {
      id: 'preview-bound-1',
      author_id: 'u-1',
      content: '',
      image_url: '',
      images_json: null,
      tags_json: '[]',
      likes_count: 0,
      comments_count: 0,
      created_at: '2026-12-25T00:00:00.000Z',
      author_nickname: 'Tester',
      author_avatar_seed: 'seed-1',
    };

    // URL beyond 600-char prefix window -> omitted in list mode
    const farTailUrlRow: PostRow = {
      ...baseRow,
      content: `${'x'.repeat(1200)} https://example.com/far-tail`,
    };
    const farTailSerialized = serializePost(
      farTailUrlRow,
      [],
      null,
      null,
      false,
      null,
      undefined,
      undefined,
      { mode: 'list' },
    );
    assert.equal(farTailSerialized.primaryPreviewUrl, undefined);
    assert.equal(farTailSerialized.contentTruncated, true);

    // URL severed right at the 600-char pre-truncated boundary -> omitted instead of emitting broken URL
    const severedPrefix = `${'x'.repeat(580)} https://example.com/`;
    const severedRow: PostRow = {
      ...baseRow,
      content: severedPrefix,
      content_pre_truncated: 1,
    };
    const severedSerialized = serializePost(
      severedRow,
      [],
      null,
      null,
      false,
      null,
      undefined,
      undefined,
      { mode: 'list' },
    );
    assert.equal(severedSerialized.primaryPreviewUrl, undefined);
    assert.equal(severedSerialized.contentTruncated, true);

    // Complete URL within 600-char pre-truncated prefix -> preserved
    const validPrefixRow: PostRow = {
      ...baseRow,
      content: `${'x'.repeat(400)} https://example.com/valid-preview ${'y'.repeat(150)}`,
      content_pre_truncated: 1,
    };
    const validSerialized = serializePost(
      validPrefixRow,
      [],
      null,
      null,
      false,
      null,
      undefined,
      undefined,
      { mode: 'list' },
    );
    assert.equal(
      validSerialized.primaryPreviewUrl,
      'https://example.com/valid-preview',
    );
    assert.equal(validSerialized.contentTruncated, true);
  });
});

describe('D1 integration: list SQL SUBSTR, quoted post permissions/detached, and 20-post benchmark', () => {
  let proxy: Awaited<ReturnType<typeof getPlatformProxy<{ DB: D1Database }>>>;
  let db: D1Database;
  const app = createTestApp();
  const runId = crypto.randomUUID().slice(0, 8);

  const authorId = `lp_author_${runId}`;
  const followerId = `lp_follower_${runId}`;
  const outsiderId = `lp_outsider_${runId}`;
  const followerToken = `lp_tok_f_${runId}`;
  const outsiderToken = `lp_tok_o_${runId}`;

  const createdPostIds: string[] = [];

  before(async () => {
    proxy = await getPlatformProxy<{ DB: D1Database }>({
      configPath: 'wrangler.toml',
      persist: true,
    });
    db = proxy.env.DB;

    const now = '2026-12-25T10:00:00.000Z';
    const expires = '2027-01-01T00:00:00.000Z';
    const [followerTokenHash, outsiderTokenHash] = await Promise.all([
      sha256Hex(followerToken),
      sha256Hex(outsiderToken),
    ]);

    await db.batch([
      db
        .prepare(
          `INSERT INTO users (id, email, nickname, nickname_lower, avatar_seed, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          authorId,
          `${authorId}@example.com`,
          `Author_${runId}`,
          `author_${runId}`.toLowerCase(),
          'seed-a',
          now,
          now,
        ),
      db
        .prepare(
          `INSERT INTO users (id, email, nickname, nickname_lower, avatar_seed, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          followerId,
          `${followerId}@example.com`,
          `Follower_${runId}`,
          `follower_${runId}`.toLowerCase(),
          'seed-f',
          now,
          now,
        ),
      db
        .prepare(
          `INSERT INTO users (id, email, nickname, nickname_lower, avatar_seed, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          outsiderId,
          `${outsiderId}@example.com`,
          `Outsider_${runId}`,
          `outsider_${runId}`.toLowerCase(),
          'seed-o',
          now,
          now,
        ),
      db
        .prepare(
          `INSERT INTO sessions (token_hash, user_id, expires_at, created_at, last_active_at)
           VALUES (?, ?, ?, ?, ?)`,
        )
        .bind(followerTokenHash, followerId, expires, now, now),
      db
        .prepare(
          `INSERT INTO sessions (token_hash, user_id, expires_at, created_at, last_active_at)
           VALUES (?, ?, ?, ?, ?)`,
        )
        .bind(outsiderTokenHash, outsiderId, expires, now, now),
      db
        .prepare(
          `INSERT INTO user_follows (follower_id, following_id, created_at)
           VALUES (?, ?, ?)`,
        )
        .bind(followerId, authorId, now),
    ]);

    const longBody = `${'这是一篇用于验证列表 SQL 前缀截断与有界正则扫描的长文内容。'.repeat(150)}`; // ~4350 chars
    const longQuotedBody = `${'这是被引用的超长原动态正文，用于验证列表模式下引用帖摘要截断。'.repeat(150)}`; // ~4500 chars

    // 1. Quoted posts: public, followers-only, and detached target
    const qPublicId = `lp_q_pub_${runId}`;
    const qFollowersId = `lp_q_fol_${runId}`;
    const qDetachedId = `lp_q_det_${runId}`;
    const pQuotingPublicId = `lp_p_qpub_${runId}`;
    const pQuotingFollowersId = `lp_p_qfol_${runId}`;
    const pQuotingDetachedId = `lp_p_qdet_${runId}`;

    createdPostIds.push(
      qPublicId,
      qFollowersId,
      qDetachedId,
      pQuotingPublicId,
      pQuotingFollowersId,
      pQuotingDetachedId,
    );

    const insertPost = (
      id: string,
      content: string,
      opts?: {
        visibility?: string;
        quotedPostId?: string | null;
        tagsJson?: string;
        createdAt?: string;
        editedAt?: string | null;
        imageUrl?: string;
      },
    ) =>
      db
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, tags_json, visibility, quoted_post_id, likes_count, comments_count, created_at, updated_at, edited_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, 0, 0, ?, ?, ?)`,
        )
        .bind(
          id,
          authorId,
          content,
          opts?.imageUrl ?? '',
          opts?.tagsJson ?? '["测试","性能"]',
          opts?.visibility ?? 'public',
          opts?.quotedPostId ?? null,
          opts?.createdAt ?? '2026-12-25T10:01:00.000Z',
          opts?.createdAt ?? '2026-12-25T10:01:00.000Z',
          opts?.editedAt ?? null,
        );

    await db.batch([
      insertPost(qPublicId, longQuotedBody, {
        visibility: 'public',
        createdAt: '2026-12-25T10:00:01.000Z',
        editedAt: '2026-12-25T10:00:05.000Z',
      }),
      insertPost(qFollowersId, longQuotedBody, {
        visibility: 'followers',
        createdAt: '2026-12-25T10:00:02.000Z',
      }),
      insertPost(qDetachedId, longQuotedBody, {
        visibility: 'public',
        createdAt: '2026-12-25T10:00:03.000Z',
      }),
      insertPost(pQuotingPublicId, longBody, {
        quotedPostId: qPublicId,
        createdAt: '2026-12-25T10:02:01.000Z',
        imageUrl: '/api/uploads/sample-media.webp',
      }),
      insertPost(pQuotingFollowersId, longBody, {
        quotedPostId: qFollowersId,
        createdAt: '2026-12-25T10:02:02.000Z',
      }),
      insertPost(pQuotingDetachedId, longBody, {
        quotedPostId: qDetachedId,
        createdAt: '2026-12-25T10:02:03.000Z',
      }),
      db
        .prepare(
          `INSERT INTO detached_quotes (quoted_post_id, quoting_post_id, detached_by, created_at)
           VALUES (?, ?, ?, ?)`,
        )
        .bind(qDetachedId, pQuotingDetachedId, authorId, now),
      db
        .prepare(
          `INSERT INTO post_likes (post_id, user_id, created_at) VALUES (?, ?, ?)`,
        )
        .bind(pQuotingPublicId, authorId, now),
      db
        .prepare(
          `INSERT INTO post_bookmarks (post_id, user_id, created_at) VALUES (?, ?, ?)`,
        )
        .bind(pQuotingPublicId, followerId, now),
    ]);

    // 2. Insert 20 long posts quoting qPublicId for fixed benchmark
    const benchStmts: D1PreparedStatement[] = [];
    for (let i = 0; i < 20; i += 1) {
      const pid = `lp_bench_${runId}_${String(i).padStart(2, '0')}`;
      createdPostIds.push(pid);
      benchStmts.push(
        insertPost(pid, `[BENCH-${i}] ${longBody}`, {
          quotedPostId: qPublicId,
          createdAt: `2026-12-25T09:${String(i).padStart(2, '0')}:00.000Z`,
        }),
      );
    }
    await db.batch(benchStmts.slice(0, 10));
    await db.batch(benchStmts.slice(10, 20));
  });

  after(async () => {
    try {
      const cleanup: D1PreparedStatement[] = [
        db
          .prepare('DELETE FROM detached_quotes WHERE detached_by = ?')
          .bind(authorId),
        db.prepare('DELETE FROM post_likes WHERE user_id = ?').bind(authorId),
        db
          .prepare('DELETE FROM post_bookmarks WHERE user_id = ?')
          .bind(followerId),
        db
          .prepare('DELETE FROM user_follows WHERE follower_id = ?')
          .bind(followerId),
        ...createdPostIds.map((id) =>
          db.prepare('DELETE FROM posts WHERE id = ?').bind(id),
        ),
        ...[authorId, followerId, outsiderId].map((uid) =>
          db.prepare('DELETE FROM sessions WHERE user_id = ?').bind(uid),
        ),
        ...[authorId, followerId, outsiderId].map((uid) =>
          db.prepare('DELETE FROM users WHERE id = ?').bind(uid),
        ),
      ];
      await db.batch(cleanup);
    } finally {
      await proxy.dispose();
    }
  });

  it('GET /api/posts and GET /api/users/:id/activity execute SUBSTR SQL while GET /api/posts/:id keeps full SQL', async () => {
    // 1. GET /api/posts
    const postsCap = wrapDbWithSqlCapture(db);
    const listRes = await app.fetch(
      new Request('http://localhost/api/posts?sort=latest&limit=5&offset=0'),
      { DB: postsCap.wrappedDb },
    );
    assert.equal(listRes.status, 200);
    assert.ok(
      postsCap.capturedSql.some(
        (sql) =>
          sql.includes(
            `SUBSTR(p.content, 1, ${LIST_POST_CONTENT_SQL_PREFIX_CHARS}) AS content`,
          ) && sql.includes('content_pre_truncated'),
      ),
      'GET /api/posts must use SUBSTR prefix projection',
    );

    // 2. GET /api/users/:id/activity across posts, media, likes, bookmarks
    for (const tab of ['posts', 'media', 'likes'] as const) {
      const actCap = wrapDbWithSqlCapture(db);
      const res = await app.fetch(
        new Request(
          `http://localhost/api/users/${authorId}/activity?tab=${tab}&limit=5`,
        ),
        { DB: actCap.wrappedDb },
      );
      assert.equal(res.status, 200);
      assert.ok(
        actCap.capturedSql.some((sql) =>
          sql.includes(
            `SUBSTR(p.content, 1, ${LIST_POST_CONTENT_SQL_PREFIX_CHARS}) AS content`,
          ),
        ),
        `GET /api/users/:id/activity?tab=${tab} must use SUBSTR prefix projection`,
      );
      if (tab === 'posts' || tab === 'media' || tab === 'likes') {
        const quotedSql = actCap.capturedSql.find((sql) =>
          sql.includes('WHERE p.id IN ('),
        );
        if (quotedSql) {
          assert.match(
            quotedSql,
            new RegExp(
              `SUBSTR\\(p\\.content, 1, ${LIST_QUOTED_POST_CONTENT_MAX_CHARS}\\) AS content`,
            ),
          );
          assert.doesNotMatch(quotedSql, /p\.tags_json/);
          assert.doesNotMatch(quotedSql, /p\.edited_at/);
        }
      }
    }

    // Bookmarks tab (authenticated)
    const bmCap = wrapDbWithSqlCapture(db);
    const bmRes = await app.fetch(
      new Request(
        `http://localhost/api/users/${followerId}/activity?tab=bookmarks&limit=5`,
        {
          headers: { Cookie: `session_token=${followerToken}` },
        },
      ),
      { DB: bmCap.wrappedDb },
    );
    assert.equal(bmRes.status, 200);
    assert.ok(
      bmCap.capturedSql.some((sql) =>
        sql.includes(
          `SUBSTR(p.content, 1, ${LIST_POST_CONTENT_SQL_PREFIX_CHARS}) AS content`,
        ),
      ),
      'GET /api/users/:id/activity?tab=bookmarks must use SUBSTR prefix projection',
    );

    // 3. GET /api/posts/:id (detail mode=full) must NOT use SUBSTR
    const detailCap = wrapDbWithSqlCapture(db);
    const pQuotingPublicId = `lp_p_qpub_${runId}`;
    const detailRes = await app.fetch(
      new Request(`http://localhost/api/posts/${pQuotingPublicId}`),
      { DB: detailCap.wrappedDb },
    );
    assert.equal(detailRes.status, 200);
    assert.equal(
      detailCap.capturedSql.some((sql) => sql.includes('SUBSTR(p.content')),
      false,
      'GET /api/posts/:id must NOT truncate p.content with SUBSTR',
    );
    const detailBody = (await detailRes.json()) as {
      post: {
        content: string;
        quotedPost: {
          content: string;
          tags?: string[];
          visibility?: string;
          editedAt?: string | null;
        };
      };
    };
    assert.ok(detailBody.post.content.length > 4000);
    assert.ok(detailBody.post.quotedPost.content.length > 4000);
    assert.deepEqual(detailBody.post.quotedPost.tags, ['测试', '性能']);
    assert.equal(detailBody.post.quotedPost.visibility, 'public');
    assert.equal(
      detailBody.post.quotedPost.editedAt,
      '2026-12-25T10:00:05.000Z',
    );
  });

  it('preserves followers visibility filtering and detached quote rendering in list mode while omitting unused quoted fields', async () => {
    const pQuotingPublicId = `lp_p_qpub_${runId}`;
    const pQuotingFollowersId = `lp_p_qfol_${runId}`;
    const pQuotingDetachedId = `lp_p_qdet_${runId}`;

    // Outsider (not following author): followers-only quoted post must degrade to unavailable
    const outsiderRes = await app.fetch(
      new Request(
        `http://localhost/api/users/${authorId}/activity?tab=posts&limit=10`,
        {
          headers: { Cookie: `session_token=${outsiderToken}` },
        },
      ),
      { DB: db },
    );
    assert.equal(outsiderRes.status, 200);
    const outsiderBody = (await outsiderRes.json()) as {
      items: Array<{
        id: string;
        contentTruncated?: boolean;
        quotedPost?: Record<string, unknown> | null;
      }>;
    };

    const pubItem = outsiderBody.items.find((p) => p.id === pQuotingPublicId);
    assert.ok(pubItem, 'public quoting post should be present');
    assert.equal(pubItem.contentTruncated, true);
    assert.ok(pubItem.quotedPost);
    assert.equal(pubItem.quotedPost.unavailable, false);
    assert.ok(
      String(pubItem.quotedPost.content).length <=
        LIST_QUOTED_POST_CONTENT_MAX_CHARS,
    );
    assert.equal('tags' in pubItem.quotedPost, false);
    assert.equal('visibility' in pubItem.quotedPost, false);
    assert.equal('editedAt' in pubItem.quotedPost, false);

    const folItemOutsider = outsiderBody.items.find(
      (p) => p.id === pQuotingFollowersId,
    );
    assert.ok(folItemOutsider?.quotedPost);
    assert.equal(
      folItemOutsider.quotedPost.unavailable,
      true,
      'non-follower must not see followers-only quoted post',
    );
    assert.equal(folItemOutsider.quotedPost.content, '');

    const detItem = outsiderBody.items.find((p) => p.id === pQuotingDetachedId);
    assert.ok(detItem?.quotedPost);
    assert.equal(detItem.quotedPost.unavailable, true);
    assert.equal(detItem.quotedPost.detached, true);
    assert.equal('tags' in detItem.quotedPost, false);

    // Follower: followers-only quoted post must be visible and lean
    const followerRes = await app.fetch(
      new Request(
        `http://localhost/api/users/${authorId}/activity?tab=posts&limit=10`,
        {
          headers: { Cookie: `session_token=${followerToken}` },
        },
      ),
      { DB: db },
    );
    assert.equal(followerRes.status, 200);
    const followerBody = (await followerRes.json()) as {
      items: Array<{
        id: string;
        quotedPost?: Record<string, unknown> | null;
      }>;
    };
    const folItemFollower = followerBody.items.find(
      (p) => p.id === pQuotingFollowersId,
    );
    assert.ok(folItemFollower?.quotedPost);
    assert.equal(folItemFollower.quotedPost.unavailable, false);
    assert.ok(String(folItemFollower.quotedPost.content).length > 0);
    assert.ok(
      String(folItemFollower.quotedPost.content).length <=
        LIST_QUOTED_POST_CONTENT_MAX_CHARS,
    );
    assert.equal('tags' in folItemFollower.quotedPost, false);
    assert.equal('visibility' in folItemFollower.quotedPost, false);
    assert.equal('editedAt' in folItemFollower.quotedPost, false);
  });

  it('benchmark: 20 long posts with quoted posts significantly reduces D1 transfer bytes and response JSON size', async () => {
    const benchIds = Array.from(
      { length: 20 },
      (_, i) => `lp_bench_${runId}_${String(i).padStart(2, '0')}`,
    );
    const placeholders = benchIds.map(() => '?').join(', ');

    // Baseline: full SQL projection + full hydratePosts
    const fullSql = buildPostSelectQuery({
      includeViewerState: false,
      whereClause: `WHERE p.id IN (${placeholders})`,
      orderByClause: 'ORDER BY p.created_at DESC',
    });
    const fullRowsRes = await db
      .prepare(fullSql)
      .bind(...benchIds)
      .all<PostRow>();
    const fullRows = fullRowsRes.results ?? [];
    assert.equal(fullRows.length, 20);
    const fullRowBytes = new TextEncoder().encode(
      JSON.stringify(fullRows),
    ).byteLength;

    const fullStart = performance.now();
    const fullHydrated = await hydratePosts(db, fullRows, null, {
      mode: 'full',
    });
    const fullMs = performance.now() - fullStart;
    const fullJsonBytes = new TextEncoder().encode(
      JSON.stringify(fullHydrated),
    ).byteLength;

    // Optimized: list SQL SUBSTR projection + list hydratePosts
    const listSql = buildPostSelectQuery({
      includeViewerState: false,
      contentMode: 'list',
      whereClause: `WHERE p.id IN (${placeholders})`,
      orderByClause: 'ORDER BY p.created_at DESC',
    });
    const listRowsRes = await db
      .prepare(listSql)
      .bind(...benchIds)
      .all<PostRow>();
    const listRows = listRowsRes.results ?? [];
    assert.equal(listRows.length, 20);
    const listRowBytes = new TextEncoder().encode(
      JSON.stringify(listRows),
    ).byteLength;

    const listStart = performance.now();
    const listHydrated = await hydratePosts(db, listRows, null, {
      mode: 'list',
    });
    const listMs = performance.now() - listStart;
    const listJsonBytes = new TextEncoder().encode(
      JSON.stringify(listHydrated),
    ).byteLength;

    console.log(
      `[BENCHMARK 20 long posts + quotes] D1 main rows: ${fullRowBytes}B -> ${listRowBytes}B (-${(((fullRowBytes - listRowBytes) / fullRowBytes) * 100).toFixed(1)}%); Response JSON: ${fullJsonBytes}B -> ${listJsonBytes}B (-${(((fullJsonBytes - listJsonBytes) / fullJsonBytes) * 100).toFixed(1)}%); Hydrate time: ${fullMs.toFixed(2)}ms -> ${listMs.toFixed(2)}ms`,
    );

    assert.ok(
      listRowBytes < fullRowBytes * 0.25,
      `Expected >75% D1 main row reduction, got ${fullRowBytes} -> ${listRowBytes}`,
    );
    assert.ok(
      listJsonBytes < fullJsonBytes * 0.15,
      `Expected >85% response JSON reduction, got ${fullJsonBytes} -> ${listJsonBytes}`,
    );
    for (const post of listHydrated) {
      assert.equal(post.contentTruncated, true);
      assert.ok(post.content.length <= LIST_POST_CONTENT_MAX_CHARS);
      assert.ok(post.quotedPost);
      assert.ok(
        post.quotedPost.content.length <= LIST_QUOTED_POST_CONTENT_MAX_CHARS,
      );
      assert.equal('tags' in post.quotedPost, false);
      assert.equal('visibility' in post.quotedPost, false);
      assert.equal('editedAt' in post.quotedPost, false);
    }
  });
});
