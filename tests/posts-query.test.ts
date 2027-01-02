import assert from 'node:assert/strict';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import type {
  D1Database,
  D1PreparedStatement,
} from '@cloudflare/workers-types';
import { Hono } from 'hono';
import { getPlatformProxy } from 'wrangler';
import { invalidateSiteNameCache } from '../src/lib/admin-config';
import {
  buildCommentMentionsStatementsForCommentIds,
  resolveMentionedUsers,
} from '../src/lib/mentions';
import {
  buildPostSelectQuery,
  buildQuotedPostsStatementsForIds,
  buildUnavailableQuotedPost,
  fetchPostEnrichments,
  hydratePosts,
  LIST_POST_CONTENT_MAX_CHARS,
  type PostRow,
  parsePostImages,
  type QuotedPostRow,
  serializePost,
  serializeQuotedPost,
  truncatePostContentForList,
} from '../src/lib/posts-query';
import {
  buildReplyRuleListsStatements,
  fetchReplyRuleListsMap,
  type ReplyRuleListRecord,
} from '../src/lib/reply-policy';
import {
  MAX_CONTENT_WARNING_LENGTH,
  MAX_IMAGE_ALT_LENGTH,
  MAX_POST_IMAGES,
  sanitizeContentWarning,
  sanitizeIsSensitive,
  sanitizePostImages,
} from '../src/lib/validation';
import { MAX_REPLIES_PER_COMMENT, postRoutes } from '../src/routes/posts';
import type { AppEnv } from '../src/types';

