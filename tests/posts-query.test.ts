import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { D1Database } from '@cloudflare/workers-types';
import { Hono } from 'hono';
import { resolveMentionedUsers } from '../src/lib/mentions';
import {
  buildPostSelectQuery,
  buildQuotedPostsStatementsForIds,
  buildUnavailableQuotedPost,
  hydratePosts,
  type PostRow,
  parsePostImages,
  type QuotedPostRow,
  serializePost,
  serializeQuotedPost,
} from '../src/lib/posts-query';
import {
  MAX_CONTENT_WARNING_LENGTH,
  MAX_IMAGE_ALT_LENGTH,
  MAX_POST_IMAGES,
  sanitizeContentWarning,
  sanitizeIsSensitive,
  sanitizePostImages,
} from '../src/lib/validation';
import { postRoutes } from '../src/routes/posts';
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
      isPinned: false,
      quotedPost: null,
      replyPolicy: 'everyone',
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
      siteName: string;
    };
    assert.deepEqual(body3, { posts: [], total: 0, siteName: 'TestSite' });
    assert.equal(
      missingAuthor.executedSql.some((s) => s.includes('FROM posts')),
      false,
    );
  });
});
