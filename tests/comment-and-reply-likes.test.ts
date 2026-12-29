import assert from 'node:assert/strict';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import type {
  D1Database,
  DurableObjectNamespace,
} from '@cloudflare/workers-types';
import { Hono } from 'hono';
import { getPlatformProxy } from 'wrangler';
import { computeClientNotificationGroupKey } from '../client/src/lib/notificationGrouping';
import {
  isValidCommentSort,
  mergeCommentsBySort,
  normalizeCommentSort,
} from '../shared/comments';
import { buildDeleteUserAccountStatements } from '../src/lib/account-security';
import { USER_SESSION_COOKIE } from '../src/lib/cookies';
import { sha256Hex } from '../src/lib/crypto';
import {
  buildNotificationGroupKey,
  parseNotificationGroupKey,
} from '../src/lib/notifications';
import {
  deleteCommentCascade,
  deleteCommentReplyCascade,
  deletePostCascade,
} from '../src/lib/posts';
import { authRoutes } from '../src/routes/auth';
import { notificationRoutes } from '../src/routes/notifications';
import {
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
app.route('/api/notifications', notificationRoutes);

function createMockRealtimeNamespace() {
  const pushedEvents: Array<{ userId: string; payload: unknown }> = [];
  const namespace = {
    idFromName(name: string) {
      return { name } as unknown as ReturnType<
        DurableObjectNamespace['idFromName']
      >;
    },
    get(id: ReturnType<DurableObjectNamespace['idFromName']>) {
      const userId = (id as unknown as { name: string }).name;
      return {
        async fetch(_input: RequestInfo | URL, init?: RequestInit) {
          const bodyText =
            typeof init?.body === 'string' ? init.body : undefined;
          pushedEvents.push({
            userId,
            payload: bodyText ? JSON.parse(bodyText) : null,
          });
          return new Response(JSON.stringify({ ok: true }), { status: 200 });
        },
      } as unknown as ReturnType<DurableObjectNamespace['get']>;
    },
  } as unknown as DurableObjectNamespace;

  return { namespace, pushedEvents };
}

interface HydratedReplyRes {
  id: string;
  commentId: string;
  content: string;
  likesCount: number;
  likedByMe: boolean;
  hiddenByAuthor: boolean;
}

interface HydratedCommentRes {
  id: string;
  content: string;
  likesCount: number;
  likedByMe: boolean;
  hiddenByAuthor: boolean;
  replies: HydratedReplyRes[];
  createdAt: string;
}

describe('Comment & reply likes, notifications, cascade cleanup, and most_liked sorting', () => {
  const prefix = `crl_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const persistPath = path.resolve(process.cwd(), '.wrangler/state/v3');
  let proxy: Awaited<ReturnType<typeof getPlatformProxy<{ DB: D1Database }>>>;
  let db: D1Database;
  let realtime: ReturnType<typeof createMockRealtimeNamespace>;

  const createdUserIds: string[] = [];
  const createdPostIds: string[] = [];

  async function seedUser(suffix: string, nickname: string) {
    const id = `${prefix}_u_${suffix}`;
    const email = `${id}@example.com`;
    const token = `${prefix}_tok_${suffix}`;
    const tokenHash = await sha256Hex(token);
    const nowIso = new Date().toISOString();
    const expiresAt = new Date(Date.now() + 86_400_000).toISOString();

    await db.batch([
      db
        .prepare(
          `INSERT INTO users (id, email, nickname, avatar_seed, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?)`,
        )
        .bind(id, email, nickname, id, nowIso, nowIso),
      db
        .prepare(
          `INSERT INTO sessions (token_hash, user_id, expires_at, created_at)
           VALUES (?, ?, ?, ?)`,
        )
        .bind(tokenHash, id, expiresAt, nowIso),
    ]);

    createdUserIds.push(id);
    return {
      id,
      email,
      nickname,
      cookie: `${USER_SESSION_COOKIE}=${token}`,
    };
  }

  async function seedPost(
    suffix: string,
    authorId: string,
    visibility: 'public' | 'followers' = 'public',
  ) {
    const id = `${prefix}_p_${suffix}`;
    const nowIso = new Date().toISOString();
    await db
      .prepare(
        `INSERT INTO posts (id, author_id, content, visibility, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
      )
      .bind(id, authorId, `Post ${suffix}`, visibility, nowIso, nowIso)
      .run();
    createdPostIds.push(id);
    return id;
  }

  async function seedComment(
    suffix: string,
    postId: string,
    authorId: string,
    options?: {
      content?: string;
      createdAt?: string;
      likesCount?: number;
      hiddenByAuthor?: 0 | 1;
    },
  ) {
    const id = `${prefix}_c_${suffix}`;
    const createdAt = options?.createdAt ?? new Date().toISOString();
    const content = options?.content ?? `Comment ${suffix}`;
    const likesCount = options?.likesCount ?? 0;
    const hiddenByAuthor = options?.hiddenByAuthor ?? 0;
    await db
      .prepare(
        `INSERT INTO comments (id, post_id, author_id, content, likes_count, hidden_by_author, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        id,
        postId,
        authorId,
        content,
        likesCount,
        hiddenByAuthor,
        createdAt,
      )
      .run();
    return id;
  }

  async function seedReply(
    suffix: string,
    commentId: string,
    postId: string,
    authorId: string,
    options?: {
      content?: string;
      createdAt?: string;
      likesCount?: number;
      hiddenByAuthor?: 0 | 1;
    },
  ) {
    const id = `${prefix}_r_${suffix}`;
    const createdAt = options?.createdAt ?? new Date().toISOString();
    const content = options?.content ?? `Reply ${suffix}`;
    const likesCount = options?.likesCount ?? 0;
    const hiddenByAuthor = options?.hiddenByAuthor ?? 0;
    await db
      .prepare(
        `INSERT INTO comment_replies (id, comment_id, post_id, author_id, content, likes_count, hidden_by_author, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        id,
        commentId,
        postId,
        authorId,
        content,
        likesCount,
        hiddenByAuthor,
        createdAt,
      )
      .run();
    return id;
  }

  function makeEnv() {
    return {
      DB: db,
      USER_REALTIME: realtime.namespace,
    };
  }

  before(async () => {
    proxy = await getPlatformProxy<{ DB: D1Database }>({
      persist: { path: persistPath },
    });
    db = proxy.env.DB;
    realtime = createMockRealtimeNamespace();
  });

  after(async () => {
    for (const postId of createdPostIds) {
      await db
        .prepare(
          'DELETE FROM comment_reply_likes WHERE reply_id IN (SELECT id FROM comment_replies WHERE post_id = ?)',
        )
        .bind(postId)
        .run();
      await db
        .prepare(
          'DELETE FROM comment_likes WHERE comment_id IN (SELECT id FROM comments WHERE post_id = ?)',
        )
        .bind(postId)
        .run();
      await db
        .prepare('DELETE FROM post_likes WHERE post_id = ?')
        .bind(postId)
        .run();
      await db
        .prepare('DELETE FROM notifications WHERE post_id = ?')
        .bind(postId)
        .run();
      await db
        .prepare('DELETE FROM comment_replies WHERE post_id = ?')
        .bind(postId)
        .run();
      await db
        .prepare('DELETE FROM comments WHERE post_id = ?')
        .bind(postId)
        .run();
      await db.prepare('DELETE FROM posts WHERE id = ?').bind(postId).run();
    }
    for (const userId of createdUserIds) {
      await db
        .prepare(
          'DELETE FROM user_blocks WHERE blocker_id = ? OR blocked_id = ?',
        )
        .bind(userId, userId)
        .run();
      await db
        .prepare(
          'DELETE FROM user_follows WHERE follower_id = ? OR following_id = ?',
        )
        .bind(userId, userId)
        .run();
      await db
        .prepare(
          'DELETE FROM notifications WHERE recipient_id = ? OR actor_id = ?',
        )
        .bind(userId, userId)
        .run();
      await db
        .prepare('DELETE FROM sessions WHERE user_id = ?')
        .bind(userId)
        .run();
      await db.prepare('DELETE FROM users WHERE id = ?').bind(userId).run();
    }
    await proxy.dispose();
  });

  it('verifies migration 0140 schema, tables, indexes, and EXPLAIN QUERY PLAN for most_liked', async () => {
    const commentCols = await db
      .prepare('PRAGMA table_info(comments)')
      .all<{ name: string; dflt_value: string | null }>();
    const replyCols = await db
      .prepare('PRAGMA table_info(comment_replies)')
      .all<{ name: string; dflt_value: string | null }>();

    assert.ok(
      commentCols.results?.some((c) => c.name === 'likes_count'),
      'comments.likes_count column should exist',
    );
    assert.ok(
      replyCols.results?.some((c) => c.name === 'likes_count'),
      'comment_replies.likes_count column should exist',
    );

    const tables = await db
      .prepare(
        `SELECT name FROM sqlite_master
         WHERE type = 'table' AND name IN ('comment_likes', 'comment_reply_likes')`,
      )
      .all<{ name: string }>();
    assert.deepEqual((tables.results ?? []).map((t) => t.name).sort(), [
      'comment_likes',
      'comment_reply_likes',
    ]);

    const indexes = await db
      .prepare(
        `SELECT name FROM sqlite_master
         WHERE type = 'index' AND name IN (
           'idx_comment_likes_user_created',
           'idx_comment_reply_likes_user_created',
           'idx_comments_post_hidden_likes_desc'
         )`,
      )
      .all<{ name: string }>();
    assert.deepEqual((indexes.results ?? []).map((i) => i.name).sort(), [
      'idx_comment_likes_user_created',
      'idx_comment_reply_likes_user_created',
      'idx_comments_post_hidden_likes_desc',
    ]);

    const plan = await db
      .prepare(
        `EXPLAIN QUERY PLAN
         SELECT c.id FROM comments c
         WHERE c.post_id = ? AND c.hidden_by_author = 0
         ORDER BY c.likes_count DESC, c.created_at DESC, c.id DESC
         LIMIT 20`,
      )
      .bind('post-plan-check')
      .all<{ detail: string }>();
    const planText = (plan.results ?? []).map((r) => r.detail).join(' | ');
    assert.match(planText, /idx_comments_post_hidden_likes_desc/);
    assert.doesNotMatch(planText, /USE TEMP B-TREE FOR ORDER BY/i);
  });

  it('toggles likes on comments and replies with auth, visibility, hidden, and block guards, and hydrates likesCount/likedByMe', async () => {
    const author = await seedUser('auth1', 'Author1');
    const liker = await seedUser('liker1', 'Liker1');
    const blocked = await seedUser('blocked1', 'Blocked1');
    const outsider = await seedUser('outsider1', 'Outsider1');

    const publicPostId = await seedPost('pub1', author.id, 'public');
    const followersPostId = await seedPost('fol1', author.id, 'followers');

    const commentId = await seedComment('c1', publicPostId, author.id, {
      content: 'Great insight!',
    });
    const hiddenCommentId = await seedComment(
      'c_hid',
      publicPostId,
      author.id,
      {
        hiddenByAuthor: 1,
      },
    );
    const replyId = await seedReply('r1', commentId, publicPostId, author.id, {
      content: 'Thanks for sharing!',
    });
    const hiddenReplyId = await seedReply(
      'r_hid',
      commentId,
      publicPostId,
      author.id,
      { hiddenByAuthor: 1 },
    );
    const followersCommentId = await seedComment(
      'c_fol',
      followersPostId,
      author.id,
    );

    await db
      .prepare(
        'INSERT INTO user_blocks (blocker_id, blocked_id, created_at) VALUES (?, ?, ?)',
      )
      .bind(author.id, blocked.id, new Date().toISOString())
      .run();

    // 401 unauthenticated
    const unauthCommentRes = await app.request(
      `/api/posts/${publicPostId}/comments/${commentId}/like`,
      { method: 'POST' },
      makeEnv(),
    );
    assert.equal(unauthCommentRes.status, 401);

    const unauthReplyRes = await app.request(
      `/api/posts/${publicPostId}/comments/${commentId}/replies/${replyId}/like`,
      { method: 'POST' },
      makeEnv(),
    );
    assert.equal(unauthReplyRes.status, 401);

    // 404 invisible followers-only post
    const invisibleRes = await app.request(
      `/api/posts/${followersPostId}/comments/${followersCommentId}/like`,
      { method: 'POST', headers: { cookie: outsider.cookie } },
      makeEnv(),
    );
    assert.equal(invisibleRes.status, 404);

    // 403 hidden comment and hidden reply
    const hiddenCommentRes = await app.request(
      `/api/posts/${publicPostId}/comments/${hiddenCommentId}/like`,
      { method: 'POST', headers: { cookie: liker.cookie } },
      makeEnv(),
    );
    assert.equal(hiddenCommentRes.status, 403);

    const hiddenReplyRes = await app.request(
      `/api/posts/${publicPostId}/comments/${commentId}/replies/${hiddenReplyId}/like`,
      { method: 'POST', headers: { cookie: liker.cookie } },
      makeEnv(),
    );
    assert.equal(hiddenReplyRes.status, 403);

    // 403 blocked user
    const blockedCommentRes = await app.request(
      `/api/posts/${publicPostId}/comments/${commentId}/like`,
      { method: 'POST', headers: { cookie: blocked.cookie } },
      makeEnv(),
    );
    assert.equal(blockedCommentRes.status, 403);

    const blockedReplyRes = await app.request(
      `/api/posts/${publicPostId}/comments/${commentId}/replies/${replyId}/like`,
      { method: 'POST', headers: { cookie: blocked.cookie } },
      makeEnv(),
    );
    assert.equal(blockedReplyRes.status, 403);

    // Like comment & reply as liker
    const likeCommentRes = await app.request(
      `/api/posts/${publicPostId}/comments/${commentId}/like`,
      { method: 'POST', headers: { cookie: liker.cookie } },
      makeEnv(),
    );
    assert.equal(likeCommentRes.status, 200);
    assert.deepEqual(await likeCommentRes.json(), {
      ok: true,
      liked: true,
      likesCount: 1,
    });

    const likeReplyRes = await app.request(
      `/api/posts/${publicPostId}/comments/${commentId}/replies/${replyId}/like`,
      { method: 'POST', headers: { cookie: liker.cookie } },
      makeEnv(),
    );
    assert.equal(likeReplyRes.status, 200);
    assert.deepEqual(await likeReplyRes.json(), {
      ok: true,
      liked: true,
      likesCount: 1,
    });

    // Hydrate via GET /:id, GET /:id/comments, GET /:id/comments/:commentId/context
    const detailRes = await app.request(
      `/api/posts/${publicPostId}`,
      { headers: { cookie: liker.cookie } },
      makeEnv(),
    );
    assert.equal(detailRes.status, 200);
    const detailJson = (await detailRes.json()) as {
      comments: HydratedCommentRes[];
    };
    const hydratedComment = detailJson.comments.find((c) => c.id === commentId);
    assert.ok(hydratedComment);
    assert.equal(hydratedComment.likesCount, 1);
    assert.equal(hydratedComment.likedByMe, true);
    const hydratedReply = hydratedComment.replies.find((r) => r.id === replyId);
    assert.ok(hydratedReply);
    assert.equal(hydratedReply.likesCount, 1);
    assert.equal(hydratedReply.likedByMe, true);

    // Guest sees likesCount = 1, likedByMe = false
    const guestCommentsRes = await app.request(
      `/api/posts/${publicPostId}/comments`,
      {},
      makeEnv(),
    );
    assert.equal(guestCommentsRes.status, 200);
    const guestCommentsJson = (await guestCommentsRes.json()) as {
      comments: HydratedCommentRes[];
    };
    const guestComment = guestCommentsJson.comments.find(
      (c) => c.id === commentId,
    );
    assert.equal(guestComment?.likesCount, 1);
    assert.equal(guestComment?.likedByMe, false);
    assert.equal(guestComment?.replies[0]?.likesCount, 1);
    assert.equal(guestComment?.replies[0]?.likedByMe, false);

    // Context endpoint returns likesCount & likedByMe for reply target
    const contextRes = await app.request(
      `/api/posts/${publicPostId}/comments/${replyId}/context`,
      { headers: { cookie: liker.cookie } },
      makeEnv(),
    );
    assert.equal(contextRes.status, 200);
    const contextJson = (await contextRes.json()) as {
      status: string;
      comment: HydratedCommentRes;
    };
    assert.equal(contextJson.status, 'visible');
    assert.equal(contextJson.comment.likesCount, 1);
    assert.equal(contextJson.comment.likedByMe, true);
    assert.equal(contextJson.comment.replies[0]?.likesCount, 1);
    assert.equal(contextJson.comment.replies[0]?.likedByMe, true);

    // Unlike comment & reply
    const unlikeCommentRes = await app.request(
      `/api/posts/${publicPostId}/comments/${commentId}/like`,
      { method: 'POST', headers: { cookie: liker.cookie } },
      makeEnv(),
    );
    assert.deepEqual(await unlikeCommentRes.json(), {
      ok: true,
      liked: false,
      likesCount: 0,
    });

    const unlikeReplyRes = await app.request(
      `/api/posts/${publicPostId}/comments/${commentId}/replies/${replyId}/like`,
      { method: 'POST', headers: { cookie: liker.cookie } },
      makeEnv(),
    );
    assert.deepEqual(await unlikeReplyRes.json(), {
      ok: true,
      liked: false,
      likesCount: 0,
    });
  });

  it('supports most_liked sorting, cursor pagination without duplicates/gaps, defaultCommentSort persistence, and stable mergeCommentsBySort', async () => {
    assert.equal(isValidCommentSort('most_liked'), true);
    assert.equal(normalizeCommentSort('most_liked'), 'most_liked');

    const author = await seedUser('sort_author', 'SortAuthor');
    const postId = await seedPost('sort_post', author.id, 'public');

    // Seed 5 comments with varying likes_count and timestamps
    const c1 = await seedComment('s1', postId, author.id, {
      likesCount: 5,
      createdAt: '2026-08-01T10:00:00.000Z',
    });
    const c2 = await seedComment('s2', postId, author.id, {
      likesCount: 10,
      createdAt: '2026-08-01T09:00:00.000Z',
    });
    const c3 = await seedComment('s3', postId, author.id, {
      likesCount: 5,
      createdAt: '2026-08-01T11:00:00.000Z',
    });
    const c4 = await seedComment('s4', postId, author.id, {
      likesCount: 0,
      createdAt: '2026-08-01T12:00:00.000Z',
    });
    const c5 = await seedComment('s5', postId, author.id, {
      likesCount: 10,
      createdAt: '2026-08-01T09:30:00.000Z',
    });

    // Expected order: c5 (10, 09:30), c2 (10, 09:00), c3 (5, 11:00), c1 (5, 10:00), c4 (0, 12:00)
    const collectedIds: string[] = [];
    let cursor: string | null = null;
    let pages = 0;
    do {
      const qs = new URLSearchParams({ sort: 'most_liked', limit: '2' });
      if (cursor) qs.set('cursor', cursor);
      const res = await app.request(
        `/api/posts/${postId}/comments?${qs.toString()}`,
        {},
        makeEnv(),
      );
      assert.equal(res.status, 200);
      const body = (await res.json()) as {
        comments: HydratedCommentRes[];
        commentPagination: {
          hasMore: boolean;
          nextCursor: string | null;
          sort: string;
        };
      };
      assert.equal(body.commentPagination.sort, 'most_liked');
      collectedIds.push(...body.comments.map((cm) => cm.id));
      cursor = body.commentPagination.nextCursor;
      pages += 1;
      assert.ok(pages <= 5, 'pagination should terminate');
    } while (cursor);

    assert.deepEqual(collectedIds, [c5, c2, c3, c1, c4]);

    // Cursor encode/decode round-trip and validation
    const encoded = encodeCommentCursor('2026-08-01T09:30:00.000Z', c5, {
      sort: 'most_liked',
      likesCount: 10,
    });
    assert.deepEqual(decodeCommentCursor(encoded), {
      createdAt: '2026-08-01T09:30:00.000Z',
      id: c5,
      sort: 'most_liked',
      likesCount: 10,
    });

    // Mismatched cursor sort rejected with 400
    const newestCursor = encodeCommentCursor('2026-08-01T09:30:00.000Z', c5, {
      sort: 'newest',
    });
    const badCursorRes = await app.request(
      `/api/posts/${postId}/comments?sort=most_liked&cursor=${encodeURIComponent(newestCursor)}`,
      {},
      makeEnv(),
    );
    assert.equal(badCursorRes.status, 400);

    // Persist defaultCommentSort = 'most_liked'
    const prefRes = await app.request(
      '/api/users/me/comment-preferences',
      {
        method: 'PUT',
        headers: {
          cookie: author.cookie,
          'content-type': 'application/json',
        },
        body: JSON.stringify({ defaultCommentSort: 'most_liked' }),
      },
      makeEnv(),
    );
    assert.equal(prefRes.status, 200);
    assert.deepEqual(await prefRes.json(), {
      ok: true,
      defaultCommentSort: 'most_liked',
    });

    const defaultSortCommentsRes = await app.request(
      `/api/posts/${postId}/comments?limit=5`,
      { headers: { cookie: author.cookie } },
      makeEnv(),
    );
    assert.equal(defaultSortCommentsRes.status, 200);
    const defaultBody = (await defaultSortCommentsRes.json()) as {
      comments: HydratedCommentRes[];
      commentPagination: { sort: string };
    };
    assert.equal(defaultBody.commentPagination.sort, 'most_liked');
    assert.deepEqual(
      defaultBody.comments.map((cm) => cm.id),
      [c5, c2, c3, c1, c4],
    );

    // mergeCommentsBySort preserves order in most_liked mode without jumping
    const existing = [
      { id: c5, createdAt: '2026-08-01T09:30:00.000Z', likesCount: 10 },
      { id: c2, createdAt: '2026-08-01T09:00:00.000Z', likesCount: 10 },
    ];
    const updatedInPlace = mergeCommentsBySort(
      existing,
      [{ id: c2, createdAt: '2026-08-01T09:00:00.000Z', likesCount: 11 }],
      'most_liked',
    );
    assert.deepEqual(
      updatedInPlace.map((i) => i.id),
      [c5, c2],
    );
    assert.equal(updatedInPlace[1]?.likesCount, 11);
  });

  it('creates isolated comment/reply like notifications, suppresses self-likes, and revokes only matching unread notifications on unlike', async () => {
    const author = await seedUser('notif_author', 'NotifAuthor');
    const liker = await seedUser('notif_liker', 'NotifLiker');
    const postId = await seedPost('notif_post', author.id, 'public');
    const commentId = await seedComment('notif_c1', postId, author.id, {
      content: 'Comment worth liking',
    });
    const replyId = await seedReply('notif_r1', commentId, postId, author.id, {
      content: 'Reply worth liking',
    });

    // Self-like should not create a notification
    const selfLikeRes = await app.request(
      `/api/posts/${postId}/comments/${commentId}/like`,
      { method: 'POST', headers: { cookie: author.cookie } },
      makeEnv(),
    );
    assert.equal(selfLikeRes.status, 200);
    const selfNotifs = await db
      .prepare(
        'SELECT id FROM notifications WHERE recipient_id = ? AND post_id = ?',
      )
      .bind(author.id, postId)
      .all();
    assert.equal(selfNotifs.results?.length ?? 0, 0);

    // Liker likes post, comment, and reply
    assert.equal(
      (
        await app.request(
          `/api/posts/${postId}/like`,
          { method: 'POST', headers: { cookie: liker.cookie } },
          makeEnv(),
        )
      ).status,
      200,
    );
    assert.equal(
      (
        await app.request(
          `/api/posts/${postId}/comments/${commentId}/like`,
          { method: 'POST', headers: { cookie: liker.cookie } },
          makeEnv(),
        )
      ).status,
      200,
    );
    assert.equal(
      (
        await app.request(
          `/api/posts/${postId}/comments/${commentId}/replies/${replyId}/like`,
          { method: 'POST', headers: { cookie: liker.cookie } },
          makeEnv(),
        )
      ).status,
      200,
    );

    // Group key isolation check (server & client)
    const postGroupKey = buildNotificationGroupKey({
      id: 'n-post',
      type: 'like',
      postId,
      commentId: null,
      createdAt: '2026-08-01T10:00:00.000Z',
    });
    const commentGroupKey = buildNotificationGroupKey({
      id: 'n-comment',
      type: 'like',
      postId,
      commentId,
      createdAt: '2026-08-01T10:00:00.000Z',
    });
    assert.equal(postGroupKey, `like:${postId}`);
    assert.equal(commentGroupKey, `comment_like:${postId}:${commentId}`);
    assert.deepEqual(parseNotificationGroupKey(commentGroupKey), {
      kind: 'comment_like',
      type: 'like',
      postId,
      commentId,
    });
    assert.equal(
      computeClientNotificationGroupKey({
        id: 'n-comment',
        type: 'like',
        post: { id: postId },
        commentId,
        contentPreview: 'Comment worth liking',
        createdAt: '2026-08-01T10:00:00.000Z',
      }),
      commentGroupKey,
    );

    // Grouped notifications API returns 3 separate cards (post like, comment like, reply like)
    const listRes = await app.request(
      '/api/notifications?grouped=true&type=like',
      { headers: { cookie: author.cookie } },
      makeEnv(),
    );
    assert.equal(listRes.status, 200);
    const listJson = (await listRes.json()) as {
      notifications: Array<{ groupKey: string; commentId: string | null }>;
      unreadCount: number;
    };
    const keys = listJson.notifications.map((n) => n.groupKey).sort();
    assert.deepEqual(
      keys,
      [
        `comment_like:${postId}:${commentId}`,
        `comment_like:${postId}:${replyId}`,
        `like:${postId}`,
      ].sort(),
    );
    assert.equal(listJson.unreadCount, 3);

    // Unlike comment -> only comment-like notification is cleared; post like and reply like remain
    assert.equal(
      (
        await app.request(
          `/api/posts/${postId}/comments/${commentId}/like`,
          { method: 'POST', headers: { cookie: liker.cookie } },
          makeEnv(),
        )
      ).status,
      200,
    );
    const afterUnlikeCommentRes = await app.request(
      '/api/notifications?grouped=true&type=like',
      { headers: { cookie: author.cookie } },
      makeEnv(),
    );
    const afterUnlikeCommentJson = (await afterUnlikeCommentRes.json()) as {
      notifications: Array<{ groupKey: string }>;
      unreadCount: number;
    };
    assert.deepEqual(
      afterUnlikeCommentJson.notifications.map((n) => n.groupKey).sort(),
      [`comment_like:${postId}:${replyId}`, `like:${postId}`].sort(),
    );
    assert.equal(afterUnlikeCommentJson.unreadCount, 2);

    // Unlike post -> only post-like notification is cleared; reply like remains
    assert.equal(
      (
        await app.request(
          `/api/posts/${postId}/like`,
          { method: 'POST', headers: { cookie: liker.cookie } },
          makeEnv(),
        )
      ).status,
      200,
    );
    const afterUnlikePostRes = await app.request(
      '/api/notifications?grouped=true&type=like',
      { headers: { cookie: author.cookie } },
      makeEnv(),
    );
    const afterUnlikePostJson = (await afterUnlikePostRes.json()) as {
      notifications: Array<{ groupKey: string }>;
      unreadCount: number;
    };
    assert.deepEqual(
      afterUnlikePostJson.notifications.map((n) => n.groupKey),
      [`comment_like:${postId}:${replyId}`],
    );
    assert.equal(afterUnlikePostJson.unreadCount, 1);
  });

  it('cleans up comment_likes and comment_reply_likes in reply, comment, post, and account cascade deletions', async () => {
    const owner = await seedUser('cas_owner', 'CasOwner');
    const liker = await seedUser('cas_liker', 'CasLiker');
    const departing = await seedUser('cas_depart', 'CasDepart');

    // 1. Reply cascade delete
    const post1 = await seedPost('cas_p1', owner.id);
    const c1 = await seedComment('cas_c1', post1, owner.id);
    const r1 = await seedReply('cas_r1', c1, post1, owner.id, {
      content: 'Reply to delete',
    });
    await app.request(
      `/api/posts/${post1}/comments/${c1}/replies/${r1}/like`,
      { method: 'POST', headers: { cookie: liker.cookie } },
      makeEnv(),
    );
    await deleteCommentReplyCascade(makeEnv(), {
      postId: post1,
      commentId: c1,
      replyId: r1,
      replyAuthorId: owner.id,
      replyContent: 'Reply to delete',
    });
    const r1Likes = await db
      .prepare(
        'SELECT COUNT(*) AS cnt FROM comment_reply_likes WHERE reply_id = ?',
      )
      .bind(r1)
      .first<{ cnt: number }>();
    assert.equal(Number(r1Likes?.cnt ?? 0), 0);

    // 2. Comment cascade delete (cleans comment_likes + child comment_reply_likes)
    const r2 = await seedReply('cas_r2', c1, post1, owner.id);
    await app.request(
      `/api/posts/${post1}/comments/${c1}/like`,
      { method: 'POST', headers: { cookie: liker.cookie } },
      makeEnv(),
    );
    await app.request(
      `/api/posts/${post1}/comments/${c1}/replies/${r2}/like`,
      { method: 'POST', headers: { cookie: liker.cookie } },
      makeEnv(),
    );
    await deleteCommentCascade(makeEnv(), post1, c1);
    const c1Likes = await db
      .prepare('SELECT COUNT(*) AS cnt FROM comment_likes WHERE comment_id = ?')
      .bind(c1)
      .first<{ cnt: number }>();
    const r2Likes = await db
      .prepare(
        'SELECT COUNT(*) AS cnt FROM comment_reply_likes WHERE reply_id = ?',
      )
      .bind(r2)
      .first<{ cnt: number }>();
    assert.equal(Number(c1Likes?.cnt ?? 0), 0);
    assert.equal(Number(r2Likes?.cnt ?? 0), 0);

    // 3. Post cascade delete
    const post2 = await seedPost('cas_p2', owner.id);
    const c2 = await seedComment('cas_c2', post2, owner.id);
    const r3 = await seedReply('cas_r3', c2, post2, owner.id);
    await app.request(
      `/api/posts/${post2}/comments/${c2}/like`,
      { method: 'POST', headers: { cookie: liker.cookie } },
      makeEnv(),
    );
    await app.request(
      `/api/posts/${post2}/comments/${c2}/replies/${r3}/like`,
      { method: 'POST', headers: { cookie: liker.cookie } },
      makeEnv(),
    );
    await deletePostCascade(makeEnv(), post2);
    const c2Likes = await db
      .prepare('SELECT COUNT(*) AS cnt FROM comment_likes WHERE comment_id = ?')
      .bind(c2)
      .first<{ cnt: number }>();
    const r3Likes = await db
      .prepare(
        'SELECT COUNT(*) AS cnt FROM comment_reply_likes WHERE reply_id = ?',
      )
      .bind(r3)
      .first<{ cnt: number }>();
    assert.equal(Number(c2Likes?.cnt ?? 0), 0);
    assert.equal(Number(r3Likes?.cnt ?? 0), 0);

    // 4. Account deletion cascade (decrements likes_count on others' comments/replies and deletes own likes & likes on own comments/replies)
    const post3 = await seedPost('cas_p3', owner.id);
    const ownerComment = await seedComment('cas_owner_c', post3, owner.id);
    const ownerReply = await seedReply(
      'cas_owner_r',
      ownerComment,
      post3,
      owner.id,
    );
    const departComment = await seedComment('cas_dep_c', post3, departing.id);

    // Departing user likes owner's comment & reply
    await app.request(
      `/api/posts/${post3}/comments/${ownerComment}/like`,
      { method: 'POST', headers: { cookie: departing.cookie } },
      makeEnv(),
    );
    await app.request(
      `/api/posts/${post3}/comments/${ownerComment}/replies/${ownerReply}/like`,
      { method: 'POST', headers: { cookie: departing.cookie } },
      makeEnv(),
    );
    // Liker likes departing user's comment
    await app.request(
      `/api/posts/${post3}/comments/${departComment}/like`,
      { method: 'POST', headers: { cookie: liker.cookie } },
      makeEnv(),
    );

    const statements = buildDeleteUserAccountStatements(
      db,
      departing.id,
      departing.email,
      new Date().toISOString(),
    );
    await db.batch(statements);

    const ownerCommentAfter = await db
      .prepare('SELECT likes_count FROM comments WHERE id = ?')
      .bind(ownerComment)
      .first<{ likes_count: number }>();
    const ownerReplyAfter = await db
      .prepare('SELECT likes_count FROM comment_replies WHERE id = ?')
      .bind(ownerReply)
      .first<{ likes_count: number }>();
    const departLikesLeft = await db
      .prepare(
        'SELECT COUNT(*) AS cnt FROM comment_likes WHERE user_id = ? OR comment_id = ?',
      )
      .bind(departing.id, departComment)
      .first<{ cnt: number }>();
    const departReplyLikesLeft = await db
      .prepare(
        'SELECT COUNT(*) AS cnt FROM comment_reply_likes WHERE user_id = ?',
      )
      .bind(departing.id)
      .first<{ cnt: number }>();

    assert.equal(Number(ownerCommentAfter?.likes_count ?? -1), 0);
    assert.equal(Number(ownerReplyAfter?.likes_count ?? -1), 0);
    assert.equal(Number(departLikesLeft?.cnt ?? -1), 0);
    assert.equal(Number(departReplyLikesLeft?.cnt ?? -1), 0);
  });
});