describe('posts-query helper', () => {
  it('buildPostSelectQuery generates anonymous query with core 5-table joins and default alias', () => {
    const sql = buildPostSelectQuery({
      includeViewerState: false,
      whereClause: 'WHERE p.id = ?',
      limitClause: 'LIMIT 1',
    });

    assert.match(sql, /SELECT p\.id, p\.author_id, p\.content/);
    assert.match(sql, /p\.image_url, p\.images_json/);
    assert.match(sql, /p\.content_warning, p\.is_sensitive/);
    assert.match(sql, /0 AS liked_by_me/);
    assert.match(sql, /0 AS bookmarked_by_me/);
    assert.match(sql, /FROM posts p/);
    assert.match(sql, /JOIN users u ON u\.id = p\.author_id/);
    assert.match(sql, /LEFT JOIN user_profiles up ON up\.user_id = u\.id/);
    assert.match(sql, /LEFT JOIN official_accounts oa ON oa\.user_id = u\.id/);
    assert.match(sql, /LEFT JOIN post_metrics pm ON pm\.post_id = p\.id/);
    assert.doesNotMatch(sql, /post_likes/);
    assert.doesNotMatch(sql, /post_bookmarks/);
    assert.match(sql, /WHERE p\.id = \?/);
    assert.match(sql, /LIMIT 1$/);
  });

  it('buildPostSelectQuery uses pl_me and pb_me aliases for viewer joins to avoid FROM alias collisions', () => {
    const sql = buildPostSelectQuery({
      fromClause: 'FROM post_likes pl JOIN posts p ON p.id = pl.post_id',
      includeViewerState: true,
      whereClause: 'pl.user_id = ?',
      orderByClause: 'pl.created_at DESC',
      limitClause: 'LIMIT ? OFFSET ?',
    });

    assert.match(
      sql,
      /CASE WHEN pl_me\.user_id IS NOT NULL THEN 1 ELSE 0 END AS liked_by_me/,
    );
    assert.match(
      sql,
      /CASE WHEN pb_me\.user_id IS NOT NULL THEN 1 ELSE 0 END AS bookmarked_by_me/,
    );
    assert.match(sql, /FROM post_likes pl JOIN posts p ON p\.id = pl\.post_id/);
    assert.match(
      sql,
      /LEFT JOIN post_likes pl_me ON pl_me\.post_id = p\.id AND pl_me\.user_id = \?/,
    );
    assert.match(
      sql,
      /LEFT JOIN post_bookmarks pb_me ON pb_me\.post_id = p\.id AND pb_me\.user_id = \?/,
    );
    assert.match(sql, /WHERE pl\.user_id = \?/);
    assert.match(sql, /ORDER BY pl\.created_at DESC/);
    assert.match(sql, /LIMIT \? OFFSET \?$/);
  });

  it('buildPostSelectQuery supports fixedBookmarkedByMe without joining post_bookmarks pb_me', () => {
    const sql = buildPostSelectQuery({
      fromClause: 'FROM post_bookmarks pb JOIN posts p ON p.id = pb.post_id',
      includeViewerState: true,
      fixedBookmarkedByMe: true,
      whereClause: 'WHERE pb.user_id = ?',
      orderByClause: 'ORDER BY pb.created_at DESC',
      limitClause: 'LIMIT ? OFFSET ?',
    });

    assert.match(sql, /1 AS bookmarked_by_me/);
    assert.match(
      sql,
      /LEFT JOIN post_likes pl_me ON pl_me\.post_id = p\.id AND pl_me\.user_id = \?/,
    );
    assert.doesNotMatch(sql, /pb_me/);
  });

  it('buildPostSelectQuery respects custom postAlias', () => {
    const sql = buildPostSelectQuery({
      fromClause: 'FROM posts post_item',
      postAlias: 'post_item',
      includeViewerState: true,
    });

    assert.match(sql, /SELECT post_item\.id, post_item\.author_id/);
    assert.match(sql, /JOIN users u ON u\.id = post_item\.author_id/);
    assert.match(
      sql,
      /LEFT JOIN post_metrics pm ON pm\.post_id = post_item\.id/,
    );
    assert.match(
      sql,
      /LEFT JOIN post_likes pl_me ON pl_me\.post_id = post_item\.id AND pl_me\.user_id = \?/,
    );
    assert.match(
      sql,
      /LEFT JOIN post_bookmarks pb_me ON pb_me\.post_id = post_item\.id AND pb_me\.user_id = \?/,
    );
  });

  it('serializePost normalizes metrics, tags, official badge, and viewer flags', () => {
    const row: PostRow = {
      id: 'post-1',
      author_id: 'user-1',
      content: 'Hello #tag',
      image_url: '',
      tags_json: '["tag", 123]',
      likes_count: 3,
      comments_count: 2,
      views_count: null,
      bookmarks_count: 4,
      shares_count: undefined,
      created_at: '2026-01-01T00:00:00.000Z',
      author_nickname: 'OfficialUser',
      author_avatar_seed: 'seed-1',
      author_avatar_url: null,
      author_is_official: 1,
      author_official_badge: '',
      liked_by_me: 1,
      bookmarked_by_me: 0,
    };

    const serialized = serializePost(row);
    assert.deepEqual(serialized, {
      id: 'post-1',
      content: 'Hello #tag',
      imageUrl: '',
      images: [],
      tags: ['tag'],
      contentWarning: '',
      isSensitive: false,
      mentions: [],
      feedbackTicket: null,
      likesCount: 3,
      commentsCount: 2,
      viewsCount: 0,
      bookmarksCount: 4,
      sharesCount: 0,
      repostsCount: 0,
      quotesCount: 0,
      likedByMe: true,
      bookmarkedByMe: false,
      repostedByMe: false,
      isThreadMuted: false,
      isPinned: false,
      quotedPost: null,
      replyPolicy: 'everyone',
      quotePolicy: 'everyone',
      visibility: 'public',
      threadRootId: null,
      parentPostId: null,
      threadPosition: 0,
      threadCount: 1,
      author: {
        id: 'user-1',
        nickname: 'OfficialUser',
        avatarSeed: 'seed-1',
        avatarUrl: '',
        isOfficial: true,
        officialBadge: '官方',
      },
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
      editedAt: null,
    });

    const edited = serializePost({
      ...row,
      updated_at: '2026-01-02T03:04:05.000Z',
      reply_policy: 'following',
    });
    assert.equal(edited.updatedAt, '2026-01-02T03:04:05.000Z');
    assert.equal(edited.replyPolicy, 'following');
  });

  it('serializePost includes repostedBy metadata and quotedPost summary when provided', () => {
    const row: PostRow = {
      id: 'post-2',
      author_id: 'user-1',
      content: 'Quote content',
      image_url: '',
      tags_json: '[]',
      quoted_post_id: 'post-orig',
      likes_count: 1,
      comments_count: 0,
      reposts_count: 2,
      quotes_count: 3,
      created_at: '2026-01-01T00:00:00.000Z',
      author_nickname: 'Author',
      author_avatar_seed: 'seed-1',
      reposted_by_id: 'user-2',
      reposted_by_nickname: 'Reposter',
      reposted_by_avatar_seed: 'seed-2',
      reposted_by_avatar_url: '',
      reposted_at: '2026-01-02T00:00:00.000Z',
    };

    const serialized = serializePost(
      row,
      [],
      null,
      buildUnavailableQuotedPost('post-orig'),
      true,
    );

    assert.equal(serialized.repostsCount, 2);
    assert.equal(serialized.quotesCount, 3);
    assert.equal(serialized.repostedByMe, true);
    assert.deepEqual(serialized.repostedBy, {
      userId: 'user-2',
      nickname: 'Reposter',
      avatarSeed: 'seed-2',
      avatarUrl: '',
      repostedAt: '2026-01-02T00:00:00.000Z',
    });
    assert.equal(serialized.quotedPost?.unavailable, true);
    assert.equal(serialized.quotedPost?.id, 'post-orig');
  });

  it('hydratePosts short-circuits on empty input without touching D1', async () => {
    let called = false;
    const mockDb = {
      prepare() {
        called = true;
        throw new Error('should not be called');
      },
      batch() {
        called = true;
        throw new Error('should not be called');
      },
    } as unknown as D1Database;

    const result = await hydratePosts(mockDb, []);
    assert.deepEqual(result, []);
    assert.equal(called, false);
  });

  it('parsePostImages parses images_json and falls back to legacy image_url when empty', () => {
    assert.deepEqual(
      parsePostImages(
        JSON.stringify([
          { url: '/api/uploads/img_0001', alt: '  第一张截图  ' },
          { url: 'https://example.com/2.png', alt: '' },
        ]),
        '/api/uploads/img_0001',
      ),
      [
        { url: '/api/uploads/img_0001', alt: '第一张截图' },
        { url: 'https://example.com/2.png', alt: '' },
      ],
    );

    // Legacy single-image post with default '[]' images_json
    assert.deepEqual(parsePostImages('[]', '/api/uploads/legacy01'), [
      { url: '/api/uploads/legacy01', alt: '' },
    ]);

    // Malformed images_json falls back to image_url
    assert.deepEqual(
      parsePostImages('{bad json', 'https://example.com/a.jpg'),
      [{ url: 'https://example.com/a.jpg', alt: '' }],
    );

    // Caps at MAX_POST_IMAGES (4)
    const fiveItems = Array.from({ length: 5 }, (_, i) => ({
      url: `/api/uploads/img000${i}`,
      alt: `alt-${i}`,
    }));
    assert.equal(
      parsePostImages(JSON.stringify(fiveItems), '').length,
      MAX_POST_IMAGES,
    );
  });

  it('serializePost returns structured images from images_json and falls back to legacy image_url', () => {
    const baseRow: PostRow = {
      id: 'post-img-1',
      author_id: 'user-1',
      content: 'Multi image post',
      image_url: '/api/uploads/legacy01',
      images_json: '[]',
      tags_json: '[]',
      likes_count: 0,
      comments_count: 0,
      created_at: '2026-01-01T00:00:00.000Z',
      author_nickname: 'Tester',
      author_avatar_seed: 'seed-1',
    };

    const legacySerialized = serializePost(baseRow);
    assert.equal(legacySerialized.imageUrl, '/api/uploads/legacy01');
    assert.deepEqual(legacySerialized.images, [
      { url: '/api/uploads/legacy01', alt: '' },
    ]);

    const multiSerialized = serializePost({
      ...baseRow,
      image_url: '/api/uploads/pic0001',
      images_json: JSON.stringify([
        { url: '/api/uploads/pic0001', alt: '界面重构前' },
        { url: '/api/uploads/pic0002', alt: '界面重构后' },
      ]),
    });
    assert.equal(multiSerialized.imageUrl, '/api/uploads/pic0001');
    assert.deepEqual(multiSerialized.images, [
      { url: '/api/uploads/pic0001', alt: '界面重构前' },
      { url: '/api/uploads/pic0002', alt: '界面重构后' },
    ]);
  });

  it('sanitizePostImages validates counts, URLs, alt trimming/length, and legacy imageUrl fallback', () => {
    // Valid multi-image payload
    const valid = sanitizePostImages([
      { url: ' /api/uploads/abc123 ', alt: '  核心指标面板  ' },
      { url: 'https://example.com/chart.png', alt: '   ' },
    ]);
    assert.equal(valid.ok, true);
    if (valid.ok) {
      assert.equal(valid.primaryImageUrl, '/api/uploads/abc123');
      assert.deepEqual(valid.images, [
        { url: '/api/uploads/abc123', alt: '核心指标面板' },
        { url: 'https://example.com/chart.png', alt: '' },
      ]);
    }

    // Rejects > 4 images
    const tooMany = sanitizePostImages(
      Array.from({ length: 5 }, (_, i) => ({
        url: `/api/uploads/pic000${i}`,
        alt: '',
      })),
    );
    assert.equal(tooMany.ok, false);

    // Rejects invalid or empty URL inside images array
    assert.equal(
      sanitizePostImages([{ url: 'javascript:alert(1)', alt: '' }]).ok,
      false,
    );
    assert.equal(sanitizePostImages([{ url: '   ', alt: 'empty' }]).ok, false);

    // Rejects alt > 1000 chars
    const longAlt = 'a'.repeat(MAX_IMAGE_ALT_LENGTH + 1);
    assert.equal(
      sanitizePostImages([{ url: '/api/uploads/abc123', alt: longAlt }]).ok,
      false,
    );

    // Accepts alt === 1000 chars
    const exactAlt = 'a'.repeat(MAX_IMAGE_ALT_LENGTH);
    assert.equal(
      sanitizePostImages([{ url: '/api/uploads/abc123', alt: exactAlt }]).ok,
      true,
    );

    // Legacy imageUrl-only compatibility
    const legacy = sanitizePostImages(undefined, '/api/uploads/legacy99');
    assert.equal(legacy.ok, true);
    if (legacy.ok) {
      assert.equal(legacy.primaryImageUrl, '/api/uploads/legacy99');
      assert.deepEqual(legacy.images, [
        { url: '/api/uploads/legacy99', alt: '' },
      ]);
    }
  });

  it('sanitizeContentWarning and sanitizeIsSensitive validate and normalize inputs', () => {
    assert.deepEqual(sanitizeContentWarning(undefined), {
      ok: true,
      value: '',
    });
    assert.deepEqual(sanitizeContentWarning(null), { ok: true, value: '' });
    assert.deepEqual(sanitizeContentWarning('  电影结局剧透  '), {
      ok: true,
      value: '电影结局剧透',
    });

    const exact = 'a'.repeat(MAX_CONTENT_WARNING_LENGTH);
    assert.deepEqual(sanitizeContentWarning(exact), {
      ok: true,
      value: exact,
    });

    const tooLong = 'a'.repeat(MAX_CONTENT_WARNING_LENGTH + 1);
    const tooLongRes = sanitizeContentWarning(tooLong);
    assert.equal(tooLongRes.ok, false);
    if (!tooLongRes.ok) {
      assert.match(tooLongRes.error, /100/);
    }

    assert.equal(sanitizeContentWarning(123).ok, false);

    assert.deepEqual(sanitizeIsSensitive(undefined), {
      ok: true,
      value: false,
    });
    assert.deepEqual(sanitizeIsSensitive(true), { ok: true, value: true });
    assert.deepEqual(sanitizeIsSensitive(false), { ok: true, value: false });
    assert.equal(sanitizeIsSensitive('true').ok, false);
  });

  it('serializePost and serializeQuotedPost preserve contentWarning and isSensitive', () => {
    const serialized = serializePost({
      id: 'post-cw-1',
      author_id: 'user-1',
      content: 'Spoiler body',
      image_url: '/api/uploads/img0001',
      images_json: JSON.stringify([{ url: '/api/uploads/img0001', alt: '' }]),
      tags_json: '[]',
      content_warning: '剧透警告',
      is_sensitive: 1,
      likes_count: 0,
      comments_count: 0,
      created_at: '2026-01-01T00:00:00.000Z',
      author_nickname: 'Tester',
      author_avatar_seed: 'seed-1',
    });
    assert.equal(serialized.contentWarning, '剧透警告');
    assert.equal(serialized.isSensitive, true);

    const quoted = serializeQuotedPost({
      id: 'post-cw-1',
      author_id: 'user-1',
      content: 'Spoiler body',
      image_url: '/api/uploads/img0001',
      tags_json: '[]',
      content_warning: '剧透警告',
      is_sensitive: 1,
      created_at: '2026-01-01T00:00:00.000Z',
      author_nickname: 'Tester',
      author_avatar_seed: 'seed-1',
    });
    assert.equal(quoted.contentWarning, '剧透警告');
    assert.equal(quoted.isSensitive, true);
  });

  it('serializeQuotedPost exposes full images array, imageUrl fallback, and editedAt', () => {
    const multiRow: QuotedPostRow = {
      id: 'quoted-multi-1',
      author_id: 'user-9',
      content: '包含多张截图的原动态 #多图',
      image_url: '/api/uploads/q1',
      images_json: JSON.stringify([
        { url: '/api/uploads/q1', alt: '第一张架构图' },
        { url: '/api/uploads/q2', alt: '第二张监控图' },
        { url: '/api/uploads/q3', alt: '' },
      ]),
      tags_json: '["多图"]',
      created_at: '2026-02-01T00:00:00.000Z',
      edited_at: '2026-02-01T01:30:00.000Z',
      author_nickname: 'ArchAuthor',
      author_avatar_seed: 'seed-9',
      author_avatar_url: '',
      author_is_official: 0,
    };

    const serializedMulti = serializeQuotedPost(multiRow);
    assert.equal(serializedMulti.imageUrl, '/api/uploads/q1');
    assert.deepEqual(serializedMulti.images, [
      { url: '/api/uploads/q1', alt: '第一张架构图' },
      { url: '/api/uploads/q2', alt: '第二张监控图' },
      { url: '/api/uploads/q3', alt: '' },
    ]);
    assert.equal(serializedMulti.editedAt, '2026-02-01T01:30:00.000Z');

    // Legacy single image_url row without images_json
    const legacyRow: QuotedPostRow = {
      ...multiRow,
      id: 'quoted-legacy-1',
      image_url: '/api/uploads/legacy-q',
      images_json: null,
      edited_at: null,
    };
    const serializedLegacy = serializeQuotedPost(legacyRow);
    assert.equal(serializedLegacy.imageUrl, '/api/uploads/legacy-q');
    assert.deepEqual(serializedLegacy.images, [
      { url: '/api/uploads/legacy-q', alt: '' },
    ]);
    assert.equal(serializedLegacy.editedAt, null);

    // Unavailable quoted post includes empty images and null editedAt
    const unavailable = buildUnavailableQuotedPost('deleted-id');
    assert.deepEqual(unavailable.images, []);
    assert.equal(unavailable.editedAt, null);
  });

  it('buildQuotedPostsStatementsForIds selects images_json, content_warning, is_sensitive, and edited_at', () => {
    const capturedSql: string[] = [];
    const mockDb = {
      prepare(sql: string) {
        capturedSql.push(sql);
        return {
          bind(..._args: unknown[]) {
            return { sql };
          },
        };
      },
    } as unknown as D1Database;

    const stmts = buildQuotedPostsStatementsForIds(mockDb, [
      'post-a',
      'post-b',
      'post-a',
    ]);
    assert.equal(stmts.length, 1);
    assert.equal(capturedSql.length, 1);
    assert.match(capturedSql[0], /p\.images_json/);
    assert.match(capturedSql[0], /p\.content_warning/);
    assert.match(capturedSql[0], /p\.is_sensitive/);
    assert.match(capturedSql[0], /p\.edited_at/);
  });

  it('buildPostSelectQuery supports COUNT(*) OVER() AS total_count and serializePost does not leak total_count', () => {
    const sql = buildPostSelectQuery({
      includeViewerState: false,
      extraSelectSql: 'COUNT(*) OVER() AS total_count',
      whereClause: "WHERE p.content LIKE ? ESCAPE '\\'",
      orderByClause: 'ORDER BY p.created_at DESC',
      limitClause: 'LIMIT ? OFFSET ?',
    });
    assert.match(sql, /COUNT\(\*\) OVER\(\) AS total_count/);

    const serialized = serializePost({
      id: 'post-win-1',
      author_id: 'user-1',
      content: 'Window count test',
      image_url: '',
      tags_json: '[]',
      likes_count: 0,
      comments_count: 0,
      created_at: '2026-01-01T00:00:00.000Z',
      author_nickname: 'Tester',
      author_avatar_seed: 'seed-1',
      total_count: 42,
    } as PostRow);
    assert.equal('total_count' in serialized, false);
  });

  it('resolveMentionedUsers batches indexed nickname_lower queries and chunks >50 tokens under D1 100-param limit', async () => {
    const executedStatements: Array<{ sql: string; params: unknown[] }> = [];
    let batchCount = 0;

    const mockDb = {
      prepare(sql: string) {
        return {
          bind(...params: unknown[]) {
            return { sql, params };
          },
        };
      },
      async batch(stmts: Array<{ sql: string; params: unknown[] }>) {
        batchCount += 1;
        for (const stmt of stmts) {
          executedStatements.push(stmt);
        }
        return stmts.map((stmt) => {
          if (
            stmt.sql.includes('u.nickname_lower') &&
            stmt.params.includes('user_1')
          ) {
            return {
              results: [
                {
                  id: 'u-1',
                  nickname: 'User_1',
                  created_at: '2026-01-01T00:00:00.000Z',
                  is_official: 0,
                  is_feedback_account: 0,
                  official_badge: '',
                  official_handle: '',
                },
              ],
            };
          }
          return { results: [] };
        });
      },
    } as unknown as D1Database;

    const tokens = Array.from({ length: 65 }, (_, i) => `User_${i}`);
    const resolved = await resolveMentionedUsers(mockDb, tokens);

    assert.equal(batchCount, 1);
    assert.equal(resolved.length, 1);
    assert.equal(resolved[0]?.userId, 'u-1');

    // Every statement stays safely under D1's 100-param limit and never uses LOWER(u.nickname)
    assert.ok(executedStatements.length >= 4);
    for (const stmt of executedStatements) {
      assert.doesNotMatch(stmt.sql, /LOWER\(u\.nickname\)/i);
      assert.ok(
        stmt.params.length <= 80,
        `expected <= 80 bound params per statement, got ${stmt.params.length}`,
      );
    }
    assert.ok(
      executedStatements.some((s) => s.sql.includes('u.nickname_lower IN')),
    );
  });

  it('GET /api/posts skips separate countQuery for keyword search at offset=0, falls back on deep empty page, and short-circuits missing author', async () => {
    invalidateSiteNameCache();
    const app = new Hono<AppEnv>();
    app.route('/api/posts', postRoutes);

    const makeMockEnv = (opts: {
      listRows: Array<Record<string, unknown>>;
      fallbackTotal?: number;
      matchedAuthor?: boolean;
    }) => {
      const executedSql: string[] = [];
      const mockDb = {
        prepare(sql: string) {
          const stmt = {
            sql,
            params: [] as unknown[],
            bind(...params: unknown[]) {
              stmt.params = params;
              return stmt;
            },
            async all() {
              executedSql.push(sql);
              if (sql.includes('FROM posts p')) {
                return { results: opts.listRows };
              }
              return { results: [] };
            },
            async first() {
              executedSql.push(sql);
              if (sql.includes('SELECT COUNT(*) AS total')) {
                return { total: opts.fallbackTotal ?? 0 };
              }
              return null;
            },
          };
          return stmt;
        },
        async batch(stmts: Array<{ sql: string; params: unknown[] }>) {
          return stmts.map((stmt) => {
            executedSql.push(stmt.sql);
            if (stmt.sql.includes('FROM admin_config')) {
              return { results: [{ site_name: 'TestSite' }] };
            }
            if (
              stmt.sql.includes('FROM users WHERE nickname_lower') &&
              opts.matchedAuthor
            ) {
              return { results: [{ id: 'u-1', nickname_lower: 'alice' }] };
            }
            if (
              stmt.sql.includes('FROM posts p') &&
              !stmt.sql.includes('SELECT COUNT(*) AS total')
            ) {
              return { results: opts.listRows };
            }
            return { results: [] };
          });
        },
      } as unknown as D1Database;

      return {
        executedSql,
        env: {
          DB: mockDb,
          ASSETS: {
            fetch: async () => new Response('Not Found', { status: 404 }),
          },
        } as unknown as AppEnv['Bindings'],
      };
    };

    // 1. Keyword search at offset=0: single scan with COUNT(*) OVER(), zero separate COUNT(*) queries
    const kwPage1 = makeMockEnv({
      listRows: [
        {
          id: 'p-1',
          author_id: 'u-1',
          content: 'hello world',
          image_url: '',
          tags_json: '[]',
          likes_count: 0,
          comments_count: 0,
          created_at: '2026-01-01T00:00:00.000Z',
          author_nickname: 'Alice',
          author_avatar_seed: 'seed',
          total_count: 7,
        },
      ],
    });
    const res1 = await app.request(
      'http://localhost/api/posts?q=hello&limit=2&offset=0',
      {},
      kwPage1.env,
    );
    assert.equal(res1.status, 200);
    const body1 = (await res1.json()) as { posts: unknown[]; total: number };
    assert.equal(body1.total, 7);
    assert.equal(body1.posts.length, 1);
    assert.ok(
      kwPage1.executedSql.some((s) =>
        s.includes('COUNT(*) OVER() AS total_count'),
      ),
    );
    assert.equal(
      kwPage1.executedSql.some((s) => s.includes('SELECT COUNT(*) AS total')),
      false,
    );

    // 2. Keyword search at offset=10 with empty page: falls back to countQuery once
    const kwDeep = makeMockEnv({ listRows: [], fallbackTotal: 7 });
    const res2 = await app.request(
      'http://localhost/api/posts?q=hello&limit=2&offset=10',
      {},
      kwDeep.env,
    );
    assert.equal(res2.status, 200);
    const body2 = (await res2.json()) as { posts: unknown[]; total: number };
    assert.equal(body2.total, 7);
    assert.equal(body2.posts.length, 0);
    assert.equal(
      kwDeep.executedSql.filter((s) => s.includes('SELECT COUNT(*) AS total'))
        .length,
      1,
    );

    // 3. Missing author short-circuits before querying posts
    invalidateSiteNameCache();
    const missingAuthor = makeMockEnv({ listRows: [], matchedAuthor: false });
    const res3 = await app.request(
      'http://localhost/api/posts?author=nobody',
      {},
      missingAuthor.env,
    );
    assert.equal(res3.status, 200);
    const body3 = (await res3.json()) as {
      posts: unknown[];
      total: number;
      hasMore: boolean;
      siteName: string;
    };
    assert.deepEqual(body3, {
      posts: [],
      total: 0,
      hasMore: false,
      siteName: 'TestSite',
    });
    assert.equal(
      missingAuthor.executedSql.some((s) => s.includes('FROM posts')),
      false,
    );
    invalidateSiteNameCache();
  });

  it('buildPostSelectQuery projects reposted_by_me via LEFT JOIN post_reposts and enrichment EXISTS flags', () => {
    const authSql = buildPostSelectQuery({
      includeViewerState: true,
      whereClause: 'WHERE p.id = ?',
    });
    assert.match(
      authSql,
      /CASE WHEN pr_me\.user_id IS NOT NULL THEN 1 ELSE 0 END AS reposted_by_me/,
    );
    assert.match(
      authSql,
      /LEFT JOIN post_reposts pr_me ON pr_me\.post_id = p\.id AND pr_me\.user_id = \?/,
    );
    assert.match(authSql, /AS has_mentions/);
    assert.match(authSql, /AS has_feedback_ticket/);
    assert.match(authSql, /AS has_poll/);

    const anonSql = buildPostSelectQuery({
      includeViewerState: false,
    });
    assert.match(anonSql, /0 AS reposted_by_me/);
    assert.doesNotMatch(anonSql, /LEFT JOIN post_reposts pr_me/);
  });

  it('hydratePosts skips D1 completely when enrichment flags are 0 and reads row.reposted_by_me directly', async () => {
    let dbTouched = false;
    const mockDb = {
      prepare() {
        dbTouched = true;
        throw new Error('should not be called');
      },
      batch() {
        dbTouched = true;
        throw new Error('should not be called');
      },
    } as unknown as D1Database;

    const rows: PostRow[] = [
      {
        id: 'post-clean-1',
        author_id: 'user-1',
        content: 'Plain post',
        image_url: '',
        tags_json: '[]',
        likes_count: 1,
        comments_count: 0,
        created_at: '2026-01-01T00:00:00.000Z',
        author_nickname: 'Tester',
        author_avatar_seed: 'seed-1',
        liked_by_me: 1,
        bookmarked_by_me: 0,
        reposted_by_me: 1,
        has_mentions: 0,
        has_feedback_ticket: 0,
        has_poll: 0,
      },
    ];

    const result = await hydratePosts(mockDb, rows, 'viewer-1');
    assert.equal(dbTouched, false);
    assert.equal(result.length, 1);
    assert.equal(result[0].repostedByMe, true);
    assert.equal(result[0].likedByMe, true);
    assert.equal(result[0].bookmarkedByMe, false);
  });

  it('fetchPostEnrichments never queries post_reposts even when viewerId is passed', async () => {
    const preparedSql: string[] = [];
    const mockDb = {
      prepare(sql: string) {
        preparedSql.push(sql);
        return {
          bind(..._args: unknown[]) {
            return { sql };
          },
        };
      },
      async batch(stmts: unknown[]) {
        return stmts.map(() => ({ results: [] }));
      },
    } as unknown as D1Database;

    await fetchPostEnrichments(mockDb, ['p1', 'p2'], {
      viewerId: 'viewer-1',
      mentionPostIds: ['p1'],
      ticketPostIds: [],
      pollPostIds: [],
      quotedPostIds: [],
    });

    assert.equal(preparedSql.length, 1);
    assert.match(preparedSql[0], /FROM post_mentions/);
    assert.equal(
      preparedSql.some((s) => s.includes('post_reposts')),
      false,
    );
  });

  it('hydratePosts merges reply rule list queries into a single db.batch round-trip and preserves privacy/deleted fallback', async () => {
    const listRecords = new Map<string, ReplyRuleListRecord>([
      [
        'list-pub',
        {
          id: 'list-pub',
          owner_id: 'author-1',
          name: '公开列表',
          visibility: 'public',
        },
      ],
      [
        'list-priv',
        {
          id: 'list-priv',
          owner_id: 'author-1',
          name: '私密好友',
          visibility: 'private',
        },
      ],
    ]);

    const makeMockDb = () => {
      let batchCalls = 0;
      let standaloneAllCalls = 0;
      const batchedSql: string[][] = [];

      const db = {
        prepare(sql: string) {
          return {
            bind(...params: unknown[]) {
              return {
                sql,
                params,
                async all() {
                  standaloneAllCalls += 1;
                  throw new Error(
                    `Unexpected standalone .all() call for SQL: ${sql}`,
                  );
                },
              };
            },
          };
        },
        async batch(stmts: Array<{ sql: string; params: unknown[] }>) {
          batchCalls += 1;
          batchedSql.push(stmts.map((s) => s.sql));
          return stmts.map((stmt) => {
            if (stmt.sql.includes('FROM user_lists')) {
              const rows = stmt.params
                .map((id) => listRecords.get(String(id)))
                .filter((r): r is ReplyRuleListRecord => Boolean(r));
              return { results: rows };
            }
            return { results: [] };
          });
        },
      } as unknown as D1Database;

      return {
        db,
        getStats: () => ({ batchCalls, standaloneAllCalls, batchedSql }),
      };
    };

    const rowWithMentionsAndLists: PostRow = {
      id: 'post-rr-1',
      author_id: 'author-1',
      content: 'List reply rules post',
      image_url: '',
      tags_json: '[]',
      likes_count: 0,
      comments_count: 0,
      created_at: '2026-01-01T00:00:00.000Z',
      author_nickname: 'Author1',
      author_avatar_seed: 'seed-1',
      has_mentions: 1,
      has_feedback_ticket: 0,
      has_poll: 0,
      reply_policy: 'following',
      reply_rules_json: JSON.stringify([
        { type: 'list', listId: 'list-pub' },
        { type: 'list', listId: 'list-priv' },
        { type: 'list', listId: 'list-deleted' },
      ]),
    };

    // 1. Non-author viewer with mentions + list rules: single db.batch containing both post_mentions and user_lists
    const nonAuthorMock = makeMockDb();
    const nonAuthorPosts = await hydratePosts(
      nonAuthorMock.db,
      [rowWithMentionsAndLists],
      'viewer-2',
    );
    const nonAuthorStats = nonAuthorMock.getStats();
    assert.equal(nonAuthorStats.batchCalls, 1);
    assert.equal(nonAuthorStats.standaloneAllCalls, 0);
    assert.equal(
      nonAuthorStats.batchedSql[0].some((s) =>
        s.includes('FROM post_mentions'),
      ),
      true,
    );
    assert.equal(
      nonAuthorStats.batchedSql[0].some((s) => s.includes('FROM user_lists')),
      true,
    );
    assert.deepEqual(nonAuthorPosts[0].replyRules, [
      { type: 'list', listId: 'list-pub', listName: '公开列表' },
      { type: 'list', listId: 'list-priv', listPrivate: true },
    ]);

    // 2. Author viewing own post with NO other enrichments (only replyRuleListIds triggers fetchPostEnrichments)
    const authorOnlyListRow: PostRow = {
      ...rowWithMentionsAndLists,
      id: 'post-rr-2',
      has_mentions: 0,
    };
    const authorMock = makeMockDb();
    const authorPosts = await hydratePosts(
      authorMock.db,
      [authorOnlyListRow],
      'author-1',
    );
    const authorStats = authorMock.getStats();
    assert.equal(authorStats.batchCalls, 1);
    assert.equal(authorStats.standaloneAllCalls, 0);
    assert.equal(authorStats.batchedSql[0].length, 1);
    assert.match(authorStats.batchedSql[0][0], /FROM user_lists/);
    assert.deepEqual(authorPosts[0].replyRules, [
      { type: 'list', listId: 'list-pub', listName: '公开列表' },
      {
        type: 'list',
        listId: 'list-priv',
        listName: '私密好友',
        listPrivate: true,
      },
    ]);
  });

  it('hydratePosts and fetchReplyRuleListsMap batch >50 list IDs into a single db.batch round-trip', async () => {
    const totalLists = 60;
    const allListRecords = new Map<string, ReplyRuleListRecord>();
    for (let i = 1; i <= totalLists; i += 1) {
      const id = `list_${i}`;
      allListRecords.set(id, {
        id,
        owner_id: 'author-1',
        name: `列表 ${i}`,
        visibility: 'public',
      });
    }

    let batchCalls = 0;
    let standaloneAllCalls = 0;
    const chunkSizes: number[] = [];

    const mockDb = {
      prepare(sql: string) {
        return {
          bind(...params: unknown[]) {
            return {
              sql,
              params,
              async all() {
                standaloneAllCalls += 1;
                throw new Error('Unexpected serial .all() call');
              },
            };
          },
        };
      },
      async batch(stmts: Array<{ sql: string; params: unknown[] }>) {
        batchCalls += 1;
        return stmts.map((stmt) => {
          assert.match(stmt.sql, /FROM user_lists/);
          chunkSizes.push(stmt.params.length);
          const rows = stmt.params
            .map((id) => allListRecords.get(String(id)))
            .filter((r): r is ReplyRuleListRecord => Boolean(r));
          return { results: rows };
        });
      },
    } as unknown as D1Database;

    // 12 posts * 5 unique lists each = 60 unique list IDs (>50 chunk size)
    const rows: PostRow[] = Array.from({ length: 12 }, (_, postIdx) => {
      const start = postIdx * 5 + 1;
      const rules = Array.from({ length: 5 }, (_, j) => ({
        type: 'list' as const,
        listId: `list_${start + j}`,
      }));
      return {
        id: `post-chunk-${postIdx + 1}`,
        author_id: 'author-1',
        content: `Post ${postIdx + 1}`,
        image_url: '',
        tags_json: '[]',
        likes_count: 0,
        comments_count: 0,
        created_at: '2026-01-01T00:00:00.000Z',
        author_nickname: 'Author1',
        author_avatar_seed: 'seed-1',
        has_mentions: 0,
        has_feedback_ticket: 0,
        has_poll: 0,
        reply_policy: 'following',
        reply_rules_json: JSON.stringify(rules),
      };
    });

    const hydrated = await hydratePosts(mockDb, rows, null);
    assert.equal(batchCalls, 1);
    assert.equal(standaloneAllCalls, 0);
    assert.deepEqual(chunkSizes, [50, 10]);
    assert.equal(hydrated.length, 12);
    assert.deepEqual(hydrated[0].replyRules?.[0], {
      type: 'list',
      listId: 'list_1',
      listName: '列表 1',
    });
    assert.deepEqual(hydrated[11].replyRules?.[4], {
      type: 'list',
      listId: 'list_60',
      listName: '列表 60',
    });

    // Also verify fetchReplyRuleListsMap directly batches >50 IDs (deduplicating duplicates & empty strings)
    batchCalls = 0;
    chunkSizes.length = 0;
    const idsWithDupes = [
      '',
      ...Array.from({ length: totalLists }, (_, i) => `list_${i + 1}`),
      'list_1',
      'list_60',
    ];
    const directMap = await fetchReplyRuleListsMap(mockDb, idsWithDupes);
    assert.equal(batchCalls, 1);
    assert.equal(standaloneAllCalls, 0);
    assert.deepEqual(chunkSizes, [50, 10]);
    assert.equal(directMap.size, totalLists);
    assert.equal(directMap.get('list_60')?.name, '列表 60');

    // Empty input produces zero statements and zero DB calls
    batchCalls = 0;
    assert.deepEqual(buildReplyRuleListsStatements(mockDb, []), []);
    const emptyMap = await fetchReplyRuleListsMap(mockDb, ['', '']);
    assert.equal(emptyMap.size, 0);
    assert.equal(batchCalls, 0);
  });

  it('hydratePosts keeps zero D1 queries when reply_rules_json has only non-list rules and no other enrichments', async () => {
    let dbTouched = false;
    const mockDb = {
      prepare() {
        dbTouched = true;
        throw new Error('should not be called');
      },
      batch() {
        dbTouched = true;
        throw new Error('should not be called');
      },
    } as unknown as D1Database;

    const rows: PostRow[] = [
      {
        id: 'post-non-list-rules-1',
        author_id: 'author-1',
        content: 'Followers only',
        image_url: '',
        tags_json: '[]',
        likes_count: 0,
        comments_count: 0,
        created_at: '2026-01-01T00:00:00.000Z',
        author_nickname: 'Author1',
        author_avatar_seed: 'seed-1',
        has_mentions: 0,
        has_feedback_ticket: 0,
        has_poll: 0,
        reply_policy: 'following',
        reply_rules_json: JSON.stringify([
          { type: 'followers' },
          { type: 'mentioned' },
        ]),
      },
    ];

    const result = await hydratePosts(mockDb, rows, null);
    assert.equal(dbTouched, false);
    assert.deepEqual(result[0].replyRules, [
      { type: 'followers' },
      { type: 'mentioned' },
    ]);
  });

  it('buildCommentMentionsStatementsForCommentIds splits into indexed comment and reply queries per chunk of 20', () => {
    const captured: Array<{ sql: string; params: unknown[] }> = [];
    const mockDb = {
      prepare(sql: string) {
        return {
          bind(...params: unknown[]) {
            captured.push({ sql, params });
            return { sql, params };
          },
        };
      },
    } as unknown as D1Database;

    const commentIds = Array.from({ length: 25 }, (_, i) => `cm_${i + 1}`);
    const stmts = buildCommentMentionsStatementsForCommentIds(
      mockDb,
      'post_1',
      commentIds,
    );

    // 25 IDs -> 2 chunks (20 + 5) * 2 statements per chunk = 4 statements
    assert.equal(stmts.length, 4);
    assert.equal(captured.length, 4);
    for (const item of captured) {
      assert.ok(
        item.params.length <= 21,
        `Expected <= 21 bound params, got ${item.params.length}`,
      );
      assert.doesNotMatch(item.sql, /\bOR\b/i);
      assert.doesNotMatch(item.sql, /\bIN\s*\(\s*SELECT\b/i);
    }
    assert.match(captured[0].sql, /cm\.target_type = 'comment'/);
    assert.match(captured[1].sql, /FROM comment_replies r/);
    assert.match(captured[1].sql, /cm\.target_type = 'reply'/);
  });
});

describe('Comment pagination indexes, EXPLAIN QUERY PLAN, and per-comment reply cap', () => {
  const app = new Hono<AppEnv>();
  app.route('/api/posts', postRoutes);

  let disposeProxy: () => Promise<void>;
  let db: D1Database;

  const prefix = `pq_${Date.now()}`;
  const authorId = `${prefix}_author`;
  const mentionedId = `${prefix}_mentioned`;
  const postId = `${prefix}_post`;
  const now = '2026-07-01T00:00:00.000Z';

  async function explainPlan(
    sql: string,
    params: unknown[],
  ): Promise<string[]> {
    const res = await db
      .prepare(`EXPLAIN QUERY PLAN ${sql}`)
      .bind(...params)
      .all<{ detail: string }>();
    return (res.results ?? []).map((r) => String(r.detail));
  }

  before(async () => {
    const proxy = await getPlatformProxy<{ DB: D1Database }>({
      configPath: path.resolve(process.cwd(), 'wrangler.toml'),
    });
    db = proxy.env.DB;
    disposeProxy = proxy.dispose;

    await db.batch([
      db
        .prepare(
          `INSERT INTO users (id, email, nickname, nickname_lower, avatar_seed, created_at, updated_at)
           VALUES (?, ?, 'PQAuthor', 'pqauthor', 'seed_a', ?, ?),
                  (?, ?, 'PQMentioned', 'pqmentioned', 'seed_m', ?, ?)`,
        )
        .bind(
          authorId,
          `${authorId}@example.com`,
          now,
          now,
          mentionedId,
          `${mentionedId}@example.com`,
          now,
          now,
        ),
      db
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, tags_json, likes_count, comments_count, created_at, updated_at)
           VALUES (?, ?, 'Index & reply cap test post', '', '[]', 0, 5, ?, ?)`,
        )
        .bind(postId, authorId, now, now),
    ]);

    // Seed 5 comments sharing identical created_at to verify (created_at, id) tie-breaker cursor
    const commentIds = ['c_01', 'c_02', 'c_03', 'c_04', 'c_05'].map(
      (suffix) => `${prefix}_${suffix}`,
    );
    const seedStmts: D1PreparedStatement[] = commentIds.map((cid, idx) =>
      db
        .prepare(
          `INSERT INTO comments (id, post_id, author_id, content, created_at)
           VALUES (?, ?, ?, ?, ?)`,
        )
        .bind(cid, postId, authorId, `Tie-break comment #${idx + 1}`, now),
    );

    // Mention on comment #1
    seedStmts.push(
      db
        .prepare(
          `INSERT INTO comment_mentions (target_type, target_id, post_id, mentioned_user_id, matched_text, created_at)
           VALUES ('comment', ?, ?, ?, 'PQMentioned', ?)`,
        )
        .bind(commentIds[0], postId, mentionedId, now),
    );

    // Seed MAX_REPLIES_PER_COMMENT + 5 replies on comment #1 to test per-comment cap
    const totalReplies = MAX_REPLIES_PER_COMMENT + 5;
    for (let i = 1; i <= totalReplies; i += 1) {
      const rid = `${prefix}_rep_${String(i).padStart(3, '0')}`;
      const mins = Math.floor(i / 60);
      const secs = i % 60;
      const rts = `2026-07-01T01:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.000Z`;
      seedStmts.push(
        db
          .prepare(
            `INSERT INTO comment_replies (id, comment_id, post_id, author_id, reply_to_user_id, content, created_at)
             VALUES (?, ?, ?, ?, NULL, ?, ?)`,
          )
          .bind(rid, commentIds[0], postId, authorId, `Reply #${i}`, rts),
      );
    }

    // Mention on reply #1
    seedStmts.push(
      db
        .prepare(
          `INSERT INTO comment_mentions (target_type, target_id, post_id, mentioned_user_id, matched_text, created_at)
           VALUES ('reply', ?, ?, ?, 'PQMentioned', ?)`,
        )
        .bind(`${prefix}_rep_001`, postId, mentionedId, now),
    );

    await db.batch(seedStmts);
  });

  after(async () => {
    try {
      await db.batch([
        db
          .prepare('DELETE FROM comment_mentions WHERE post_id = ?')
          .bind(postId),
        db
          .prepare('DELETE FROM comment_replies WHERE post_id = ?')
          .bind(postId),
        db.prepare('DELETE FROM comments WHERE post_id = ?').bind(postId),
        db.prepare('DELETE FROM posts WHERE id = ?').bind(postId),
        db
          .prepare('DELETE FROM users WHERE id IN (?, ?)')
          .bind(authorId, mentionedId),
      ]);
    } finally {
      await disposeProxy();
    }
  });

  it('EXPLAIN QUERY PLAN uses idx_comments_post_created_id without temp B-Tree for row-value cursor pagination', async () => {
    const plan = await explainPlan(
      `SELECT c.id, c.post_id, c.content, c.created_at,
              u.id AS author_id, u.nickname AS author_nickname, u.avatar_seed AS author_avatar_seed,
              COALESCE(up.avatar_url, '') AS author_avatar_url,
              CASE WHEN oa.user_id IS NOT NULL THEN 1 ELSE 0 END AS author_is_official,
              COALESCE(oa.badge_label, '') AS author_official_badge
       FROM comments c
       JOIN users u ON u.id = c.author_id
       LEFT JOIN user_profiles up ON up.user_id = u.id
       LEFT JOIN official_accounts oa ON oa.user_id = u.id
       WHERE c.post_id = ?
         AND (c.created_at, c.id) > (?, ?)
       ORDER BY c.created_at ASC, c.id ASC
       LIMIT ?`,
      [postId, now, `${prefix}_c_02`, 3],
    );
    const planText = plan.join('\n');
    assert.match(planText, /USING INDEX idx_comments_post_created_id/);
    assert.doesNotMatch(planText, /USE TEMP B-TREE FOR ORDER BY/i);
  });

  it('EXPLAIN QUERY PLAN uses target indexes for split comment/reply mentions and capped replies queries', async () => {
    const commentMentionsPlan = await explainPlan(
      `SELECT cm.target_type, cm.target_id, cm.mentioned_user_id, cm.matched_text,
              u.nickname,
              CASE WHEN oa.user_id IS NOT NULL THEN 1 ELSE 0 END AS is_official,
              COALESCE(oa.is_feedback_account, 0) AS is_feedback_account,
              COALESCE(oa.badge_label, '') AS official_badge
       FROM comment_mentions cm
       JOIN users u ON u.id = cm.mentioned_user_id
       LEFT JOIN official_accounts oa ON oa.user_id = u.id
       WHERE cm.target_type = 'comment'
         AND cm.target_id IN (?, ?)
         AND cm.post_id = ?
       ORDER BY is_official DESC, cm.created_at ASC`,
      [`${prefix}_c_01`, `${prefix}_c_02`, postId],
    );
    assert.match(
      commentMentionsPlan.join('\n'),
      /USING INDEX idx_comment_mentions_target/,
    );

    const replyMentionsPlan = await explainPlan(
      `SELECT cm.target_type, cm.target_id, cm.mentioned_user_id, cm.matched_text,
              u.nickname,
              CASE WHEN oa.user_id IS NOT NULL THEN 1 ELSE 0 END AS is_official,
              COALESCE(oa.is_feedback_account, 0) AS is_feedback_account,
              COALESCE(oa.badge_label, '') AS official_badge
       FROM comment_replies r
       CROSS JOIN comment_mentions cm
         ON cm.target_type = 'reply'
        AND cm.target_id = r.id
       JOIN users u ON u.id = cm.mentioned_user_id
       LEFT JOIN official_accounts oa ON oa.user_id = u.id
       WHERE r.comment_id IN (?, ?)
         AND cm.post_id = ?
       ORDER BY is_official DESC, cm.created_at ASC`,
      [`${prefix}_c_01`, `${prefix}_c_02`, postId],
    );
    const replyMentionsText = replyMentionsPlan.join('\n');
    assert.match(
      replyMentionsText,
      /USING COVERING INDEX idx_comment_replies_comment_created_id/,
    );
    assert.match(replyMentionsText, /USING INDEX idx_comment_mentions_target/);

    const cappedRepliesPlan = await explainPlan(
      `SELECT id, comment_id, post_id, content, created_at,
              author_id, author_nickname, author_avatar_seed, author_avatar_url,
              author_is_official, author_official_badge,
              reply_to_user_id, reply_to_nickname
       FROM (
         SELECT r.id, r.comment_id, r.post_id, r.content, r.created_at,
                u.id AS author_id, u.nickname AS author_nickname, u.avatar_seed AS author_avatar_seed,
                COALESCE(up.avatar_url, '') AS author_avatar_url,
                CASE WHEN oa.user_id IS NOT NULL THEN 1 ELSE 0 END AS author_is_official,
                COALESCE(oa.badge_label, '') AS author_official_badge,
                r.reply_to_user_id,
                ru.nickname AS reply_to_nickname,
                ROW_NUMBER() OVER (
                  PARTITION BY r.comment_id
                  ORDER BY r.created_at ASC, r.id ASC
                ) AS rn
         FROM comment_replies r
         JOIN users u ON u.id = r.author_id
         LEFT JOIN user_profiles up ON up.user_id = u.id
         LEFT JOIN official_accounts oa ON oa.user_id = u.id
         LEFT JOIN users ru ON ru.id = r.reply_to_user_id
         WHERE r.comment_id IN (?, ?)
       )
       WHERE rn <= ?`,
      [`${prefix}_c_01`, `${prefix}_c_02`, MAX_REPLIES_PER_COMMENT],
    );
    const cappedRepliesText = cappedRepliesPlan.join('\n');
    assert.match(
      cappedRepliesText,
      /USING INDEX idx_comment_replies_comment_created_id/,
    );
    assert.doesNotMatch(cappedRepliesText, /USE TEMP B-TREE FOR ORDER BY/i);
  });

  it('caps replies per comment at MAX_REPLIES_PER_COMMENT, hydrates comment/reply mentions, and paginates tie-breaker cursors cleanly', async () => {
    const detailRes = await app.fetch(
      new Request(`http://localhost/api/posts/${postId}?commentLimit=2`),
      { DB: db } as never,
    );
    assert.equal(detailRes.status, 200);
    const detailBody = (await detailRes.json()) as {
      comments: Array<{
        id: string;
        mentions: Array<{ userId: string }>;
        replies: Array<{ id: string; mentions: Array<{ userId: string }> }>;
      }>;
      commentPagination: {
        totalTopLevel: number;
        hasMore: boolean;
        nextCursor: string | null;
      };
    };

    assert.equal(detailBody.comments.length, 2);
    assert.equal(detailBody.comments[0].id, `${prefix}_c_01`);
    assert.equal(detailBody.comments[1].id, `${prefix}_c_02`);
    assert.equal(detailBody.comments[0].mentions.length, 1);
    assert.equal(detailBody.comments[0].mentions[0].userId, mentionedId);
    assert.equal(
      detailBody.comments[0].replies.length,
      MAX_REPLIES_PER_COMMENT,
    );
    assert.equal(detailBody.comments[0].replies[0].id, `${prefix}_rep_001`);
    assert.equal(
      detailBody.comments[0].replies[MAX_REPLIES_PER_COMMENT - 1].id,
      `${prefix}_rep_${String(MAX_REPLIES_PER_COMMENT).padStart(3, '0')}`,
    );
    assert.equal(detailBody.comments[0].replies[0].mentions.length, 1);
    assert.equal(
      detailBody.comments[0].replies[0].mentions[0].userId,
      mentionedId,
    );

    // Traverse remaining comments with identical created_at via row-value cursor
    const collected = detailBody.comments.map((cm) => cm.id);
    let cursor = detailBody.commentPagination.nextCursor;
    assert.ok(cursor);
    while (cursor) {
      const pageRes = await app.fetch(
        new Request(
          `http://localhost/api/posts/${postId}/comments?limit=2&cursor=${encodeURIComponent(cursor)}`,
        ),
        { DB: db } as never,
      );
      assert.equal(pageRes.status, 200);
      const pageBody = (await pageRes.json()) as {
        comments: Array<{ id: string }>;
        commentPagination: { hasMore: boolean; nextCursor: string | null };
      };
      for (const cm of pageBody.comments) {
        collected.push(cm.id);
      }
      cursor = pageBody.commentPagination.hasMore
        ? pageBody.commentPagination.nextCursor
        : null;
    }

    assert.deepEqual(collected, [
      `${prefix}_c_01`,
      `${prefix}_c_02`,
      `${prefix}_c_03`,
      `${prefix}_c_04`,
      `${prefix}_c_05`,
    ]);
  });

  it('truncatePostContentForList preserves surrogate pairs, Emoji ZWJ clusters, hashtags, mentions, and URLs', () => {
    const short = '短文测试 🚀 #React @Alice https://example.com';
    assert.deepEqual(truncatePostContentForList(short, 300), {
      content: short,
      truncated: false,
    });

    // Surrogate pair / ZWJ Emoji straddling the maxChars boundary must not be split
    const familyEmoji = '👨‍👩‍👧‍👦'; // 11 UTF-16 code units
    const emojiPrefix = 'a'.repeat(295);
    const emojiContent = `${emojiPrefix}${familyEmoji} 后续正文内容`;
    const emojiResult = truncatePostContentForList(emojiContent, 300);
    assert.equal(emojiResult.truncated, true);
    assert.equal(emojiResult.content, emojiPrefix);
    assert.equal(
      emojiResult.content.includes('\uFFFD'),
      false,
      'must not produce replacement chars',
    );
    const lastCode = emojiResult.content.charCodeAt(
      emojiResult.content.length - 1,
    );
    assert.equal(lastCode >= 0xd800 && lastCode <= 0xdbff, false);

    // Hashtag straddling the boundary must not be cut mid-tag
    const tagPrefix = 'a'.repeat(295);
    const tagContent = `${tagPrefix} #CloudflareWorkers 其余说明`;
    const tagResult = truncatePostContentForList(tagContent, 300);
    assert.equal(tagResult.truncated, true);
    assert.equal(tagResult.content, tagPrefix);
    assert.equal(tagResult.content.includes('#Cloud'), false);

    // Mention straddling the boundary must not be cut mid-mention
    const mentionPrefix = 'a'.repeat(296);
    const mentionContent = `${mentionPrefix} @Alice_Developer 后续讨论`;
    const mentionResult = truncatePostContentForList(mentionContent, 300);
    assert.equal(mentionResult.truncated, true);
    assert.equal(mentionResult.content, mentionPrefix);
    assert.equal(mentionResult.content.includes('@Ali'), false);

    // URL straddling the boundary must not be cut mid-URL
    const urlPrefix = 'a'.repeat(290);
    const urlContent = `${urlPrefix} https://example.com/articles/deep-dive-2026 补充内容`;
    const urlResult = truncatePostContentForList(urlContent, 300);
    assert.equal(urlResult.truncated, true);
    assert.equal(urlResult.content, urlPrefix);
    assert.equal(urlResult.content.includes('https://'), false);

    // Multi-line content exceeding 6 lines is safely truncated above line-clamp-5
    const multiLine = [
      '第一行内容',
      '第二行内容',
      '第三行内容',
      '第四行内容',
      '第五行内容',
      '第六行内容',
      '第七行内容',
    ].join('\n');
    const multiLineResult = truncatePostContentForList(multiLine, 300);
    assert.equal(multiLineResult.truncated, true);
    assert.equal(multiLineResult.content.includes('第六行内容'), true);
    assert.equal(multiLineResult.content.includes('第七行内容'), false);
  });

  it('serializePost mode=list omits default empty fields and duplicate imageUrl while preserving non-default business fields and pre-truncation primaryPreviewUrl', () => {
    const longContentWithTailUrl = `${'这是一段用于测试列表精简投影的长文内容。'.repeat(25)}\n参考链接：https://example.com/docs/lean-projection`;

    // 1. Default empty fields + no image -> extracts primaryPreviewUrl before truncation, omits empty fields
    const leanNoImage = serializePost(
      {
        id: 'lean-1',
        author_id: 'u-1',
        content: longContentWithTailUrl,
        image_url: '',
        images_json: null,
        tags_json: '["性能"]',
        likes_count: 5,
        comments_count: 2,
        views_count: 100,
        bookmarks_count: 1,
        shares_count: 0,
        reposts_count: 0,
        quotes_count: 0,
        created_at: '2026-12-24T06:00:00.000Z',
        updated_at: '2026-12-24T06:00:00.000Z',
        edited_at: null,
        author_nickname: 'Alice',
        author_avatar_seed: 'seed-a',
        author_avatar_url: '',
        author_is_official: 0,
        liked_by_me: 0,
        bookmarked_by_me: 0,
        reposted_by_me: 0,
        is_thread_muted: 0,
        is_pinned: 0,
      },
      [],
      null,
      null,
      false,
      null,
      undefined,
      { canQuote: true, quoteDisabledReason: null },
      { mode: 'list' },
    );

    assert.equal(leanNoImage.contentTruncated, true);
    assert.ok(leanNoImage.content.length <= LIST_POST_CONTENT_MAX_CHARS);
    assert.equal(
      leanNoImage.primaryPreviewUrl,
      'https://example.com/docs/lean-projection',
    );
    assert.equal('imageUrl' in leanNoImage, false);
    assert.equal('images' in leanNoImage, false);
    assert.equal('contentWarning' in leanNoImage, false);
    assert.equal('isSensitive' in leanNoImage, false);
    assert.equal('mentions' in leanNoImage, false);
    assert.equal('feedbackTicket' in leanNoImage, false);
    assert.equal('quotedPost' in leanNoImage, false);
    assert.equal('repostsCount' in leanNoImage, false);
    assert.equal('quotesCount' in leanNoImage, false);
    assert.equal('repostedByMe' in leanNoImage, false);
    assert.equal('isThreadMuted' in leanNoImage, false);
    assert.equal('isPinned' in leanNoImage, false);
    assert.equal('replyPolicy' in leanNoImage, false);
    assert.equal('quotePolicy' in leanNoImage, false);
    assert.equal('visibility' in leanNoImage, false);
    assert.equal('canQuote' in leanNoImage, false);
    assert.equal('quoteDisabledReason' in leanNoImage, false);
    assert.equal('threadRootId' in leanNoImage, false);
    assert.equal('parentPostId' in leanNoImage, false);
    assert.equal('threadPosition' in leanNoImage, false);
    assert.equal('threadCount' in leanNoImage, false);
    assert.equal('updatedAt' in leanNoImage, false);
    assert.equal('editedAt' in leanNoImage, false);
    assert.equal('avatarUrl' in leanNoImage.author, false);
    assert.equal('isOfficial' in leanNoImage.author, false);

    // 2. With images + non-default business fields -> omits imageUrl & primaryPreviewUrl, keeps all non-default fields
    const leanRich = serializePost(
      {
        id: 'lean-2',
        author_id: 'u-2',
        content: longContentWithTailUrl,
        image_url: 'https://cdn.example.com/cover.webp',
        images_json: JSON.stringify([
          { url: 'https://cdn.example.com/cover.webp', alt: '封面图' },
        ]),
        tags_json: '["AI"]',
        content_warning: '包含剧透',
        is_sensitive: 1,
        reply_policy: 'following',
        quote_policy: 'nobody',
        visibility: 'followers',
        thread_root_id: 'root-1',
        parent_post_id: 'parent-1',
        thread_position: 2,
        thread_count: 3,
        likes_count: 10,
        comments_count: 4,
        reposts_count: 3,
        quotes_count: 2,
        created_at: '2026-12-24T06:00:00.000Z',
        updated_at: '2026-12-24T07:00:00.000Z',
        edited_at: '2026-12-24T07:00:00.000Z',
        author_nickname: 'Official',
        author_avatar_seed: 'seed-o',
        author_avatar_url: '/avatars/official.svg',
        author_is_official: 1,
        author_official_badge: '官方热点',
        liked_by_me: 1,
        bookmarked_by_me: 1,
        reposted_by_me: 1,
        is_thread_muted: 1,
        is_pinned: 1,
      },
      [
        {
          userId: 'u-3',
          nickname: 'Bob',
          matchedText: 'Bob',
          isOfficial: false,
        },
      ],
      null,
      buildUnavailableQuotedPost('q-1'),
      true,
      null,
      undefined,
      { canQuote: false, quoteDisabledReason: '作者禁止引用' },
      { mode: 'list' },
    );

    assert.equal('imageUrl' in leanRich, false);
    assert.equal('primaryPreviewUrl' in leanRich, false);
    assert.deepEqual(leanRich.images, [
      { url: 'https://cdn.example.com/cover.webp', alt: '封面图' },
    ]);
    assert.equal(leanRich.contentWarning, '包含剧透');
    assert.equal(leanRich.isSensitive, true);
    assert.equal(leanRich.mentions?.length, 1);
    assert.equal(leanRich.quotedPost?.id, 'q-1');
    assert.equal(leanRich.replyPolicy, 'following');
    assert.equal(leanRich.quotePolicy, 'nobody');
    assert.equal(leanRich.visibility, 'followers');
    assert.equal(leanRich.canQuote, false);
    assert.equal(leanRich.quoteDisabledReason, '作者禁止引用');
    assert.equal(leanRich.threadRootId, 'root-1');
    assert.equal(leanRich.parentPostId, 'parent-1');
    assert.equal(leanRich.threadPosition, 2);
    assert.equal(leanRich.threadCount, 3);
    assert.equal(leanRich.repostsCount, 3);
    assert.equal(leanRich.quotesCount, 2);
    assert.equal(leanRich.repostedByMe, true);
    assert.equal(leanRich.isThreadMuted, true);
    assert.equal(leanRich.isPinned, true);
    assert.equal(leanRich.updatedAt, '2026-12-24T07:00:00.000Z');
    assert.equal(leanRich.editedAt, '2026-12-24T07:00:00.000Z');
    assert.equal(leanRich.author.avatarUrl, '/avatars/official.svg');
    assert.equal(leanRich.author.isOfficial, true);
    assert.equal(leanRich.author.officialBadge, '官方热点');
  });

  it('GET /api/posts returns <30 KB lean payload for 24 feed posts while GET /api/posts/:id preserves full untruncated content and contract', async () => {
    const listRes = await app.fetch(
      new Request('http://localhost/api/posts?sort=latest&limit=24&offset=0'),
      { DB: db } as never,
    );
    assert.equal(listRes.status, 200);
    const rawListText = await listRes.text();
    const listPayloadBytes = new TextEncoder().encode(rawListText).byteLength;

    const listBody = JSON.parse(rawListText) as {
      posts: Array<Record<string, unknown>>;
    };
    assert.equal(listBody.posts.length, 24);
    assert.ok(
      listPayloadBytes < 30 * 1024,
      `Expected 24-post GET /api/posts payload < 30720 bytes, got ${listPayloadBytes} bytes`,
    );

    const truncatedPost = listBody.posts.find(
      (p) => p.contentTruncated === true,
    );
    assert.ok(
      truncatedPost,
      'Expected at least one long trend post to be truncated in GET /api/posts',
    );
    assert.equal('imageUrl' in truncatedPost, false);
    assert.equal('contentWarning' in truncatedPost, false);
    assert.equal('editedAt' in truncatedPost, false);

    // Detail endpoint must return full untruncated content and full field contract
    const detailRes = await app.fetch(
      new Request(`http://localhost/api/posts/${String(truncatedPost.id)}`),
      { DB: db } as never,
    );
    assert.equal(detailRes.status, 200);
    const detailBody = (await detailRes.json()) as {
      post: Record<string, unknown>;
    };
    assert.equal(detailBody.post.contentTruncated, undefined);
    assert.ok(
      String(detailBody.post.content).length >
        String(truncatedPost.content).length,
      'GET /api/posts/:id must return full untruncated content',
    );
    assert.equal('imageUrl' in detailBody.post, true);
    assert.equal('contentWarning' in detailBody.post, true);
    assert.equal('editedAt' in detailBody.post, true);
    assert.equal('threadCount' in detailBody.post, true);
  });

  it('serializePost exposes hideLinkPreview and omits primaryPreviewUrl when hide_link_preview = 1', () => {
    const baseRow: PostRow = {
      id: 'post-hide-link-1',
      author_id: 'author-1',
      content: '阅读文档 https://example.com/handbook',
      image_url: '',
      images_json: '[]',
      tags_json: '[]',
      content_warning: '',
      is_sensitive: 0,
      hide_link_preview: 1,
      likes_count: 0,
      comments_count: 0,
      created_at: '2026-12-26T00:00:00.000Z',
      updated_at: '2026-12-26T00:00:00.000Z',
      edited_at: null,
      author_nickname: 'Tester',
      author_avatar_seed: 'seed-1',
    };

    const hiddenList = serializePost(
      baseRow,
      [],
      null,
      null,
      undefined,
      null,
      undefined,
      undefined,
      { mode: 'list' },
    );
    assert.equal(hiddenList.hideLinkPreview, true);
    assert.equal(hiddenList.primaryPreviewUrl, undefined);

    const hiddenDetail = serializePost(baseRow);
    assert.equal(hiddenDetail.hideLinkPreview, true);
    assert.equal(hiddenDetail.primaryPreviewUrl, undefined);

    const visibleList = serializePost(
      { ...baseRow, hide_link_preview: 0 },
      [],
      null,
      null,
      undefined,
      null,
      undefined,
      undefined,
      { mode: 'list' },
    );
    assert.equal(visibleList.hideLinkPreview, undefined);
    assert.equal(visibleList.primaryPreviewUrl, 'https://example.com/handbook');

    const visibleDetail = serializePost({
      ...baseRow,
      hide_link_preview: 0,
    });
    assert.equal(visibleDetail.hideLinkPreview, undefined);
  });
});
