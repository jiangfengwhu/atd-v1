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
import {
  type CommentSortMode,
  MAX_HIDDEN_REPLIES_PER_POST,
  mergeCommentsBySort,
} from '../shared/comments';
import { USER_SESSION_COOKIE } from '../src/lib/cookies';
import { sha256Hex } from '../src/lib/crypto';
import { authRoutes } from '../src/routes/auth';
import {
  type CommentPaginationMeta,
  decodeCommentCursor,
  encodeCommentCursor,
  postRoutes,
} from '../src/routes/posts';
import { userRoutes } from '../src/routes/users';
import type { AppEnv } from '../src/types';

const app = new Hono<AppEnv>();
app.route('/api/auth', authRoutes);
app.route('/api/users', userRoutes);
app.route('/api/posts', postRoutes);

interface CommentItemRes {
  id: string;
  content: string;
  author: { id: string; nickname: string };
  hiddenByAuthor: boolean;
  hiddenAt: string | null;
  replies: Array<{
    id: string;
    content: string;
    author: { id: string };
    hiddenByAuthor: boolean;
    hiddenAt: string | null;
  }>;
  createdAt: string;
}

interface CommentsPageRes {
  comments: CommentItemRes[];
  commentPagination: CommentPaginationMeta;
}

interface CapturedStatement {
  sql: string;
  params: unknown[];
  rowsRead?: number;
}

interface QueryTrace {
  batches: CapturedStatement[][];
  singles: CapturedStatement[];
}

function createTracingD1(rawDb: D1Database, trace: QueryTrace): D1Database {
  function wrapStmt(
    stmt: D1PreparedStatement,
    sql: string,
    params: unknown[] = [],
  ): D1PreparedStatement {
    return new Proxy(stmt, {
      get(target, prop, receiver) {
        if (prop === 'bind') {
          return (...values: unknown[]) =>
            wrapStmt(target.bind(...values), sql, values);
        }
        if (
          prop === 'first' ||
          prop === 'all' ||
          prop === 'run' ||
          prop === 'raw'
        ) {
          return (...args: unknown[]) => {
            trace.singles.push({ sql, params });
            return (target[prop] as (...a: unknown[]) => unknown)(...args);
          };
        }
        if (prop === '__rawStmt') return target;
        if (prop === '__sql') return sql;
        if (prop === '__params') return params;
        const val = Reflect.get(target, prop, receiver);
        return typeof val === 'function' ? val.bind(target) : val;
      },
    });
  }

  return new Proxy(rawDb, {
    get(target, prop, receiver) {
      if (prop === 'prepare') {
        return (sql: string) => wrapStmt(target.prepare(sql), sql, []);
      }
      if (prop === 'batch') {
        return async <T = unknown>(
          statements: D1PreparedStatement[],
        ): Promise<D1Result<T>[]> => {
          const capturedBatch: CapturedStatement[] = [];
          const rawStatements = statements.map((s) => {
            const wrapped = s as unknown as {
              __rawStmt?: D1PreparedStatement;
              __sql?: string;
              __params?: unknown[];
            };
            capturedBatch.push({
              sql: wrapped.__sql ?? '',
              params: wrapped.__params ?? [],
            });
            return wrapped.__rawStmt ?? s;
          });
          const results = await target.batch<T>(rawStatements);
          for (let i = 0; i < capturedBatch.length; i += 1) {
            const meta = results[i]?.meta as { rows_read?: number } | undefined;
            if (typeof meta?.rows_read === 'number') {
              capturedBatch[i].rowsRead = meta.rows_read;
            }
          }
          trace.batches.push(capturedBatch);
          return results;
        };
      }
      const val = Reflect.get(target, prop, receiver);
      return typeof val === 'function' ? val.bind(target) : val;
    },
  });
}

async function getQueryPlan(
  db: D1Database,
  sql: string,
  params: unknown[] = [],
): Promise<string[]> {
  const res = await db
    .prepare(`EXPLAIN QUERY PLAN ${sql}`)
    .bind(...params)
    .all<{ detail: string }>();
  return (res.results ?? []).map((r) => String(r.detail));
}

function findTopLevelCommentsStatement(
  trace: QueryTrace,
): CapturedStatement | undefined {
  for (const batch of trace.batches) {
    for (const stmt of batch) {
      if (
        /\bFROM\s+comments\s+c\b/i.test(stmt.sql) &&
        /\bis_followed\b/i.test(stmt.sql)
      ) {
        return stmt;
      }
    }
  }
  return undefined;
}

function assertIndexedFollowingFirstPlan(plan: string[], label: string): void {
  const joined = plan.join('\n');
  assert.ok(
    !plan.some((line) => /USE TEMP B-TREE FOR ORDER BY/i.test(line)),
    `${label}: expected no USE TEMP B-TREE FOR ORDER BY, got:\n${joined}`,
  );
  const commentIndexLines = plan.filter((line) =>
    /idx_comments_post_hidden_created_(?:desc|asc)/i.test(line),
  );
  assert.ok(
    commentIndexLines.length > 0,
    `${label}: expected comments table to use idx_comments_post_hidden_created_desc/asc, got:\n${joined}`,
  );
}

