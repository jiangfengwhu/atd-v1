import assert from 'node:assert/strict';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import type {
  D1Database,
  D1PreparedStatement,
} from '@cloudflare/workers-types';
import { Hono } from 'hono';
import { getPlatformProxy } from 'wrangler';
import {
  buildContentPreviewSqlExpr,
  CONTENT_PREVIEW_80_SQL_PREFIX_CHARS,
  CONTENT_PREVIEW_140_SQL_PREFIX_CHARS,
  projectProtectedContent,
} from '../src/lib/content-protection';
import { USER_SESSION_COOKIE } from '../src/lib/cookies';
import { sha256Hex } from '../src/lib/crypto';
import { NOTIFICATION_POST_CONTENT_PREVIEW_SQL } from '../src/lib/notifications';
import {
  fetchPostEnrichments,
  hydratePosts,
  LIST_POST_CONTENT_MAX_CHARS,
  LIST_POST_CONTENT_SQL_PREFIX_CHARS,
  type PostRow,
} from '../src/lib/posts-query';
import { messageRoutes } from '../src/routes/messages';
import { postRoutes } from '../src/routes/posts';
import { PROFILE_ACTIVITY_QUERIES, userRoutes } from '../src/routes/users';
import type { AppEnv } from '../src/types';

function createTestApp() {
  const app = new Hono<AppEnv>();
  app.route('/api/posts', postRoutes);
  app.route('/api/users', userRoutes);
  app.route('/api/messages', messageRoutes);
  return app;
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

describe('quotes list optimization & unified SQL content preview projections', () => {
  const app = createTestApp();
  let disposeProxy: (() => Promise<void>) | undefined;
  let db: D1Database;

  const prefix = `qcp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const authorId = `${prefix}_author`;
  const actorId = `${prefix}_actor`;
  const recipientId = `${prefix}_recipient`;
  const authorToken = `${prefix}_author_tok`;
  const actorToken = `${prefix}_actor_tok`;
  const recipientToken = `${prefix}_recipient_tok`;

  const origPostId = `${prefix}_orig_5k`;
  const quotePostIds = Array.from(
    { length: 20 },
    (_, i) => `${prefix}_quote_${String(i).padStart(2, '0')}`,
  );
  const detachedQuoteId = quotePostIds[0];

  // Preview equivalence test posts
  const shortPostId = `${prefix}_prev_short`;
  const exact80PostId = `${prefix}_prev_80`;
  const exact140PostId = `${prefix}_prev_140`;
  const whitespace5kPostId = `${prefix}_prev_ws5k`;
  const cwPostId = `${prefix}_prev_cw`;

  const shortContent = '这是一条简短的测试动态。';
  const exact80Content = '测'.repeat(80);
  const exact140Content = '文'.repeat(140);
  const whitespace5kContent = `${'\n\r\t  '.repeat(60)}第一段正文   包含   多处连续空白\n\t第二段内容   ${'长文补充内容测试摘要截断边界。'.repeat(320)}`;
  const cwContent = '敏感正文内容绝对不应该泄露到摘要中'.repeat(100);
  const cwWarning = '剧透预警';

  const commentIds: string[] = [];
  const replyIds: string[] = [];
  const createdUserIds = [authorId, actorId, recipientId];
  const createdPostIds = [
    origPostId,
    ...quotePostIds,
    shortPostId,
    exact80PostId,
    exact140PostId,
    whitespace5kPostId,
    cwPostId,
  ];

  async function req(
    targetDb: D1Database,
    pathname: string,
    options: {
      method?: string;
      token?: string;
      body?: unknown;
    } = {},
  ): Promise<Response> {
    const headers: Record<string, string> = {};
    if (options.token) {
      headers.Cookie = `${USER_SESSION_COOKIE}=${options.token}`;
    }
    if (options.body !== undefined) {
      headers['Content-Type'] = 'application/json';
    }
    const pendingBg: Promise<unknown>[] = [];
    const res = await app.fetch(
      new Request(`http://localhost${pathname}`, {
        method: options.method ?? 'GET',
        headers,
        body:
          options.body !== undefined ? JSON.stringify(options.body) : undefined,
      }),
      { DB: targetDb } as AppEnv['Bindings'],
      {
        waitUntil(promise: Promise<unknown>) {
          pendingBg.push(promise);
        },
        passThroughOnException() {},
      } as unknown as ExecutionContext,
    );
    if (pendingBg.length > 0) {
      await Promise.allSettled(pendingBg);
    }
    return res;
  }

  before(async () => {
    const proxy = await getPlatformProxy<{ DB: D1Database }>({
      configPath: path.resolve(process.cwd(), 'wrangler.toml'),
    });
    db = proxy.env.DB;
    disposeProxy = proxy.dispose;

    const now = '2026-12-20T00:00:00.000Z';
    const [authorHash, actorHash, recipientHash] = await Promise.all([
      sha256Hex(authorToken),
      sha256Hex(actorToken),
      sha256Hex(recipientToken),
    ]);

    await db.batch([
      db
        .prepare(
          `INSERT INTO users (id, email, nickname, avatar_seed, created_at, updated_at)
           VALUES (?, ?, 'QuoteOrigAuthor', 'seedA', ?, ?)`,
        )
        .bind(authorId, `${authorId}@example.test`, now, now),
      db
        .prepare(
          `INSERT INTO users (id, email, nickname, avatar_seed, created_at, updated_at)
           VALUES (?, ?, 'QuoteActor', 'seedB', ?, ?)`,
        )
        .bind(actorId, `${actorId}@example.test`, now, now),
      db
        .prepare(
          `INSERT INTO users (id, email, nickname, avatar_seed, created_at, updated_at)
           VALUES (?, ?, 'DmRecipient', 'seedC', ?, ?)`,
        )
        .bind(recipientId, `${recipientId}@example.test`, now, now),
      db
        .prepare(
          `INSERT INTO user_profiles (user_id, avatar_url, bio, dm_policy, updated_at)
           VALUES (?, '', 'bio', 'everyone', ?)`,
        )
        .bind(authorId, now),
      db
        .prepare(
          `INSERT INTO user_profiles (user_id, avatar_url, bio, dm_policy, updated_at)
           VALUES (?, '', 'bio', 'everyone', ?)`,
        )
        .bind(actorId, now),
      db
        .prepare(
          `INSERT INTO user_profiles (user_id, avatar_url, bio, dm_policy, updated_at)
           VALUES (?, '', 'bio', 'everyone', ?)`,
        )
        .bind(recipientId, now),
      db
        .prepare(
          `INSERT INTO sessions (token_hash, user_id, expires_at, created_at)
           VALUES (?, ?, '2099-01-01T00:00:00.000Z', ?)`,
        )
        .bind(authorHash, authorId, now),
      db
        .prepare(
          `INSERT INTO sessions (token_hash, user_id, expires_at, created_at)
           VALUES (?, ?, '2099-01-01T00:00:00.000Z', ?)`,
        )
        .bind(actorHash, actorId, now),
      db
        .prepare(
          `INSERT INTO sessions (token_hash, user_id, expires_at, created_at)
           VALUES (?, ?, '2099-01-01T00:00:00.000Z', ?)`,
        )
        .bind(recipientHash, recipientId, now),
    ]);

    const orig5kContent = '原帖超长正文测试负载体积。'
      .repeat(400)
      .slice(0, 5000);
    const seedStmts: D1PreparedStatement[] = [
      db
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, tags_json, likes_count, comments_count, visibility, created_at, updated_at)
           VALUES (?, ?, ?, '', '[]', 0, 0, 'public', ?, ?)`,
        )
        .bind(origPostId, authorId, orig5kContent, now, now),
    ];

    for (let i = 0; i < quotePostIds.length; i += 1) {
      const ts = `2026-12-20T01:${String(i).padStart(2, '0')}:00.000Z`;
      const qContent =
        `引用帖编号${i}：${'这是五千字引用正文测试内容。'.repeat(380)}`.slice(
          0,
          5000,
        );
      seedStmts.push(
        db
          .prepare(
            `INSERT INTO posts (id, author_id, content, image_url, tags_json, quoted_post_id, likes_count, comments_count, visibility, created_at, updated_at)
             VALUES (?, ?, ?, '', '[]', ?, 0, 0, 'public', ?, ?)`,
          )
          .bind(quotePostIds[i], actorId, qContent, origPostId, ts, ts),
      );
    }

    seedStmts.push(
      db
        .prepare(
          `INSERT INTO detached_quotes (quoted_post_id, quoting_post_id, detached_by, created_at)
           VALUES (?, ?, ?, ?)`,
        )
        .bind(origPostId, detachedQuoteId, authorId, now),
    );

    const previewFixtures = [
      { id: shortPostId, content: shortContent, cw: '' },
      { id: exact80PostId, content: exact80Content, cw: '' },
      { id: exact140PostId, content: exact140Content, cw: '' },
      { id: whitespace5kPostId, content: whitespace5kContent, cw: '' },
      { id: cwPostId, content: cwContent, cw: cwWarning },
    ];

    for (let i = 0; i < previewFixtures.length; i += 1) {
      const fixture = previewFixtures[i];
      const ts = `2026-12-20T02:0${i}:00.000Z`;
      const cId = `${prefix}_cm_${i}`;
      const rId = `${prefix}_rp_${i}`;
      commentIds.push(cId);
      replyIds.push(rId);

      seedStmts.push(
        db
          .prepare(
            `INSERT INTO posts (id, author_id, content, image_url, tags_json, content_warning, likes_count, comments_count, visibility, created_at, updated_at)
             VALUES (?, ?, ?, '', '[]', ?, 0, 1, 'public', ?, ?)`,
          )
          .bind(fixture.id, authorId, fixture.content, fixture.cw, ts, ts),
        db
          .prepare(
            `INSERT INTO comments (id, post_id, author_id, content, created_at)
             VALUES (?, ?, ?, ?, ?)`,
          )
          .bind(cId, fixture.id, actorId, `评论内容 ${i}`, ts),
        db
          .prepare(
            `INSERT INTO comment_replies (id, comment_id, post_id, author_id, content, created_at)
             VALUES (?, ?, ?, ?, ?, ?)`,
          )
          .bind(rId, cId, fixture.id, actorId, `回复内容 ${i}`, ts),
      );
    }

    await db.batch(seedStmts);
  });

  after(async () => {
    try {
      const userPlaceholders = createdUserIds.map(() => '?').join(', ');
      const postPlaceholders = createdPostIds.map(() => '?').join(', ');
      await db.batch([
        db
          .prepare(
            `DELETE FROM direct_message_post_shares WHERE post_id IN (${postPlaceholders})`,
          )
          .bind(...createdPostIds),
        db
          .prepare(
            `DELETE FROM direct_messages WHERE sender_id IN (${userPlaceholders}) OR receiver_id IN (${userPlaceholders})`,
          )
          .bind(...createdUserIds, ...createdUserIds),
        db
          .prepare(
            `DELETE FROM dm_conversation_states WHERE user_id IN (${userPlaceholders}) OR peer_id IN (${userPlaceholders})`,
          )
          .bind(...createdUserIds, ...createdUserIds),
        db
          .prepare(
            `DELETE FROM notifications WHERE recipient_id IN (${userPlaceholders}) OR actor_id IN (${userPlaceholders})`,
          )
          .bind(...createdUserIds, ...createdUserIds),
        db
          .prepare(
            `DELETE FROM detached_quotes WHERE quoted_post_id IN (${postPlaceholders})`,
          )
          .bind(...createdPostIds),
        db
          .prepare(
            `DELETE FROM comment_replies WHERE post_id IN (${postPlaceholders})`,
          )
          .bind(...createdPostIds),
        db
          .prepare(
            `DELETE FROM comments WHERE post_id IN (${postPlaceholders})`,
          )
          .bind(...createdPostIds),
        db
          .prepare(
            `DELETE FROM post_likes WHERE post_id IN (${postPlaceholders})`,
          )
          .bind(...createdPostIds),
        db
          .prepare(
            `DELETE FROM post_reposts WHERE post_id IN (${postPlaceholders})`,
          )
          .bind(...createdPostIds),
        db
          .prepare(
            `DELETE FROM post_metrics WHERE post_id IN (${postPlaceholders})`,
          )
          .bind(...createdPostIds),
        db
          .prepare(`DELETE FROM posts WHERE id IN (${postPlaceholders})`)
          .bind(...createdPostIds),
        db
          .prepare(
            `DELETE FROM sessions WHERE user_id IN (${userPlaceholders})`,
          )
          .bind(...createdUserIds),
        db
          .prepare(
            `DELETE FROM user_profiles WHERE user_id IN (${userPlaceholders})`,
          )
          .bind(...createdUserIds),
        db
          .prepare(`DELETE FROM users WHERE id IN (${userPlaceholders})`)
          .bind(...createdUserIds),
      ]);
    } finally {
      if (disposeProxy) {
        await disposeProxy();
      }
    }
  });

  it('buildContentPreviewSqlExpr generates exact SUBSTR(LTRIM(...)) SQL and matches NOTIFICATION_POST_CONTENT_PREVIEW_SQL', () => {
    const expr80 = buildContentPreviewSqlExpr(
      'p.content',
      'post_content',
      CONTENT_PREVIEW_80_SQL_PREFIX_CHARS,
    );
    assert.equal(
      expr80,
      "SUBSTR(LTRIM(p.content, ' ' || CHAR(9) || CHAR(10) || CHAR(13)), 1, 240) AS post_content",
    );
    assert.equal(NOTIFICATION_POST_CONTENT_PREVIEW_SQL, expr80);

    const expr140 = buildContentPreviewSqlExpr(
      'p.content',
      'content',
      CONTENT_PREVIEW_140_SQL_PREFIX_CHARS,
    );
    assert.equal(
      expr140,
      "SUBSTR(LTRIM(p.content, ' ' || CHAR(9) || CHAR(10) || CHAR(13)), 1, 420) AS content",
    );
  });

  it('hydratePosts and fetchPostEnrichments skip quoted-post queries and output quotedPost: null when skipQuotedPostHydration is true', async () => {
    const { wrappedDb, capturedSql } = wrapDbWithSqlCapture(db);
    const mockRows: PostRow[] = [
      {
        id: quotePostIds[1],
        author_id: actorId,
        content: '引用正文',
        image_url: '',
        images_json: '[]',
        tags_json: '[]',
        content_warning: '',
        is_sensitive: 0,
        quoted_post_id: origPostId,
        likes_count: 0,
        comments_count: 0,
        created_at: '2026-12-20T01:01:00.000Z',
        updated_at: '2026-12-20T01:01:00.000Z',
        author_nickname: 'QuoteActor',
        author_avatar_seed: 'seedB',
        author_avatar_url: '',
        author_is_official: 0,
        author_official_badge: '',
        has_mentions: 0,
        has_feedback_ticket: 0,
        has_poll: 0,
      },
    ];

    const enrichments = await fetchPostEnrichments(
      wrappedDb,
      [quotePostIds[1]],
      {
        quotedPostIds: [origPostId],
        quotingPostIds: [quotePostIds[1]],
        mentionPostIds: [],
        ticketPostIds: [],
        pollPostIds: [],
        skipQuotedPostHydration: true,
      },
    );
    assert.equal(enrichments.quotedPostsMap.size, 0);
    assert.equal(enrichments.detachedQuoteKeys.size, 0);
    assert.equal(
      capturedSql.length,
      0,
      'fetchPostEnrichments with skipQuotedPostHydration should issue zero quoted-post SQL queries',
    );

    const skippedList = await hydratePosts(wrappedDb, mockRows, null, {
      mode: 'list',
      skipQuotedPostHydration: true,
    });
    assert.equal(skippedList.length, 1);
    assert.equal(skippedList[0]?.quotedPost, null);
    assert.equal(
      capturedSql.length,
      0,
      'hydratePosts with skipQuotedPostHydration should issue zero DB queries when no other enrichments exist',
    );

    // Default behavior (skipQuotedPostHydration omitted) still hydrates quotedPost
    const normalList = await hydratePosts(wrappedDb, mockRows, null, {
      mode: 'list',
    });
    assert.equal(normalList[0]?.quotedPost?.id, origPostId);
    assert.equal(normalList[0]?.quotedPost?.unavailable, false);
    assert.equal(
      capturedSql.some((sql) => /FROM posts p[\s\S]*WHERE p\.id IN/i.test(sql)),
      true,
    );
  });

  it('GET /api/posts/:id/quotes uses list prefix truncation, skips quotedPost hydration, preserves isDetached, and shrinks payload >80%', async () => {
    const { wrappedDb, capturedSql } = wrapDbWithSqlCapture(db);
    const res = await req(
      wrappedDb,
      `/api/posts/${origPostId}/quotes?limit=20&offset=0`,
      { token: authorToken },
    );
    assert.equal(res.status, 200);
    const rawText = await res.text();
    const body = JSON.parse(rawText) as {
      items: Array<{
        id: string;
        content: string;
        contentTruncated?: boolean;
        quotedPost: unknown;
        isDetached: boolean;
      }>;
      total: number;
      hasMore: boolean;
    };

    assert.equal(body.total, 20);
    assert.equal(body.items.length, 20);
    assert.equal(body.hasMore, false);

    // Verify SQL list truncation and zero redundant quoted-post hydration queries
    assert.equal(
      capturedSql.some((sql) =>
        sql.includes(
          `SUBSTR(p.content, 1, ${LIST_POST_CONTENT_SQL_PREFIX_CHARS}) AS content`,
        ),
      ),
      true,
      'GET /quotes list query must use list content prefix SUBSTR',
    );
    assert.equal(
      capturedSql.some((sql) => /FROM posts p[\s\S]*WHERE p\.id IN/i.test(sql)),
      false,
      'GET /quotes must not issue redundant quoted-post hydration query',
    );
    assert.equal(
      capturedSql.some((sql) =>
        /FROM detached_quotes WHERE quoting_post_id IN/i.test(sql),
      ),
      false,
      'GET /quotes must not issue redundant detached_quotes enrichment query',
    );

    // Verify response items
    for (const item of body.items) {
      assert.equal(item.quotedPost, null);
      assert.equal(item.contentTruncated, true);
      assert.equal(item.content.length <= LIST_POST_CONTENT_MAX_CHARS, true);
    }
    const detachedItem = body.items.find((item) => item.id === detachedQuoteId);
    assert.ok(detachedItem);
    assert.equal(detachedItem.isDetached, true);
    const nonDetachedItem = body.items.find(
      (item) => item.id === quotePostIds[1],
    );
    assert.ok(nonDetachedItem);
    assert.equal(nonDetachedItem.isDetached, false);

    // Payload reduction vs un-truncated 20x5000-char quotes + 20x5000-char repeated quotedPost (~600KB UTF-8)
    const unoptimizedContentBytes = Buffer.byteLength(
      '这是五千字引用正文测试内容。'.repeat(380).slice(0, 5000),
      'utf8',
    );
    const baselineMinBytes = 20 * unoptimizedContentBytes * 2; // quoting + repeated quotedPost
    const actualBytes = Buffer.byteLength(rawText, 'utf8');
    const reductionRatio = 1 - actualBytes / baselineMinBytes;
    assert.equal(
      reductionRatio > 0.8,
      true,
      `Expected >80% payload reduction, got ${(reductionRatio * 100).toFixed(1)}% (actual=${actualBytes}, baseline>=${baselineMinBytes})`,
    );
  });

  it('PROFILE_ACTIVITY_QUERIES and dynamic user activity comments/replies use 240-char SQL prefix projection with exact preview equivalence', async () => {
    const expectedSqlExpr = buildContentPreviewSqlExpr(
      'p.content',
      'post_content',
      CONTENT_PREVIEW_80_SQL_PREFIX_CHARS,
    );
    assert.equal(
      PROFILE_ACTIVITY_QUERIES.activityCommentsList.includes(expectedSqlExpr),
      true,
      'activityCommentsList must use 240-char SUBSTR(LTRIM(...)) projection',
    );
    assert.equal(
      PROFILE_ACTIVITY_QUERIES.activityRepliesList.includes(expectedSqlExpr),
      true,
      'activityRepliesList must use 240-char SUBSTR(LTRIM(...)) projection',
    );
    assert.doesNotMatch(
      PROFILE_ACTIVITY_QUERIES.activityCommentsList,
      /\bp\.content\s+AS\s+post_content\b/,
    );
    assert.doesNotMatch(
      PROFILE_ACTIVITY_QUERIES.activityRepliesList,
      /\bp\.content\s+AS\s+post_content\b/,
    );

    const expectedByPostId = new Map<string, string>([
      [
        shortPostId,
        projectProtectedContent({ content: shortContent, maxLength: 80 })
          .summaryText,
      ],
      [
        exact80PostId,
        projectProtectedContent({ content: exact80Content, maxLength: 80 })
          .summaryText,
      ],
      [
        exact140PostId,
        projectProtectedContent({ content: exact140Content, maxLength: 80 })
          .summaryText,
      ],
      [
        whitespace5kPostId,
        projectProtectedContent({
          content: whitespace5kContent,
          maxLength: 80,
        }).summaryText,
      ],
      [
        cwPostId,
        projectProtectedContent({
          content: cwContent,
          contentWarning: cwWarning,
          maxLength: 80,
        }).summaryText,
      ],
    ]);

    for (const tab of ['comments', 'replies'] as const) {
      const { wrappedDb, capturedSql } = wrapDbWithSqlCapture(db);
      const res = await req(
        wrappedDb,
        `/api/users/${actorId}/activity?tab=${tab}&limit=20&offset=0`,
        { token: actorToken },
      );
      assert.equal(res.status, 200);
      const body = (await res.json()) as {
        items: Array<{ postId: string; postContentPreview: string }>;
      };

      assert.equal(
        capturedSql.some((sql) => sql.includes(expectedSqlExpr)),
        true,
        `tab=${tab} must execute SUBSTR(LTRIM(p.content, ...), 1, 240) AS post_content`,
      );
      assert.equal(
        capturedSql.some((sql) =>
          /\bp\.content\s+AS\s+post_content\b/.test(sql),
        ),
        false,
        `tab=${tab} must not select full p.content AS post_content`,
      );

      for (const [postId, expectedPreview] of expectedByPostId) {
        const item = body.items.find((entry) => entry.postId === postId);
        assert.ok(item, `tab=${tab} should include item for ${postId}`);
        assert.equal(item.postContentPreview, expectedPreview);
      }
      const cwItem = body.items.find((entry) => entry.postId === cwPostId);
      assert.equal(cwItem?.postContentPreview, `内容警告：${cwWarning}`);
    }
  });

  it('POST /:id/like, POST /:id/repost, POST /:id/share-dm, and DM thread queries use SQL prefix projections with exact preview equivalence', async () => {
    const expectedExpr80 = buildContentPreviewSqlExpr(
      'p.content',
      'content',
      CONTENT_PREVIEW_80_SQL_PREFIX_CHARS,
    );
    const expectedExpr140Content = buildContentPreviewSqlExpr(
      'p.content',
      'content',
      CONTENT_PREVIEW_140_SQL_PREFIX_CHARS,
    );
    const expectedExpr140PostContent = buildContentPreviewSqlExpr(
      'p.content',
      'post_content',
      CONTENT_PREVIEW_140_SQL_PREFIX_CHARS,
    );

    // 1. POST /:id/like on 5000-char whitespace post
    {
      const { wrappedDb, capturedSql } = wrapDbWithSqlCapture(db);
      const res = await req(
        wrappedDb,
        `/api/posts/${whitespace5kPostId}/like`,
        { method: 'POST', token: actorToken },
      );
      assert.equal(res.status, 200);
      assert.equal(
        capturedSql.some((sql) => sql.includes(expectedExpr80)),
        true,
        'POST /:id/like must project 240-char SUBSTR(LTRIM(p.content, ...)) AS content',
      );
      assert.equal(
        capturedSql.some((sql) =>
          /SELECT[\s\S]*(?<!LTRIM\()\bp\.content\s*,/.test(sql),
        ),
        false,
        'POST /:id/like must not select raw p.content',
      );

      const notif = await db
        .prepare(
          `SELECT content_preview FROM notifications
           WHERE recipient_id = ? AND actor_id = ? AND type = 'like' AND post_id = ?
           LIMIT 1`,
        )
        .bind(authorId, actorId, whitespace5kPostId)
        .first<{ content_preview: string }>();
      assert.equal(
        notif?.content_preview,
        projectProtectedContent({
          content: whitespace5kContent,
          maxLength: 80,
        }).summaryText,
      );
    }

    // 2. POST /:id/repost on content-warning post
    {
      const { wrappedDb, capturedSql } = wrapDbWithSqlCapture(db);
      const res = await req(wrappedDb, `/api/posts/${cwPostId}/repost`, {
        method: 'POST',
        token: actorToken,
      });
      assert.equal(res.status, 200);
      assert.equal(
        capturedSql.some((sql) => sql.includes(expectedExpr80)),
        true,
        'POST /:id/repost must project 240-char SUBSTR(LTRIM(p.content, ...)) AS content',
      );
      assert.equal(
        capturedSql.some((sql) =>
          /SELECT[\s\S]*(?<!LTRIM\()\bp\.content\s*,/.test(sql),
        ),
        false,
        'POST /:id/repost must not select raw p.content',
      );

      const notif = await db
        .prepare(
          `SELECT content_preview FROM notifications
           WHERE recipient_id = ? AND actor_id = ? AND type = 'repost' AND post_id = ?
           LIMIT 1`,
        )
        .bind(authorId, actorId, cwPostId)
        .first<{ content_preview: string }>();
      assert.equal(notif?.content_preview, `内容警告：${cwWarning}`);
    }

    // 3. POST /:id/share-dm on short, exact-140, whitespace-5k, and CW posts
    const shareFixtures = [
      { id: shortPostId, content: shortContent, cw: '' },
      { id: exact140PostId, content: exact140Content, cw: '' },
      { id: whitespace5kPostId, content: whitespace5kContent, cw: '' },
      { id: cwPostId, content: cwContent, cw: cwWarning },
    ];
    for (const fixture of shareFixtures) {
      const { wrappedDb, capturedSql } = wrapDbWithSqlCapture(db);
      const res = await req(wrappedDb, `/api/posts/${fixture.id}/share-dm`, {
        method: 'POST',
        token: actorToken,
        body: { recipientIds: [recipientId] },
      });
      assert.equal(res.status, 201);
      assert.equal(
        capturedSql.some((sql) => sql.includes(expectedExpr140Content)),
        true,
        'POST /:id/share-dm must project 420-char SUBSTR(LTRIM(p.content, ...)) AS content',
      );
      assert.equal(
        capturedSql.some((sql) =>
          /SELECT[\s\S]*(?<!LTRIM\()\bp\.content\s*,/.test(sql),
        ),
        false,
        'POST /:id/share-dm must not select raw p.content',
      );
    }

    // 4. GET /api/messages/with/:peerId (DM_THREAD_SELECT_FROM)
    {
      const { wrappedDb, capturedSql } = wrapDbWithSqlCapture(db);
      const res = await req(
        wrappedDb,
        `/api/messages/with/${actorId}?limit=20`,
        { token: recipientToken },
      );
      assert.equal(res.status, 200);
      const body = (await res.json()) as {
        messages: Array<{
          sharedPost?: {
            id: string;
            contentPreview: string;
          } | null;
        }>;
      };

      assert.equal(
        capturedSql.some((sql) => sql.includes(expectedExpr140PostContent)),
        true,
        'DM_THREAD_SELECT_FROM must project 420-char SUBSTR(LTRIM(p.content, ...)) AS post_content',
      );
      assert.equal(
        capturedSql.some((sql) =>
          /\bp\.content\s+AS\s+post_content\b/.test(sql),
        ),
        false,
        'DM_THREAD_SELECT_FROM must not select full p.content AS post_content',
      );

      for (const fixture of shareFixtures) {
        const msg = body.messages.find((m) => m.sharedPost?.id === fixture.id);
        assert.ok(
          msg?.sharedPost,
          `DM thread should contain sharedPost ${fixture.id}`,
        );
        assert.equal(
          msg.sharedPost.contentPreview,
          projectProtectedContent({
            content: fixture.content,
            contentWarning: fixture.cw,
            maxLength: 140,
          }).summaryText,
        );
      }
    }
  });
});
