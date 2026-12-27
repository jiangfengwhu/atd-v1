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
  type CommentPaginationMeta,
  decodeCommentCursor,
  postRoutes,
} from '../src/routes/posts';
import type { AppEnv } from '../src/types';

const app = new Hono<AppEnv>();
app.route('/api/posts', postRoutes);

interface QueryCounter {
  batchCalls: number;
  singleCalls: number;
  roundTrips: number;
}

function createCountingD1(
  rawDb: D1Database,
  counter: QueryCounter,
): D1Database {
  function wrapStatement(stmt: D1PreparedStatement): D1PreparedStatement {
    return new Proxy(stmt, {
      get(target, prop, receiver) {
        if (prop === 'bind') {
          return (...values: unknown[]) =>
            wrapStatement(target.bind(...values));
        }
        if (
          prop === 'first' ||
          prop === 'all' ||
          prop === 'run' ||
          prop === 'raw'
        ) {
          return (...args: unknown[]) => {
            counter.singleCalls += 1;
            counter.roundTrips += 1;
            return (target[prop] as (...a: unknown[]) => unknown)(...args);
          };
        }
        if (prop === '__rawStmt') return target;
        const val = Reflect.get(target, prop, receiver);
        return typeof val === 'function' ? val.bind(target) : val;
      },
    });
  }

  return new Proxy(rawDb, {
    get(target, prop, receiver) {
      if (prop === 'prepare') {
        return (query: string) => wrapStatement(target.prepare(query));
      }
      if (prop === 'batch') {
        return <T = unknown>(
          statements: D1PreparedStatement[],
        ): Promise<D1Result<T>[]> => {
          counter.batchCalls += 1;
          counter.roundTrips += 1;
          const rawStatements = statements.map((s) => {
            const wrapped = s as unknown as {
              __rawStmt?: D1PreparedStatement;
            };
            return wrapped.__rawStmt ?? s;
          });
          return target.batch<T>(rawStatements);
        };
      }
      const val = Reflect.get(target, prop, receiver);
      return typeof val === 'function' ? val.bind(target) : val;
    },
  });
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

interface CommentItem {
  id: string;
  content: string;
  author: {
    id: string;
    nickname: string;
  };
  replies: Array<{
    id: string;
    author: { id: string };
  }>;
  createdAt: string;
}

interface CommentsPageResponse {
  comments: CommentItem[];
  commentPagination: CommentPaginationMeta;
}

interface PostDetailResponse extends CommentsPageResponse {
  post: { id: string };
}

describe('GET /api/posts/:id and GET /api/posts/:id/comments pagination helpers', () => {
  let disposeProxy: () => Promise<void>;
  let rawDb: D1Database;

  const prefix = `cp_${Date.now()}`;
  const viewerId = `${prefix}_viewer`;
  const authorId = `${prefix}_author`;
  const blockedId = `${prefix}_blocked`;
  const mutedId = `${prefix}_muted`;
  const sessionToken = `${prefix}_session_token_123456`;
  const viewerCookie = `session_token=${sessionToken}`;

  const postWithCommentsId = `${prefix}_post_comments`;
  const emptyPostId = `${prefix}_post_empty`;
  const missingPostId = `${prefix}_post_missing`;

  // Ordered by (created_at ASC, id ASC). Comments 2 and 3 share the same timestamp
  // to verify cursor tie-breaking across page boundaries.
  const commentDefs = [
    {
      id: `${prefix}_c1`,
      authorId,
      content: 'Comment 1',
      createdAt: '2026-03-01T00:01:00.000Z',
    },
    {
      id: `${prefix}_c2a`,
      authorId: blockedId,
      content: 'Comment 2a (blocked author)',
      createdAt: '2026-03-01T00:02:00.000Z',
    },
    {
      id: `${prefix}_c2b`,
      authorId,
      content: 'Comment 2b (same timestamp as 2a)',
      createdAt: '2026-03-01T00:02:00.000Z',
    },
    {
      id: `${prefix}_c3`,
      authorId: mutedId,
      content: 'Comment 3 (muted author)',
      createdAt: '2026-03-01T00:03:00.000Z',
    },
    {
      id: `${prefix}_c4`,
      authorId,
      content: 'Comment 4',
      createdAt: '2026-03-01T00:04:00.000Z',
    },
    {
      id: `${prefix}_c5`,
      authorId,
      content: 'Comment 5',
      createdAt: '2026-03-01T00:05:00.000Z',
    },
  ];

  const allCommentIds = commentDefs.map((c) => c.id);
  const visibleCommentIdsForViewer = commentDefs
    .filter((c) => c.authorId !== blockedId && c.authorId !== mutedId)
    .map((c) => c.id);

  before(async () => {
    const proxy = await getPlatformProxy<{ DB: D1Database }>({
      configPath: path.resolve(process.cwd(), 'wrangler.toml'),
    });
    rawDb = proxy.env.DB;
    disposeProxy = proxy.dispose;

    const now = '2026-03-01T00:00:00.000Z';
    const tokenHash = await sha256Hex(sessionToken);

    const setupStmts: D1PreparedStatement[] = [
      rawDb
        .prepare(
          `INSERT INTO users (id, email, nickname, avatar_seed, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?)`,
        )
        .bind(viewerId, `${viewerId}@example.com`, 'Viewer', 'seedV', now, now),
      rawDb
        .prepare(
          `INSERT INTO users (id, email, nickname, avatar_seed, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?)`,
        )
        .bind(authorId, `${authorId}@example.com`, 'Author', 'seedA', now, now),
      rawDb
        .prepare(
          `INSERT INTO users (id, email, nickname, avatar_seed, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          blockedId,
          `${blockedId}@example.com`,
          'BlockedUser',
          'seedB',
          now,
          now,
        ),
      rawDb
        .prepare(
          `INSERT INTO users (id, email, nickname, avatar_seed, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          mutedId,
          `${mutedId}@example.com`,
          'MutedUser',
          'seedM',
          now,
          now,
        ),
      rawDb
        .prepare(
          `INSERT INTO user_profiles (user_id, avatar_url, bio, updated_at)
           VALUES (?, '', '', ?)`,
        )
        .bind(viewerId, now),
      rawDb
        .prepare(
          `INSERT INTO user_profiles (user_id, avatar_url, bio, updated_at)
           VALUES (?, '', '', ?)`,
        )
        .bind(authorId, now),
      rawDb
        .prepare(
          `INSERT INTO user_profiles (user_id, avatar_url, bio, updated_at)
           VALUES (?, '', '', ?)`,
        )
        .bind(blockedId, now),
      rawDb
        .prepare(
          `INSERT INTO user_profiles (user_id, avatar_url, bio, updated_at)
           VALUES (?, '', '', ?)`,
        )
        .bind(mutedId, now),
      rawDb
        .prepare(
          `INSERT INTO sessions (token_hash, user_id, expires_at, created_at)
           VALUES (?, ?, '2030-01-01T00:00:00.000Z', ?)`,
        )
        .bind(tokenHash, viewerId, now),
      rawDb
        .prepare(
          `INSERT INTO user_blocks (blocker_id, blocked_id, created_at)
           VALUES (?, ?, ?)`,
        )
        .bind(viewerId, blockedId, now),
      rawDb
        .prepare(
          `INSERT INTO user_mutes (muter_id, muted_id, mute_notifications, expires_at, created_at)
           VALUES (?, ?, 1, NULL, ?)`,
        )
        .bind(viewerId, mutedId, now),
      rawDb
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, tags_json, likes_count, comments_count, created_at, updated_at)
           VALUES (?, ?, 'Post with paginated comments', '', '[]', 0, ?, ?, ?)`,
        )
        .bind(postWithCommentsId, authorId, commentDefs.length, now, now),
      rawDb
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, tags_json, likes_count, comments_count, created_at, updated_at)
           VALUES (?, ?, 'Empty post without comments', '', '[]', 0, 0, ?, ?)`,
        )
        .bind(emptyPostId, authorId, now, now),
    ];

    for (const cm of commentDefs) {
      setupStmts.push(
        rawDb
          .prepare(
            `INSERT INTO comments (id, post_id, author_id, content, created_at)
             VALUES (?, ?, ?, ?, ?)`,
          )
          .bind(
            cm.id,
            postWithCommentsId,
            cm.authorId,
            cm.content,
            cm.createdAt,
          ),
      );
    }

    // Add one visible reply and one blocked-author reply on the first comment
    setupStmts.push(
      rawDb
        .prepare(
          `INSERT INTO comment_replies (id, comment_id, post_id, author_id, reply_to_user_id, content, created_at)
           VALUES (?, ?, ?, ?, NULL, 'Visible reply', '2026-03-01T00:01:10.000Z')`,
        )
        .bind(`${prefix}_r1`, commentDefs[0].id, postWithCommentsId, authorId),
      rawDb
        .prepare(
          `INSERT INTO comment_replies (id, comment_id, post_id, author_id, reply_to_user_id, content, created_at)
           VALUES (?, ?, ?, ?, NULL, 'Blocked reply', '2026-03-01T00:01:20.000Z')`,
        )
        .bind(`${prefix}_r2`, commentDefs[0].id, postWithCommentsId, blockedId),
    );

    await rawDb.batch(setupStmts);
  });

  after(async () => {
    try {
      await rawDb.batch([
        rawDb
          .prepare('DELETE FROM comment_replies WHERE post_id IN (?, ?)')
          .bind(postWithCommentsId, emptyPostId),
        rawDb
          .prepare('DELETE FROM comments WHERE post_id IN (?, ?)')
          .bind(postWithCommentsId, emptyPostId),
        rawDb
          .prepare('DELETE FROM posts WHERE id IN (?, ?)')
          .bind(postWithCommentsId, emptyPostId),
        rawDb
          .prepare('DELETE FROM user_blocks WHERE blocker_id = ?')
          .bind(viewerId),
        rawDb
          .prepare('DELETE FROM user_mutes WHERE muter_id = ?')
          .bind(viewerId),
        rawDb.prepare('DELETE FROM sessions WHERE user_id = ?').bind(viewerId),
        rawDb
          .prepare('DELETE FROM user_profiles WHERE user_id IN (?, ?, ?, ?)')
          .bind(viewerId, authorId, blockedId, mutedId),
        rawDb
          .prepare('DELETE FROM users WHERE id IN (?, ?, ?, ?)')
          .bind(viewerId, authorId, blockedId, mutedId),
      ]);
    } finally {
      await disposeProxy();
    }
  });

  it('paginates GET /api/posts/:id/comments via cursor including same-timestamp tie-breaking and exact boundary hasMore=false', async () => {
    // Page 1: limit=2 -> [c1, c2a], hasMore=true
    const page1Res = await app.fetch(
      new Request(
        `http://127.0.0.1/api/posts/${postWithCommentsId}/comments?limit=2`,
      ),
      { DB: rawDb } as never,
    );
    assert.equal(page1Res.status, 200);
    const page1 = (await page1Res.json()) as CommentsPageResponse;
    assert.deepEqual(
      page1.comments.map((cm) => cm.id),
      allCommentIds.slice(0, 2),
    );
    assert.equal(page1.comments[0].replies.length, 2);
    assert.equal(page1.commentPagination.totalTopLevel, 6);
    assert.equal(page1.commentPagination.hasMore, true);
    assert.ok(page1.commentPagination.nextCursor);
    assert.deepEqual(decodeCommentCursor(page1.commentPagination.nextCursor), {
      createdAt: commentDefs[1].createdAt,
      id: commentDefs[1].id,
    });

    // Page 2: cursor after c2a, limit=2 -> [c2b, c3], hasMore=true
    const page2Res = await app.fetch(
      new Request(
        `http://127.0.0.1/api/posts/${postWithCommentsId}/comments?limit=2&cursor=${encodeURIComponent(page1.commentPagination.nextCursor)}`,
      ),
      { DB: rawDb } as never,
    );
    assert.equal(page2Res.status, 200);
    const page2 = (await page2Res.json()) as CommentsPageResponse;
    assert.deepEqual(
      page2.comments.map((cm) => cm.id),
      allCommentIds.slice(2, 4),
    );
    assert.equal(page2.commentPagination.totalTopLevel, 6);
    assert.equal(page2.commentPagination.hasMore, true);
    assert.ok(page2.commentPagination.nextCursor);

    // Page 3: exact boundary (remaining=2, limit=2) -> [c4, c5], hasMore=false, nextCursor=null
    const page3Res = await app.fetch(
      new Request(
        `http://127.0.0.1/api/posts/${postWithCommentsId}/comments?limit=2&cursor=${encodeURIComponent(page2.commentPagination.nextCursor)}`,
      ),
      { DB: rawDb } as never,
    );
    assert.equal(page3Res.status, 200);
    const page3 = (await page3Res.json()) as CommentsPageResponse;
    assert.deepEqual(
      page3.comments.map((cm) => cm.id),
      allCommentIds.slice(4, 6),
    );
    assert.equal(page3.commentPagination.totalTopLevel, 6);
    assert.equal(page3.commentPagination.hasMore, false);
    assert.equal(page3.commentPagination.nextCursor, null);
  });

  it('paginates GET /api/posts/:id via commentLimit/commentOffset, respects exact boundary, and hands off seamlessly to cursor pagination', async () => {
    // Offset=0, limit=2 -> [c1, c2a], hasMore=true, nextCursor points to c2a
    const detail1Res = await app.fetch(
      new Request(
        `http://127.0.0.1/api/posts/${postWithCommentsId}?commentLimit=2&commentOffset=0`,
      ),
      { DB: rawDb } as never,
    );
    assert.equal(detail1Res.status, 200);
    const detail1 = (await detail1Res.json()) as PostDetailResponse;
    assert.equal(detail1.post.id, postWithCommentsId);
    assert.deepEqual(
      detail1.comments.map((cm) => cm.id),
      allCommentIds.slice(0, 2),
    );
    assert.equal(detail1.commentPagination.totalTopLevel, 6);
    assert.equal(detail1.commentPagination.hasMore, true);
    assert.ok(detail1.commentPagination.nextCursor);

    // Hand off nextCursor from GET /:id to GET /:id/comments with limit=4 (exact remaining count)
    const handoffRes = await app.fetch(
      new Request(
        `http://127.0.0.1/api/posts/${postWithCommentsId}/comments?limit=4&cursor=${encodeURIComponent(detail1.commentPagination.nextCursor)}`,
      ),
      { DB: rawDb } as never,
    );
    assert.equal(handoffRes.status, 200);
    const handoff = (await handoffRes.json()) as CommentsPageResponse;
    assert.deepEqual(
      handoff.comments.map((cm) => cm.id),
      allCommentIds.slice(2, 6),
    );
    assert.equal(handoff.commentPagination.totalTopLevel, 6);
    assert.equal(handoff.commentPagination.hasMore, false);
    assert.equal(handoff.commentPagination.nextCursor, null);

    // Offset=4, limit=2 -> exact boundary on GET /:id -> hasMore=false, nextCursor=null
    const detailExactRes = await app.fetch(
      new Request(
        `http://127.0.0.1/api/posts/${postWithCommentsId}?commentLimit=2&commentOffset=4`,
      ),
      { DB: rawDb } as never,
    );
    assert.equal(detailExactRes.status, 200);
    const detailExact = (await detailExactRes.json()) as PostDetailResponse;
    assert.deepEqual(
      detailExact.comments.map((cm) => cm.id),
      allCommentIds.slice(4, 6),
    );
    assert.equal(detailExact.commentPagination.totalTopLevel, 6);
    assert.equal(detailExact.commentPagination.hasMore, false);
    assert.equal(detailExact.commentPagination.nextCursor, null);
  });

  it('returns empty comments and zero totalTopLevel on a post with no comments for both endpoints', async () => {
    const [detailRes, commentsRes] = await Promise.all([
      app.fetch(new Request(`http://127.0.0.1/api/posts/${emptyPostId}`), {
        DB: rawDb,
      } as never),
      app.fetch(
        new Request(`http://127.0.0.1/api/posts/${emptyPostId}/comments`),
        { DB: rawDb } as never,
      ),
    ]);

    assert.equal(detailRes.status, 200);
    assert.equal(commentsRes.status, 200);

    const detailBody = (await detailRes.json()) as PostDetailResponse;
    const commentsBody = (await commentsRes.json()) as CommentsPageResponse;

    assert.deepEqual(detailBody.comments, []);
    assert.deepEqual(detailBody.commentPagination, {
      totalTopLevel: 0,
      hiddenTopLevelCount: 0,
      sort: 'oldest',
      hasMore: false,
      nextCursor: null,
    });
    assert.deepEqual(commentsBody.comments, []);
    assert.deepEqual(commentsBody.commentPagination, {
      totalTopLevel: 0,
      hiddenTopLevelCount: 0,
      sort: 'oldest',
      hasMore: false,
      nextCursor: null,
    });
  });

  it('short-circuits with 404 before hydrating comments when post does not exist', async () => {
    const detailCounter: QueryCounter = {
      batchCalls: 0,
      singleCalls: 0,
      roundTrips: 0,
    };
    const detailRes = await app.fetch(
      new Request(`http://127.0.0.1/api/posts/${missingPostId}`),
      { DB: createCountingD1(rawDb, detailCounter) } as never,
    );
    assert.equal(detailRes.status, 404);
    assert.deepEqual(await detailRes.json(), { error: '帖子不存在' });
    assert.equal(detailCounter.batchCalls, 1);
    assert.equal(detailCounter.singleCalls, 0);

    const commentsCounter: QueryCounter = {
      batchCalls: 0,
      singleCalls: 0,
      roundTrips: 0,
    };
    const commentsRes = await app.fetch(
      new Request(`http://127.0.0.1/api/posts/${missingPostId}/comments`),
      { DB: createCountingD1(rawDb, commentsCounter) } as never,
    );
    assert.equal(commentsRes.status, 404);
    assert.deepEqual(await commentsRes.json(), { error: '帖子不存在' });
    assert.equal(commentsCounter.batchCalls, 1);
    assert.equal(commentsCounter.singleCalls, 0);
  });

  it('applies identical authenticated author visibility filtering across GET /:id and GET /:id/comments', async () => {
    // GET /:id with commentLimit=2 for signed-in viewer
    const detailRes = await app.fetch(
      new Request(
        `http://127.0.0.1/api/posts/${postWithCommentsId}?commentLimit=2&commentOffset=0`,
        { headers: { cookie: viewerCookie } },
      ),
      { DB: rawDb } as never,
    );
    assert.equal(detailRes.status, 200);
    const detailBody = (await detailRes.json()) as PostDetailResponse;

    assert.deepEqual(
      detailBody.comments.map((cm) => cm.id),
      visibleCommentIdsForViewer.slice(0, 2),
    );
    assert.equal(detailBody.commentPagination.totalTopLevel, 4);
    assert.equal(detailBody.commentPagination.hasMore, true);
    assert.ok(detailBody.commentPagination.nextCursor);
    // Blocked author's reply on c1 is also filtered out during hydration
    assert.equal(detailBody.comments[0].replies.length, 1);
    assert.equal(detailBody.comments[0].replies[0].author.id, authorId);

    // Follow nextCursor via GET /:id/comments with limit=2 -> exact remaining 2 visible comments
    const nextPageRes = await app.fetch(
      new Request(
        `http://127.0.0.1/api/posts/${postWithCommentsId}/comments?limit=2&cursor=${encodeURIComponent(detailBody.commentPagination.nextCursor)}`,
        { headers: { cookie: viewerCookie } },
      ),
      { DB: rawDb } as never,
    );
    assert.equal(nextPageRes.status, 200);
    const nextPageBody = (await nextPageRes.json()) as CommentsPageResponse;

    assert.deepEqual(
      nextPageBody.comments.map((cm) => cm.id),
      visibleCommentIdsForViewer.slice(2, 4),
    );
    assert.equal(nextPageBody.commentPagination.totalTopLevel, 4);
    assert.equal(nextPageBody.commentPagination.hasMore, false);
    assert.equal(nextPageBody.commentPagination.nextCursor, null);

    // Direct GET /:id/comments without cursor returns all 4 visible comments consistently
    const allVisibleRes = await app.fetch(
      new Request(
        `http://127.0.0.1/api/posts/${postWithCommentsId}/comments?limit=10`,
        { headers: { cookie: viewerCookie } },
      ),
      { DB: rawDb } as never,
    );
    assert.equal(allVisibleRes.status, 200);
    const allVisibleBody = (await allVisibleRes.json()) as CommentsPageResponse;
    assert.deepEqual(
      allVisibleBody.comments.map((cm) => cm.id),
      visibleCommentIdsForViewer,
    );
    assert.equal(allVisibleBody.commentPagination.totalTopLevel, 4);
    assert.equal(allVisibleBody.commentPagination.hasMore, false);
    assert.equal(allVisibleBody.commentPagination.nextCursor, null);
  });

  it('preserves 400 validation errors for invalid pagination query params on both endpoints', async () => {
    const badRequests = [
      `http://127.0.0.1/api/posts/${postWithCommentsId}/comments?limit=0`,
      `http://127.0.0.1/api/posts/${postWithCommentsId}/comments?limit=`,
      `http://127.0.0.1/api/posts/${postWithCommentsId}/comments?cursor=not-a-valid-cursor`,
      `http://127.0.0.1/api/posts/${postWithCommentsId}?commentLimit=0`,
      `http://127.0.0.1/api/posts/${postWithCommentsId}?commentOffset=-1`,
      `http://127.0.0.1/api/posts/${postWithCommentsId}?commentLimit=`,
    ];

    for (const url of badRequests) {
      const res = await app.fetch(new Request(url), { DB: rawDb } as never);
      assert.equal(res.status, 400, `Expected 400 for ${url}`);
    }
  });

  it('locates deep-page comments/replies via GET /:id/comments/:commentId/context while enforcing safety filters and private post access', async () => {
    interface CommentContextResponse {
      status: 'visible' | 'hidden_reply' | 'hidden_top_level' | 'not_found';
      comment: CommentItem | null;
      targetCommentId: string;
      parentCommentId: string | null;
    }

    // 1. Missing post short-circuits with 404 in 1 D1 batch round-trip
    const missingCounter: QueryCounter = {
      batchCalls: 0,
      singleCalls: 0,
      roundTrips: 0,
    };
    const missingPostRes = await app.fetch(
      new Request(
        `http://127.0.0.1/api/posts/${missingPostId}/comments/${commentDefs[0].id}/context`,
      ),
      { DB: createCountingD1(rawDb, missingCounter) } as never,
    );
    assert.equal(missingPostRes.status, 404);
    assert.deepEqual(await missingPostRes.json(), { error: '帖子不存在' });
    assert.equal(missingCounter.batchCalls, 1);
    assert.equal(missingCounter.singleCalls, 0);

    // 2. Deep-page visible top-level comment (c5, beyond page 1)
    const deepRes = await app.fetch(
      new Request(
        `http://127.0.0.1/api/posts/${postWithCommentsId}/comments/${commentDefs[5].id}/context`,
        { headers: { cookie: viewerCookie } },
      ),
      { DB: rawDb } as never,
    );
    assert.equal(deepRes.status, 200);
    const deepBody = (await deepRes.json()) as CommentContextResponse;
    assert.equal(deepBody.status, 'visible');
    assert.equal(deepBody.targetCommentId, commentDefs[5].id);
    assert.equal(deepBody.parentCommentId, null);
    assert.equal(deepBody.comment?.id, commentDefs[5].id);

    // 3. Visible reply returns parent comment with blocked replies stripped for viewer
    const replyRes = await app.fetch(
      new Request(
        `http://127.0.0.1/api/posts/${postWithCommentsId}/comments/${prefix}_r1/context`,
        { headers: { cookie: viewerCookie } },
      ),
      { DB: rawDb } as never,
    );
    assert.equal(replyRes.status, 200);
    const replyBody = (await replyRes.json()) as CommentContextResponse;
    assert.equal(replyBody.status, 'visible');
    assert.equal(replyBody.targetCommentId, `${prefix}_r1`);
    assert.equal(replyBody.parentCommentId, commentDefs[0].id);
    assert.equal(replyBody.comment?.id, commentDefs[0].id);
    assert.deepEqual(
      replyBody.comment?.replies.map((rp) => rp.id),
      [`${prefix}_r1`],
    );

    // 4. Deleted / nonexistent comment returns 200 status='not_found'
    const deletedRes = await app.fetch(
      new Request(
        `http://127.0.0.1/api/posts/${postWithCommentsId}/comments/${prefix}_deleted/context`,
        { headers: { cookie: viewerCookie } },
      ),
      { DB: rawDb } as never,
    );
    assert.equal(deletedRes.status, 200);
    assert.deepEqual(await deletedRes.json(), {
      status: 'not_found',
      comment: null,
      targetCommentId: `${prefix}_deleted`,
      parentCommentId: null,
    });

    // 5. Blocked/muted author comments & blocked reply return not_found for viewer (visible to guest)
    for (const filteredId of [
      commentDefs[1].id,
      commentDefs[3].id,
      `${prefix}_r2`,
    ]) {
      const viewerFilteredRes = await app.fetch(
        new Request(
          `http://127.0.0.1/api/posts/${postWithCommentsId}/comments/${filteredId}/context`,
          { headers: { cookie: viewerCookie } },
        ),
        { DB: rawDb } as never,
      );
      assert.equal(viewerFilteredRes.status, 200);
      const viewerFilteredBody =
        (await viewerFilteredRes.json()) as CommentContextResponse;
      assert.equal(viewerFilteredBody.status, 'not_found');
      assert.equal(viewerFilteredBody.comment, null);

      const guestRes = await app.fetch(
        new Request(
          `http://127.0.0.1/api/posts/${postWithCommentsId}/comments/${filteredId}/context`,
        ),
        { DB: rawDb } as never,
      );
      assert.equal(guestRes.status, 200);
      const guestBody = (await guestRes.json()) as CommentContextResponse;
      assert.equal(guestBody.status, 'visible');
      assert.ok(guestBody.comment);
    }

    // 6. Muted-word filtering hides matching comment from viewer
    const mutedWordId = `${prefix}_mw_1`;
    await rawDb
      .prepare(
        `INSERT INTO user_muted_words (id, user_id, keyword, target, actor_scope, action, contexts, mute_notifications, expires_at, created_at)
         VALUES (?, ?, 'comment 5', 'both', 'all', 'hide', '["home","discover","profile"]', 0, NULL, '2026-03-01T00:00:00.000Z')`,
      )
      .bind(mutedWordId, viewerId)
      .run();
    try {
      const mutedWordRes = await app.fetch(
        new Request(
          `http://127.0.0.1/api/posts/${postWithCommentsId}/comments/${commentDefs[5].id}/context`,
          { headers: { cookie: viewerCookie } },
        ),
        { DB: rawDb } as never,
      );
      assert.equal(mutedWordRes.status, 200);
      const mutedWordBody =
        (await mutedWordRes.json()) as CommentContextResponse;
      assert.equal(mutedWordBody.status, 'not_found');
      assert.equal(mutedWordBody.comment, null);
    } finally {
      await rawDb
        .prepare('DELETE FROM user_muted_words WHERE id = ?')
        .bind(mutedWordId)
        .run();
    }

    // 7. Followers-only private post enforces checkPostViewAccess (404 when unauthorized)
    const privatePostId = `${prefix}_private_post`;
    const privateCommentId = `${prefix}_private_c1`;
    await rawDb.batch([
      rawDb
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, tags_json, visibility, likes_count, comments_count, created_at, updated_at)
           VALUES (?, ?, 'Followers only post', '', '[]', 'followers', 0, 1, '2026-03-01T00:00:00.000Z', '2026-03-01T00:00:00.000Z')`,
        )
        .bind(privatePostId, authorId),
      rawDb
        .prepare(
          `INSERT INTO comments (id, post_id, author_id, content, created_at)
           VALUES (?, ?, ?, 'Private post comment', '2026-03-01T00:01:00.000Z')`,
        )
        .bind(privateCommentId, privatePostId, authorId),
    ]);
    try {
      const unauthPrivateRes = await app.fetch(
        new Request(
          `http://127.0.0.1/api/posts/${privatePostId}/comments/${privateCommentId}/context`,
          { headers: { cookie: viewerCookie } },
        ),
        { DB: rawDb } as never,
      );
      assert.equal(unauthPrivateRes.status, 404);
      assert.equal(
        unauthPrivateRes.headers.get('cache-control'),
        'private, no-store',
      );
      assert.deepEqual(await unauthPrivateRes.json(), { error: '帖子不存在' });

      // After viewer follows author, context is accessible with private cache headers
      await rawDb
        .prepare(
          `INSERT INTO user_follows (follower_id, following_id, created_at)
           VALUES (?, ?, '2026-03-01T00:00:00.000Z')`,
        )
        .bind(viewerId, authorId)
        .run();
      const authPrivateRes = await app.fetch(
        new Request(
          `http://127.0.0.1/api/posts/${privatePostId}/comments/${privateCommentId}/context`,
          { headers: { cookie: viewerCookie } },
        ),
        { DB: rawDb } as never,
      );
      assert.equal(authPrivateRes.status, 200);
      assert.equal(
        authPrivateRes.headers.get('cache-control'),
        'private, no-store',
      );
      const authPrivateBody =
        (await authPrivateRes.json()) as CommentContextResponse;
      assert.equal(authPrivateBody.status, 'visible');
      assert.equal(authPrivateBody.comment?.id, privateCommentId);
    } finally {
      await rawDb.batch([
        rawDb
          .prepare(
            'DELETE FROM user_follows WHERE follower_id = ? AND following_id = ?',
          )
          .bind(viewerId, authorId),
        rawDb
          .prepare('DELETE FROM comments WHERE post_id = ?')
          .bind(privatePostId),
        rawDb.prepare('DELETE FROM posts WHERE id = ?').bind(privatePostId),
      ]);
    }
  });
});