describe('Comment reversible hide & multi-dimensional persistent sorting', () => {
  let proxy: Awaited<ReturnType<typeof getPlatformProxy<{ DB: D1Database }>>>;
  let db: D1Database;

  const runId = `chs_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const postAuthorId = `${runId}_author`;
  const readerId = `${runId}_reader`;
  const followedUserId = `${runId}_followed`;
  const otherUserId = `${runId}_other`;
  const noFollowReaderId = `${runId}_nofollow`;

  const authorToken = `${runId}_tok_author`;
  const readerToken = `${runId}_tok_reader`;
  const otherToken = `${runId}_tok_other`;
  const noFollowToken = `${runId}_tok_nofollow`;

  const authorCookie = `${USER_SESSION_COOKIE}=${authorToken}`;
  const readerCookie = `${USER_SESSION_COOKIE}=${readerToken}`;
  const otherCookie = `${USER_SESSION_COOKIE}=${otherToken}`;
  const noFollowCookie = `${USER_SESSION_COOKIE}=${noFollowToken}`;

  const postId = `${runId}_post`;
  const capPostId = `${runId}_cap_post`;
  const ticketId = `${runId}_ticket`;
  const ticketCommentId = `${runId}_c_ticket`;
  const ticketEventId = `${runId}_te_1`;

  const c1Id = `${runId}_c1`;
  const c2Id = `${runId}_c2`;
  const c3Id = `${runId}_c3`;
  const c4Id = `${runId}_c4`;
  const c5Id = `${runId}_c5`;
  const reply1Id = `${runId}_r1`;
  const reply2Id = `${runId}_r2`;

  const allUserIds = [
    postAuthorId,
    readerId,
    followedUserId,
    otherUserId,
    noFollowReaderId,
  ];
  const capCommentIds: string[] = [];

  async function req(
    urlPath: string,
    init: RequestInit = {},
    cookie: string | null = null,
    targetDb: D1Database = db,
  ) {
    const headers = new Headers(init.headers);
    if (cookie) {
      headers.set('Cookie', cookie);
    }
    return app.request(
      `http://localhost${urlPath}`,
      { ...init, headers },
      { DB: targetDb },
    );
  }

  before(async () => {
    proxy = await getPlatformProxy<{ DB: D1Database }>({
      configPath: path.resolve(process.cwd(), 'wrangler.toml'),
      persist: {
        path: path.resolve(process.cwd(), '.wrangler/state/v3'),
      },
    });
    db = proxy.env.DB;

    const now = '2026-12-25T10:00:00.000Z';
    const expiresAt = '2027-12-25T10:00:00.000Z';
    const [authorHash, readerHash, otherHash, noFollowHash] = await Promise.all(
      [
        sha256Hex(authorToken),
        sha256Hex(readerToken),
        sha256Hex(otherToken),
        sha256Hex(noFollowToken),
      ],
    );

    const setupStmts: D1PreparedStatement[] = [
      ...allUserIds.map((uid, idx) =>
        db
          .prepare(
            `INSERT INTO users (id, email, nickname, nickname_lower, avatar_seed, status, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, 'active', ?, ?)`,
          )
          .bind(
            uid,
            `${uid}@example.com`,
            `User${idx}`,
            `user${idx}_${runId}`,
            `seed_${idx}`,
            now,
            now,
          ),
      ),
      db
        .prepare(
          `INSERT INTO sessions (id, user_id, token_hash, expires_at, created_at)
           VALUES (?, ?, ?, ?, ?)`,
        )
        .bind(`${runId}_s_author`, postAuthorId, authorHash, expiresAt, now),
      db
        .prepare(
          `INSERT INTO sessions (id, user_id, token_hash, expires_at, created_at)
           VALUES (?, ?, ?, ?, ?)`,
        )
        .bind(`${runId}_s_reader`, readerId, readerHash, expiresAt, now),
      db
        .prepare(
          `INSERT INTO sessions (id, user_id, token_hash, expires_at, created_at)
           VALUES (?, ?, ?, ?, ?)`,
        )
        .bind(`${runId}_s_other`, otherUserId, otherHash, expiresAt, now),
      db
        .prepare(
          `INSERT INTO sessions (id, user_id, token_hash, expires_at, created_at)
           VALUES (?, ?, ?, ?, ?)`,
        )
        .bind(
          `${runId}_s_nofollow`,
          noFollowReaderId,
          noFollowHash,
          expiresAt,
          now,
        ),
      // reader follows followedUserId
      db
        .prepare(
          `INSERT INTO user_follows (follower_id, following_id, created_at)
           VALUES (?, ?, ?)`,
        )
        .bind(readerId, followedUserId, now),
      // Main post with 5 comments + 2 replies = 7 comments_count (plus 1 ticket comment = 8)
      db
        .prepare(
          `INSERT INTO posts (id, author_id, content, tags_json, comments_count, created_at, updated_at)
           VALUES (?, ?, ?, '[]', 8, ?, ?)`,
        )
        .bind(postId, postAuthorId, 'Main test post', now, now),
      // Cap test post
      db
        .prepare(
          `INSERT INTO posts (id, author_id, content, tags_json, comments_count, created_at, updated_at)
           VALUES (?, ?, ?, '[]', 101, ?, ?)`,
        )
        .bind(capPostId, postAuthorId, 'Cap test post', now, now),
      // Comments with distinct timestamps; c2 and c4 authored by followedUserId
      db
        .prepare(
          `INSERT INTO comments (id, post_id, author_id, content, created_at)
           VALUES (?, ?, ?, ?, ?)`,
        )
        .bind(
          c1Id,
          postId,
          otherUserId,
          'First comment',
          '2026-12-25T10:01:00.000Z',
        ),
      db
        .prepare(
          `INSERT INTO comments (id, post_id, author_id, content, created_at)
           VALUES (?, ?, ?, ?, ?)`,
        )
        .bind(
          c2Id,
          postId,
          followedUserId,
          'Second comment (followed)',
          '2026-12-25T10:02:00.000Z',
        ),
      db
        .prepare(
          `INSERT INTO comments (id, post_id, author_id, content, created_at)
           VALUES (?, ?, ?, ?, ?)`,
        )
        .bind(
          c3Id,
          postId,
          otherUserId,
          'Third comment',
          '2026-12-25T10:03:00.000Z',
        ),
      db
        .prepare(
          `INSERT INTO comments (id, post_id, author_id, content, created_at)
           VALUES (?, ?, ?, ?, ?)`,
        )
        .bind(
          c4Id,
          postId,
          followedUserId,
          'Fourth comment (followed)',
          '2026-12-25T10:04:00.000Z',
        ),
      db
        .prepare(
          `INSERT INTO comments (id, post_id, author_id, content, created_at)
           VALUES (?, ?, ?, ?, ?)`,
        )
        .bind(
          c5Id,
          postId,
          postAuthorId,
          'Fifth comment (post author)',
          '2026-12-25T10:05:00.000Z',
        ),
      // Ticket comment protected from non-admin hide
      db
        .prepare(
          `INSERT INTO comments (id, post_id, author_id, content, created_at)
           VALUES (?, ?, ?, ?, ?)`,
        )
        .bind(
          ticketCommentId,
          postId,
          otherUserId,
          'Official ticket status update',
          '2026-12-25T10:00:30.000Z',
        ),
      db
        .prepare(
          `INSERT INTO feedback_tickets (id, post_id, author_id, feedback_queue_id, content, status, status_note, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, 'confirmed', 'ok', ?, ?)`,
        )
        .bind(
          ticketId,
          postId,
          postAuthorId,
          `${runId}_fq_1`,
          'Ticket content',
          now,
          now,
        ),
      db
        .prepare(
          `INSERT INTO comment_ticket_events (id, comment_id, ticket_id, post_id, from_status, to_status, created_at)
           VALUES (?, ?, ?, ?, 'pending', 'confirmed', ?)`,
        )
        .bind(ticketEventId, ticketCommentId, ticketId, postId, now),
      // Secondary replies under c1
      db
        .prepare(
          `INSERT INTO comment_replies (id, comment_id, post_id, author_id, content, created_at)
           VALUES (?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          reply1Id,
          c1Id,
          postId,
          otherUserId,
          'Reply 1',
          '2026-12-25T10:01:10.000Z',
        ),
      db
        .prepare(
          `INSERT INTO comment_replies (id, comment_id, post_id, author_id, content, created_at)
           VALUES (?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          reply2Id,
          c1Id,
          postId,
          followedUserId,
          'Reply 2',
          '2026-12-25T10:01:20.000Z',
        ),
    ];

    await db.batch(setupStmts);

    // Seed 101 comments on capPostId (100 already hidden, 1 visible)
    const capStmts: D1PreparedStatement[] = [];
    for (let i = 0; i < MAX_HIDDEN_REPLIES_PER_POST + 1; i += 1) {
      const cid = `${runId}_cap_c_${i}`;
      capCommentIds.push(cid);
      const isHidden = i < MAX_HIDDEN_REPLIES_PER_POST ? 1 : 0;
      capStmts.push(
        db
          .prepare(
            `INSERT INTO comments (id, post_id, author_id, content, hidden_by_author, hidden_at, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
          )
          .bind(
            cid,
            capPostId,
            otherUserId,
            `Cap comment ${i}`,
            isHidden,
            isHidden ? now : null,
            now,
          ),
      );
    }
    for (let i = 0; i < capStmts.length; i += 40) {
      await db.batch(capStmts.slice(i, i + 40));
    }
  });

  after(async () => {
    try {
      await db.batch([
        db
          .prepare('DELETE FROM comment_ticket_events WHERE id = ?')
          .bind(ticketEventId),
        db.prepare('DELETE FROM feedback_tickets WHERE id = ?').bind(ticketId),
        db
          .prepare('DELETE FROM comment_replies WHERE post_id IN (?, ?)')
          .bind(postId, capPostId),
        db
          .prepare('DELETE FROM comments WHERE post_id IN (?, ?)')
          .bind(postId, capPostId),
        db
          .prepare('DELETE FROM posts WHERE id IN (?, ?)')
          .bind(postId, capPostId),
        db
          .prepare('DELETE FROM user_follows WHERE follower_id = ?')
          .bind(readerId),
        db
          .prepare('DELETE FROM sessions WHERE user_id IN (?, ?, ?, ?, ?)')
          .bind(...allUserIds),
        db
          .prepare('DELETE FROM users WHERE id IN (?, ?, ?, ?, ?)')
          .bind(...allUserIds),
      ]);
    } finally {
      await proxy.dispose();
    }
  });

  it('verifies migration 0084 schema columns and composite indexes exist', async () => {
    const [commentCols, replyCols, userCols, indexes] = await Promise.all([
      db.prepare('PRAGMA table_info(comments)').all<{ name: string }>(),
      db.prepare('PRAGMA table_info(comment_replies)').all<{ name: string }>(),
      db.prepare('PRAGMA table_info(users)').all<{ name: string }>(),
      db
        .prepare(
          `SELECT name FROM sqlite_master WHERE type = 'index' AND name IN (
            'idx_comments_post_hidden_created_desc',
            'idx_comments_post_hidden_created_asc',
            'idx_comment_replies_comment_hidden_created_asc'
          )`,
        )
        .all<{ name: string }>(),
    ]);

    const cNames = new Set((commentCols.results ?? []).map((r) => r.name));
    assert.ok(cNames.has('hidden_by_author'));
    assert.ok(cNames.has('hidden_at'));

    const rNames = new Set((replyCols.results ?? []).map((r) => r.name));
    assert.ok(rNames.has('hidden_by_author'));
    assert.ok(rNames.has('hidden_at'));

    const uNames = new Set((userCols.results ?? []).map((r) => r.name));
    assert.ok(uNames.has('default_comment_sort'));

    const idxNames = new Set((indexes.results ?? []).map((r) => r.name));
    assert.equal(idxNames.size, 3);
  });

  it('enforces authorization (401/403), official ticket guard, and 100-item hide cap', async () => {
    // Unauthenticated -> 401
    const unauthRes = await req(
      `/api/posts/${postId}/comments/${c1Id}/hide`,
      { method: 'POST' },
      null,
    );
    assert.equal(unauthRes.status, 401);

    // Non-author (even the comment's own author who is not the post author) -> 403
    const nonAuthorCommentHide = await req(
      `/api/posts/${postId}/comments/${c1Id}/hide`,
      { method: 'POST' },
      otherCookie,
    );
    assert.equal(nonAuthorCommentHide.status, 403);

    const nonAuthorReplyHide = await req(
      `/api/posts/${postId}/comments/${c1Id}/replies/${reply1Id}/hide`,
      { method: 'POST' },
      otherCookie,
    );
    assert.equal(nonAuthorReplyHide.status, 403);

    // Post author cannot hide official ticket event comment -> 403
    const ticketHideRes = await req(
      `/api/posts/${postId}/comments/${ticketCommentId}/hide`,
      { method: 'POST' },
      authorCookie,
    );
    assert.equal(ticketHideRes.status, 403);

    // 100-item cap on capPostId: hiding 101st comment -> 400
    const capRes = await req(
      `/api/posts/${capPostId}/comments/${capCommentIds[MAX_HIDDEN_REPLIES_PER_POST]}/hide`,
      { method: 'POST' },
      authorCookie,
    );
    assert.equal(capRes.status, 400);
  });

  it('supports reversible hide/unhide for top-level comments and secondary replies without modifying comments_count', async () => {
    // Hide c3 as post author
    const hideRes = await req(
      `/api/posts/${postId}/comments/${c3Id}/hide`,
      { method: 'POST' },
      authorCookie,
    );
    assert.equal(hideRes.status, 200);
    const hideJson = (await hideRes.json()) as {
      ok: boolean;
      hiddenByAuthor: boolean;
      hiddenAt: string;
    };
    assert.equal(hideJson.ok, true);
    assert.equal(hideJson.hiddenByAuthor, true);
    assert.ok(hideJson.hiddenAt);

    // Default GET /:id/comments excludes c3 and reports hiddenTopLevelCount = 1
    const visibleRes = await req(
      `/api/posts/${postId}/comments?limit=20&sort=oldest`,
    );
    assert.equal(visibleRes.status, 200);
    const visibleBody = (await visibleRes.json()) as CommentsPageRes;
    assert.ok(!visibleBody.comments.some((cm) => cm.id === c3Id));
    assert.equal(visibleBody.commentPagination.hiddenTopLevelCount, 1);
    assert.equal(visibleBody.commentPagination.totalTopLevel, 5);

    // posts.comments_count remains unchanged (8)
    const postRow = await db
      .prepare('SELECT comments_count FROM posts WHERE id = ?')
      .bind(postId)
      .first<{ comments_count: number }>();
    assert.equal(postRow?.comments_count, 8);

    // hiddenOnly=1 returns c3
    const hiddenRes = await req(
      `/api/posts/${postId}/comments?limit=20&hiddenOnly=1`,
    );
    assert.equal(hiddenRes.status, 200);
    const hiddenBody = (await hiddenRes.json()) as CommentsPageRes;
    assert.deepEqual(
      hiddenBody.comments.map((cm) => cm.id),
      [c3Id],
    );
    assert.equal(hiddenBody.comments[0].hiddenByAuthor, true);
    assert.equal(hiddenBody.commentPagination.totalTopLevel, 1);
    assert.equal(hiddenBody.commentPagination.hiddenTopLevelCount, 1);

    // Hide secondary reply reply1Id under c1Id
    const hideReplyRes = await req(
      `/api/posts/${postId}/comments/${c1Id}/replies/${reply1Id}/hide`,
      { method: 'POST' },
      authorCookie,
    );
    assert.equal(hideReplyRes.status, 200);

    // Verify hydrated reply has hiddenByAuthor=true while reply2Id has hiddenByAuthor=false
    const afterReplyHideRes = await req(
      `/api/posts/${postId}/comments?limit=20&sort=oldest`,
    );
    const afterReplyHide = (await afterReplyHideRes.json()) as CommentsPageRes;
    const c1Item = afterReplyHide.comments.find((cm) => cm.id === c1Id);
    assert.ok(c1Item);
    const r1 = c1Item.replies.find((r) => r.id === reply1Id);
    const r2 = c1Item.replies.find((r) => r.id === reply2Id);
    assert.equal(r1?.hiddenByAuthor, true);
    assert.ok(r1?.hiddenAt);
    assert.equal(r2?.hiddenByAuthor, false);

    // Unhide both c3 and reply1Id
    const unhideCommentRes = await req(
      `/api/posts/${postId}/comments/${c3Id}/hide`,
      { method: 'DELETE' },
      authorCookie,
    );
    assert.equal(unhideCommentRes.status, 200);

    const unhideReplyRes = await req(
      `/api/posts/${postId}/comments/${c1Id}/replies/${reply1Id}/hide`,
      { method: 'DELETE' },
      authorCookie,
    );
    assert.equal(unhideReplyRes.status, 200);

    // Verify restored
    const restoredRes = await req(
      `/api/posts/${postId}/comments?limit=20&sort=oldest`,
    );
    const restored = (await restoredRes.json()) as CommentsPageRes;
    assert.ok(restored.comments.some((cm) => cm.id === c3Id));
    assert.equal(restored.commentPagination.hiddenTopLevelCount, 0);
    assert.equal(restored.commentPagination.totalTopLevel, 6);
  });

  it('paginates oldest, newest, and following_first without duplicates or gaps, and degrades following_first cleanly when following nobody', async () => {
    const collectAllPages = async (
      sort: CommentSortMode,
      cookie: string | null,
      limit = 2,
    ) => {
      const ids: string[] = [];
      let cursor: string | null = null;
      let guard = 0;
      while (guard < 10) {
        guard += 1;
        const qs = new URLSearchParams({
          limit: String(limit),
          sort,
        });
        if (cursor) qs.set('cursor', cursor);
        const res = await req(
          `/api/posts/${postId}/comments?${qs.toString()}`,
          {},
          cookie,
        );
        assert.equal(res.status, 200);
        const body = (await res.json()) as CommentsPageRes;
        assert.equal(body.commentPagination.sort, sort);
        ids.push(...body.comments.map((cm) => cm.id));
        if (!body.commentPagination.hasMore) break;
        assert.ok(body.commentPagination.nextCursor);
        cursor = body.commentPagination.nextCursor;
      }
      return ids;
    };

    const oldestIds = await collectAllPages('oldest', null, 2);
    assert.deepEqual(oldestIds, [
      ticketCommentId,
      c1Id,
      c2Id,
      c3Id,
      c4Id,
      c5Id,
    ]);

    const newestIds = await collectAllPages('newest', null, 2);
    assert.deepEqual(newestIds, [
      c5Id,
      c4Id,
      c3Id,
      c2Id,
      c1Id,
      ticketCommentId,
    ]);

    // reader follows followedUserId (authored c4 and c2) -> c4, c2 first (DESC), then remaining DESC
    const followingFirstIds = await collectAllPages(
      'following_first',
      readerCookie,
      2,
    );
    assert.deepEqual(followingFirstIds, [
      c4Id,
      c2Id,
      c5Id,
      c3Id,
      c1Id,
      ticketCommentId,
    ]);

    // noFollowReader follows nobody -> degrades smoothly to newest order
    const degradedIds = await collectAllPages(
      'following_first',
      noFollowCookie,
      2,
    );
    assert.deepEqual(degradedIds, newestIds);

    // Mismatched cursor sort returns 400
    const newestCursor = encodeCommentCursor('2026-12-25T10:04:00.000Z', c4Id, {
      sort: 'newest',
    });
    assert.deepEqual(decodeCommentCursor(newestCursor), {
      createdAt: '2026-12-25T10:04:00.000Z',
      id: c4Id,
      sort: 'newest',
    });
    const mismatchRes = await req(
      `/api/posts/${postId}/comments?sort=oldest&cursor=${encodeURIComponent(newestCursor)}`,
    );
    assert.equal(mismatchRes.status, 400);
  });

  it('persists defaultCommentSort via PUT /api/users/me/comment-preferences and applies it on GET /:id and GET /:id/comments', async () => {
    // Reject invalid sort value
    const badRes = await req(
      '/api/users/me/comment-preferences',
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ defaultCommentSort: 'invalid_mode' }),
      },
      readerCookie,
    );
    assert.equal(badRes.status, 400);

    // Save 'following_first'
    const putRes = await req(
      '/api/users/me/comment-preferences',
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ defaultCommentSort: 'following_first' }),
      },
      readerCookie,
    );
    assert.equal(putRes.status, 200);
    assert.deepEqual(await putRes.json(), {
      ok: true,
      defaultCommentSort: 'following_first',
    });

    // Verify /api/auth/me exposes defaultCommentSort
    const meRes = await req('/api/auth/me', {}, readerCookie);
    assert.equal(meRes.status, 200);
    const meBody = (await meRes.json()) as {
      user: { defaultCommentSort: CommentSortMode };
    };
    assert.equal(meBody.user.defaultCommentSort, 'following_first');

    // GET /:id without explicit sort applies saved 'following_first'
    const detailRes = await req(`/api/posts/${postId}`, {}, readerCookie);
    assert.equal(detailRes.status, 200);
    const detailBody = (await detailRes.json()) as CommentsPageRes;
    assert.equal(detailBody.commentPagination.sort, 'following_first');
    assert.deepEqual(
      detailBody.comments.map((cm) => cm.id),
      [c4Id, c2Id, c5Id, c3Id, c1Id, ticketCommentId],
    );

    // Verify client mergeCommentsBySort helper preserves sort modes
    const mergedNewest = mergeCommentsBySort(
      [{ id: 'a', createdAt: '2026-01-01T00:00:00Z' }],
      [{ id: 'b', createdAt: '2026-01-02T00:00:00Z' }],
      'newest',
    );
    assert.deepEqual(
      mergedNewest.map((x) => x.id),
      ['b', 'a'],
    );
  });

  it('returns exact hidden_reply and hidden_top_level status from GET /:id/comments/:commentId/context', async () => {
    interface CommentContextRes {
      status: 'visible' | 'hidden_reply' | 'hidden_top_level' | 'not_found';
      comment: CommentItemRes | null;
      targetCommentId: string;
      parentCommentId: string | null;
    }

    try {
      // Hide reply1 under c1
      const hideReplyRes = await req(
        `/api/posts/${postId}/comments/${c1Id}/replies/${reply1Id}/hide`,
        { method: 'POST' },
        authorCookie,
      );
      assert.equal(hideReplyRes.status, 200);

      // Context lookup for hidden second-level reply -> status: 'hidden_reply'
      const hiddenReplyCtxRes = await req(
        `/api/posts/${postId}/comments/${reply1Id}/context`,
        {},
        readerCookie,
      );
      assert.equal(hiddenReplyCtxRes.status, 200);
      const hiddenReplyCtx =
        (await hiddenReplyCtxRes.json()) as CommentContextRes;
      assert.equal(hiddenReplyCtx.status, 'hidden_reply');
      assert.equal(hiddenReplyCtx.targetCommentId, reply1Id);
      assert.equal(hiddenReplyCtx.parentCommentId, c1Id);
      assert.equal(hiddenReplyCtx.comment?.id, c1Id);
      assert.equal(hiddenReplyCtx.comment?.hiddenByAuthor, false);
      const matchedReply = hiddenReplyCtx.comment?.replies.find(
        (rp) => rp.id === reply1Id,
      );
      assert.ok(matchedReply);
      assert.equal(matchedReply.hiddenByAuthor, true);

      // Hide top-level comment c1
      const hideTopRes = await req(
        `/api/posts/${postId}/comments/${c1Id}/hide`,
        { method: 'POST' },
        authorCookie,
      );
      assert.equal(hideTopRes.status, 200);

      // Context lookup for hidden top-level comment -> status: 'hidden_top_level'
      const hiddenTopCtxRes = await req(
        `/api/posts/${postId}/comments/${c1Id}/context`,
        {},
        readerCookie,
      );
      assert.equal(hiddenTopCtxRes.status, 200);
      const hiddenTopCtx = (await hiddenTopCtxRes.json()) as CommentContextRes;
      assert.equal(hiddenTopCtx.status, 'hidden_top_level');
      assert.equal(hiddenTopCtx.targetCommentId, c1Id);
      assert.equal(hiddenTopCtx.parentCommentId, null);
      assert.equal(hiddenTopCtx.comment?.id, c1Id);
      assert.equal(hiddenTopCtx.comment?.hiddenByAuthor, true);

      // Context lookup for a reply under a hidden top-level comment -> status: 'hidden_top_level'
      const replyUnderHiddenTopRes = await req(
        `/api/posts/${postId}/comments/${reply2Id}/context`,
        {},
        readerCookie,
      );
      assert.equal(replyUnderHiddenTopRes.status, 200);
      const replyUnderHiddenTopCtx =
        (await replyUnderHiddenTopRes.json()) as CommentContextRes;
      assert.equal(replyUnderHiddenTopCtx.status, 'hidden_top_level');
      assert.equal(replyUnderHiddenTopCtx.targetCommentId, reply2Id);
      assert.equal(replyUnderHiddenTopCtx.parentCommentId, c1Id);
      assert.equal(replyUnderHiddenTopCtx.comment?.id, c1Id);
      assert.equal(replyUnderHiddenTopCtx.comment?.hiddenByAuthor, true);
    } finally {
      await req(
        `/api/posts/${postId}/comments/${c1Id}/hide`,
        { method: 'DELETE' },
        authorCookie,
      );
      await req(
        `/api/posts/${postId}/comments/${c1Id}/replies/${reply1Id}/hide`,
        { method: 'DELETE' },
        authorCookie,
      );
    }
  });

  it('uses indexed two-stage UNION ALL and Stage-2 cursor routing for following_first without USE TEMP B-TREE FOR ORDER BY', async () => {
    // 1. First page (authenticated, no cursor) -> two-stage UNION ALL
    const tracePage1: QueryTrace = { batches: [], singles: [] };
    const page1Res = await req(
      `/api/posts/${postId}/comments?sort=following_first&limit=1`,
      {},
      readerCookie,
      createTracingD1(db, tracePage1),
    );
    assert.equal(page1Res.status, 200);
    const page1Body = (await page1Res.json()) as CommentsPageRes;
    assert.deepEqual(
      page1Body.comments.map((cm) => cm.id),
      [c4Id],
    );
    assert.ok(page1Body.commentPagination.nextCursor);
    const followedCursor = page1Body.commentPagination.nextCursor;
    assert.equal(decodeCommentCursor(followedCursor)?.isFollowed, 1);

    const stmtPage1 = findTopLevelCommentsStatement(tracePage1);
    assert.ok(stmtPage1, 'expected to capture page 1 comments statement');
    assert.match(stmtPage1.sql, /\bUNION ALL\b/i);
    const planPage1 = await getQueryPlan(db, stmtPage1.sql, stmtPage1.params);
    assertIndexedFollowingFirstPlan(planPage1, 'following_first page 1');

    // 2. Cursor in followed bucket (cursor.isFollowed === 1) -> two-stage UNION ALL
    const traceFollowedCursor: QueryTrace = { batches: [], singles: [] };
    const page2Res = await req(
      `/api/posts/${postId}/comments?sort=following_first&limit=2&cursor=${encodeURIComponent(followedCursor)}`,
      {},
      readerCookie,
      createTracingD1(db, traceFollowedCursor),
    );
    assert.equal(page2Res.status, 200);
    const page2Body = (await page2Res.json()) as CommentsPageRes;
    assert.deepEqual(
      page2Body.comments.map((cm) => cm.id),
      [c2Id, c5Id],
    );
    assert.ok(page2Body.commentPagination.nextCursor);
    const unfollowedCursor = page2Body.commentPagination.nextCursor;
    assert.equal(decodeCommentCursor(unfollowedCursor)?.isFollowed, 0);

    const stmtFollowedCursor =
      findTopLevelCommentsStatement(traceFollowedCursor);
    assert.ok(
      stmtFollowedCursor,
      'expected to capture cursor.isFollowed=1 comments statement',
    );
    assert.match(stmtFollowedCursor.sql, /\bUNION ALL\b/i);
    const planFollowedCursor = await getQueryPlan(
      db,
      stmtFollowedCursor.sql,
      stmtFollowedCursor.params,
    );
    assertIndexedFollowingFirstPlan(
      planFollowedCursor,
      'following_first cursor.isFollowed=1',
    );

    // 3. Cursor in unfollowed bucket (cursor.isFollowed === 0) -> single Stage-2 query (no UNION ALL)
    const traceUnfollowedCursor: QueryTrace = { batches: [], singles: [] };
    const page3Res = await req(
      `/api/posts/${postId}/comments?sort=following_first&limit=2&cursor=${encodeURIComponent(unfollowedCursor)}`,
      {},
      readerCookie,
      createTracingD1(db, traceUnfollowedCursor),
    );
    assert.equal(page3Res.status, 200);
    const page3Body = (await page3Res.json()) as CommentsPageRes;
    assert.deepEqual(
      page3Body.comments.map((cm) => cm.id),
      [c3Id, c1Id],
    );

    const stmtUnfollowedCursor = findTopLevelCommentsStatement(
      traceUnfollowedCursor,
    );
    assert.ok(
      stmtUnfollowedCursor,
      'expected to capture cursor.isFollowed=0 comments statement',
    );
    assert.doesNotMatch(stmtUnfollowedCursor.sql, /\bUNION ALL\b/i);
    assert.match(stmtUnfollowedCursor.sql, /\bNOT EXISTS\b/i);
    const planUnfollowedCursor = await getQueryPlan(
      db,
      stmtUnfollowedCursor.sql,
      stmtUnfollowedCursor.params,
    );
    assertIndexedFollowingFirstPlan(
      planUnfollowedCursor,
      'following_first cursor.isFollowed=0',
    );

    // 4. Post detail with commentOffset -> two-stage UNION ALL without temp sort
    const traceDetailOffset: QueryTrace = { batches: [], singles: [] };
    const detailRes = await req(
      `/api/posts/${postId}?sort=following_first&commentLimit=2&commentOffset=1`,
      {},
      readerCookie,
      createTracingD1(db, traceDetailOffset),
    );
    assert.equal(detailRes.status, 200);
    const detailBody = (await detailRes.json()) as CommentsPageRes;
    assert.deepEqual(
      detailBody.comments.map((cm) => cm.id),
      [c2Id, c5Id],
    );
    const stmtDetailOffset = findTopLevelCommentsStatement(traceDetailOffset);
    assert.ok(
      stmtDetailOffset,
      'expected to capture detail commentOffset statement',
    );
    const planDetailOffset = await getQueryPlan(
      db,
      stmtDetailOffset.sql,
      stmtDetailOffset.params,
    );
    assertIndexedFollowingFirstPlan(
      planDetailOffset,
      'following_first detail commentOffset',
    );

    // 5. Unauthenticated following_first -> single indexed query without temp sort
    const traceAnon: QueryTrace = { batches: [], singles: [] };
    const anonRes = await req(
      `/api/posts/${postId}/comments?sort=following_first&limit=2`,
      {},
      null,
      createTracingD1(db, traceAnon),
    );
    assert.equal(anonRes.status, 200);
    const anonBody = (await anonRes.json()) as CommentsPageRes;
    assert.deepEqual(
      anonBody.comments.map((cm) => cm.id),
      [c5Id, c4Id],
    );
    const stmtAnon = findTopLevelCommentsStatement(traceAnon);
    assert.ok(stmtAnon, 'expected to capture unauthenticated statement');
    const planAnon = await getQueryPlan(db, stmtAnon.sql, stmtAnon.params);
    assertIndexedFollowingFirstPlan(
      planAnon,
      'following_first unauthenticated',
    );
  });

  it('handles following_first cross-bucket pagination, exact bucket boundary, empty followed bucket, hiddenOnly, and commentOffset accurately', async () => {
    // 1. Single page spanning both followed and unfollowed comments (limit=3; 2 followed comments exist)
    const crossRes1 = await req(
      `/api/posts/${postId}/comments?sort=following_first&limit=3`,
      {},
      readerCookie,
    );
    assert.equal(crossRes1.status, 200);
    const crossBody1 = (await crossRes1.json()) as CommentsPageRes;
    assert.deepEqual(
      crossBody1.comments.map((cm) => cm.id),
      [c4Id, c2Id, c5Id],
    );
    assert.equal(crossBody1.commentPagination.hasMore, true);
    assert.ok(crossBody1.commentPagination.nextCursor);
    assert.equal(
      decodeCommentCursor(crossBody1.commentPagination.nextCursor)?.isFollowed,
      0,
    );

    const crossRes2 = await req(
      `/api/posts/${postId}/comments?sort=following_first&limit=3&cursor=${encodeURIComponent(crossBody1.commentPagination.nextCursor)}`,
      {},
      readerCookie,
    );
    assert.equal(crossRes2.status, 200);
    const crossBody2 = (await crossRes2.json()) as CommentsPageRes;
    assert.deepEqual(
      crossBody2.comments.map((cm) => cm.id),
      [c3Id, c1Id, ticketCommentId],
    );
    assert.equal(crossBody2.commentPagination.hasMore, false);
    assert.equal(crossBody2.commentPagination.nextCursor, null);

    // 2. Exact bucket boundary at end of page (limit=2; 2 followed comments exist)
    const boundRes1 = await req(
      `/api/posts/${postId}/comments?sort=following_first&limit=2`,
      {},
      readerCookie,
    );
    const boundBody1 = (await boundRes1.json()) as CommentsPageRes;
    assert.deepEqual(
      boundBody1.comments.map((cm) => cm.id),
      [c4Id, c2Id],
    );
    assert.equal(boundBody1.commentPagination.hasMore, true);
    assert.ok(boundBody1.commentPagination.nextCursor);
    assert.equal(
      decodeCommentCursor(boundBody1.commentPagination.nextCursor)?.isFollowed,
      1,
    );

    const boundRes2 = await req(
      `/api/posts/${postId}/comments?sort=following_first&limit=2&cursor=${encodeURIComponent(boundBody1.commentPagination.nextCursor)}`,
      {},
      readerCookie,
    );
    const boundBody2 = (await boundRes2.json()) as CommentsPageRes;
    assert.deepEqual(
      boundBody2.comments.map((cm) => cm.id),
      [c5Id, c3Id],
    );
    assert.equal(boundBody2.commentPagination.hasMore, true);
    assert.ok(boundBody2.commentPagination.nextCursor);
    assert.equal(
      decodeCommentCursor(boundBody2.commentPagination.nextCursor)?.isFollowed,
      0,
    );

    // 3. Empty followed bucket when viewer follows someone who has NOT commented on this post
    await db
      .prepare(
        `INSERT OR IGNORE INTO user_follows (follower_id, following_id, created_at)
         VALUES (?, ?, '2026-12-25T10:00:00.000Z')`,
      )
      .bind(noFollowReaderId, readerId)
      .run();
    try {
      const emptyFollowRes1 = await req(
        `/api/posts/${postId}/comments?sort=following_first&limit=3`,
        {},
        noFollowCookie,
      );
      const emptyFollowBody1 =
        (await emptyFollowRes1.json()) as CommentsPageRes;
      assert.deepEqual(
        emptyFollowBody1.comments.map((cm) => cm.id),
        [c5Id, c4Id, c3Id],
      );
      assert.ok(emptyFollowBody1.commentPagination.nextCursor);
      assert.equal(
        decodeCommentCursor(emptyFollowBody1.commentPagination.nextCursor)
          ?.isFollowed,
        0,
      );

      const emptyFollowRes2 = await req(
        `/api/posts/${postId}/comments?sort=following_first&limit=3&cursor=${encodeURIComponent(emptyFollowBody1.commentPagination.nextCursor)}`,
        {},
        noFollowCookie,
      );
      const emptyFollowBody2 =
        (await emptyFollowRes2.json()) as CommentsPageRes;
      assert.deepEqual(
        emptyFollowBody2.comments.map((cm) => cm.id),
        [c2Id, c1Id, ticketCommentId],
      );
      assert.equal(emptyFollowBody2.commentPagination.hasMore, false);
    } finally {
      await db
        .prepare(
          'DELETE FROM user_follows WHERE follower_id = ? AND following_id = ?',
        )
        .bind(noFollowReaderId, readerId)
        .run();
    }

    // 4. GET /:id with commentOffset crossing bucket boundary
    const offsetCases: Array<{
      offset: number;
      expectedIds: string[];
      expectedHasMore: boolean;
    }> = [
      { offset: 0, expectedIds: [c4Id, c2Id], expectedHasMore: true },
      { offset: 1, expectedIds: [c2Id, c5Id], expectedHasMore: true },
      { offset: 2, expectedIds: [c5Id, c3Id], expectedHasMore: true },
      {
        offset: 4,
        expectedIds: [c1Id, ticketCommentId],
        expectedHasMore: false,
      },
    ];
    for (const tc of offsetCases) {
      const res = await req(
        `/api/posts/${postId}?sort=following_first&commentLimit=2&commentOffset=${tc.offset}`,
        {},
        readerCookie,
      );
      assert.equal(res.status, 200);
      const body = (await res.json()) as CommentsPageRes;
      assert.deepEqual(
        body.comments.map((cm) => cm.id),
        tc.expectedIds,
        `commentOffset=${tc.offset} mismatch`,
      );
      assert.equal(
        body.commentPagination.hasMore,
        tc.expectedHasMore,
        `commentOffset=${tc.offset} hasMore mismatch`,
      );
    }

    // 5. hiddenOnly=1 with following_first preserves followed-first ordering across hidden comments
    try {
      await req(
        `/api/posts/${postId}/comments/${c2Id}/hide`,
        { method: 'POST' },
        authorCookie,
      );
      await req(
        `/api/posts/${postId}/comments/${c3Id}/hide`,
        { method: 'POST' },
        authorCookie,
      );

      // Post author follows followedUserId temporarily so hiddenOnly=1 tests both buckets
      await db
        .prepare(
          `INSERT OR IGNORE INTO user_follows (follower_id, following_id, created_at)
           VALUES (?, ?, '2026-12-25T10:00:00.000Z')`,
        )
        .bind(postAuthorId, followedUserId)
        .run();

      const hiddenRes1 = await req(
        `/api/posts/${postId}/comments?sort=following_first&hiddenOnly=1&limit=1`,
        {},
        authorCookie,
      );
      assert.equal(hiddenRes1.status, 200);
      const hiddenBody1 = (await hiddenRes1.json()) as CommentsPageRes;
      assert.deepEqual(
        hiddenBody1.comments.map((cm) => cm.id),
        [c2Id],
      );
      assert.equal(hiddenBody1.commentPagination.hasMore, true);
      assert.ok(hiddenBody1.commentPagination.nextCursor);
      assert.equal(
        decodeCommentCursor(hiddenBody1.commentPagination.nextCursor)
          ?.isFollowed,
        1,
      );

      const hiddenRes2 = await req(
        `/api/posts/${postId}/comments?sort=following_first&hiddenOnly=1&limit=1&cursor=${encodeURIComponent(hiddenBody1.commentPagination.nextCursor)}`,
        {},
        authorCookie,
      );
      assert.equal(hiddenRes2.status, 200);
      const hiddenBody2 = (await hiddenRes2.json()) as CommentsPageRes;
      assert.deepEqual(
        hiddenBody2.comments.map((cm) => cm.id),
        [c3Id],
      );
      assert.equal(hiddenBody2.commentPagination.hasMore, false);
    } finally {
      await db
        .prepare(
          'DELETE FROM user_follows WHERE follower_id = ? AND following_id = ?',
        )
        .bind(postAuthorId, followedUserId)
        .run();
      await req(
        `/api/posts/${postId}/comments/${c2Id}/hide`,
        { method: 'DELETE' },
        authorCookie,
      );
      await req(
        `/api/posts/${postId}/comments/${c3Id}/hide`,
        { method: 'DELETE' },
        authorCookie,
      );
    }
  });

  it('bounds rows_read to O(limit) on unfollowed-bucket pages (cursor.isFollowed = 0) across 2000 comments', async () => {
    const benchPostId = `${runId}_bench_2000_post`;
    const totalComments = 2000;
    const followedIndices = new Set([1990, 1500, 1000, 500, 100]);
    const baseMs = Date.parse('2026-12-20T00:00:00.000Z');

    await db
      .prepare(
        `INSERT INTO posts (id, author_id, content, tags_json, comments_count, created_at, updated_at)
         VALUES (?, ?, 'Benchmark 2000 comments post', '[]', ?, '2026-12-20T00:00:00.000Z', '2026-12-20T00:00:00.000Z')`,
      )
      .bind(benchPostId, postAuthorId, totalComments)
      .run();

    try {
      // Batch-insert 2000 comments in chunks of 100
      for (let start = 0; start < totalComments; start += 100) {
        const chunk: D1PreparedStatement[] = [];
        for (let i = start; i < Math.min(start + 100, totalComments); i += 1) {
          const cid = `${benchPostId}_c_${String(i).padStart(4, '0')}`;
          const author = followedIndices.has(i) ? followedUserId : otherUserId;
          const createdAt = new Date(baseMs + i * 1000).toISOString();
          chunk.push(
            db
              .prepare(
                `INSERT INTO comments (id, post_id, author_id, content, created_at)
                 VALUES (?, ?, ?, ?, ?)`,
              )
              .bind(cid, benchPostId, author, `Bench comment ${i}`, createdAt),
          );
        }
        await db.batch(chunk);
      }

      // Page 1 (limit=20): returns 5 followed + 15 newest unfollowed
      const trace1: QueryTrace = { batches: [], singles: [] };
      const res1 = await req(
        `/api/posts/${benchPostId}/comments?sort=following_first&limit=20`,
        {},
        readerCookie,
        createTracingD1(db, trace1),
      );
      assert.equal(res1.status, 200);
      const body1 = (await res1.json()) as CommentsPageRes;
      assert.equal(body1.comments.length, 20);
      assert.deepEqual(
        body1.comments.slice(0, 5).map((cm) => cm.id),
        [
          `${benchPostId}_c_1990`,
          `${benchPostId}_c_1500`,
          `${benchPostId}_c_1000`,
          `${benchPostId}_c_0500`,
          `${benchPostId}_c_0100`,
        ],
      );
      assert.ok(body1.commentPagination.nextCursor);
      assert.equal(
        decodeCommentCursor(body1.commentPagination.nextCursor)?.isFollowed,
        0,
      );

      // Page 2 (cursor.isFollowed === 0, limit=20): Stage-2 single query, O(limit) scan
      const trace2: QueryTrace = { batches: [], singles: [] };
      const res2 = await req(
        `/api/posts/${benchPostId}/comments?sort=following_first&limit=20&cursor=${encodeURIComponent(body1.commentPagination.nextCursor)}`,
        {},
        readerCookie,
        createTracingD1(db, trace2),
      );
      assert.equal(res2.status, 200);
      const body2 = (await res2.json()) as CommentsPageRes;
      assert.equal(body2.comments.length, 20);
      // Verify no overlap with page 1
      const page1Ids = new Set(body1.comments.map((cm) => cm.id));
      for (const cm of body2.comments) {
        assert.ok(
          !page1Ids.has(cm.id),
          `duplicate comment on page 2: ${cm.id}`,
        );
      }

      const stmt2 = findTopLevelCommentsStatement(trace2);
      assert.ok(stmt2, 'expected to capture page 2 comments statement');
      assert.doesNotMatch(stmt2.sql, /\bUNION ALL\b/i);
      const plan2 = await getQueryPlan(db, stmt2.sql, stmt2.params);
      assertIndexedFollowingFirstPlan(plan2, '2000-comment page 2');
      if (typeof stmt2.rowsRead === 'number') {
        assert.ok(
          stmt2.rowsRead < 250,
          `expected O(limit) rows_read on page 2, got ${stmt2.rowsRead}`,
        );
      }
    } finally {
      await db
        .prepare('DELETE FROM comments WHERE post_id = ?')
        .bind(benchPostId)
        .run();
      await db
        .prepare('DELETE FROM posts WHERE id = ?')
        .bind(benchPostId)
        .run();
    }
  });
});
