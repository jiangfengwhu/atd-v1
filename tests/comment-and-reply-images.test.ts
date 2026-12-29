import assert from 'node:assert/strict';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import type { D1Database } from '@cloudflare/workers-types';
import { Hono } from 'hono';
import { getPlatformProxy } from 'wrangler';
import { USER_SESSION_COOKIE } from '../src/lib/cookies';
import { sha256Hex } from '../src/lib/crypto';
import {
  buildFullUserArchive,
  resolveExportConfig,
} from '../src/lib/data-export';
import { postRoutes } from '../src/routes/posts';
import type { AppEnv } from '../src/types';

const app = new Hono<AppEnv>();
app.route('/api/posts', postRoutes);

describe('Comment and reply multi-image attachments and require_alt_text validation', () => {
  let disposeProxy: () => Promise<void>;
  let db: D1Database;

  const prefix = `cimg_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const postAuthorId = `${prefix}_post_author`;
  const commenterId = `${prefix}_commenter`;
  const strictAltUserId = `${prefix}_strict_alt`;

  const commenterToken = `${prefix}_tok_commenter`;
  const strictAltToken = `${prefix}_tok_strict_alt`;

  const postId = `${prefix}_post`;
  const now = '2026-06-01T00:00:00.000Z';
  const futureExp = '2099-01-01T00:00:00.000Z';

  function makeCookie(token: string) {
    return `${USER_SESSION_COOKIE}=${token}`;
  }

  async function runRequest(
    urlPath: string,
    init: {
      method: 'GET' | 'POST' | 'PATCH' | 'DELETE';
      token?: string | null;
      body?: unknown;
    },
  ): Promise<Response> {
    const headers = new Headers();
    if (init.token) {
      headers.set('Cookie', makeCookie(init.token));
    }
    let bodyStr: string | undefined;
    if (init.body !== undefined) {
      headers.set('Content-Type', 'application/json');
      bodyStr = JSON.stringify(init.body);
    }

    const waitUntilPromises: Promise<unknown>[] = [];
    const executionCtx = {
      waitUntil(promise: Promise<unknown>) {
        waitUntilPromises.push(promise);
      },
      passThroughOnException() {},
    } as unknown as ExecutionContext;

    const res = await app.request(
      `http://localhost${urlPath}`,
      {
        method: init.method,
        headers,
        ...(bodyStr !== undefined ? { body: bodyStr } : {}),
      },
      { DB: db },
      executionCtx,
    );
    await Promise.allSettled(waitUntilPromises);
    return res;
  }

  before(async () => {
    const proxy = await getPlatformProxy<{ DB: D1Database }>({
      configPath: path.resolve(process.cwd(), 'wrangler.toml'),
      persist: { path: path.resolve(process.cwd(), '.wrangler/state/v3') },
    });
    db = proxy.env.DB;
    disposeProxy = proxy.dispose;

    const [commenterHash, strictAltHash] = await Promise.all([
      sha256Hex(commenterToken),
      sha256Hex(strictAltToken),
    ]);

    await db.batch([
      db
        .prepare(
          `INSERT INTO users (id, email, nickname, avatar_seed, require_alt_text, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          postAuthorId,
          `${postAuthorId}@example.com`,
          'PostAuthor',
          'seed1',
          0,
          now,
          now,
        ),
      db
        .prepare(
          `INSERT INTO users (id, email, nickname, avatar_seed, require_alt_text, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          commenterId,
          `${commenterId}@example.com`,
          'Commenter',
          'seed2',
          0,
          now,
          now,
        ),
      db
        .prepare(
          `INSERT INTO users (id, email, nickname, avatar_seed, require_alt_text, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          strictAltUserId,
          `${strictAltUserId}@example.com`,
          'StrictAltUser',
          'seed3',
          1,
          now,
          now,
        ),
      db
        .prepare(
          `INSERT INTO sessions (id, user_id, token_hash, expires_at, created_at)
           VALUES (?, ?, ?, ?, ?)`,
        )
        .bind(`${prefix}_sess1`, commenterId, commenterHash, futureExp, now),
      db
        .prepare(
          `INSERT INTO sessions (id, user_id, token_hash, expires_at, created_at)
           VALUES (?, ?, ?, ?, ?)`,
        )
        .bind(
          `${prefix}_sess2`,
          strictAltUserId,
          strictAltHash,
          futureExp,
          now,
        ),
      db
        .prepare(
          `INSERT INTO posts (id, author_id, content, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?)`,
        )
        .bind(postId, postAuthorId, 'Test post for comment images', now, now),
    ]);
  });

  after(async () => {
    await db.batch([
      db.prepare('DELETE FROM notifications WHERE post_id = ?').bind(postId),
      db.prepare('DELETE FROM comment_mentions WHERE post_id = ?').bind(postId),
      db.prepare('DELETE FROM comment_replies WHERE post_id = ?').bind(postId),
      db.prepare('DELETE FROM comments WHERE post_id = ?').bind(postId),
      db.prepare('DELETE FROM posts WHERE id = ?').bind(postId),
      db
        .prepare('DELETE FROM sessions WHERE user_id IN (?, ?, ?)')
        .bind(postAuthorId, commenterId, strictAltUserId),
      db
        .prepare('DELETE FROM users WHERE id IN (?, ?, ?)')
        .bind(postAuthorId, commenterId, strictAltUserId),
    ]);
    await disposeProxy();
  });

  it('rejects invalid image payloads and empty text without images on comments and replies', async () => {
    // 1. Empty content with no images on comment -> 400
    const emptyCommentRes = await runRequest(`/api/posts/${postId}/comments`, {
      method: 'POST',
      token: commenterToken,
      body: { content: '   ', images: [] },
    });
    assert.equal(emptyCommentRes.status, 400);

    // 2. More than 4 images -> 400
    const fiveImages = Array.from({ length: 5 }, (_, idx) => ({
      url: `https://example.com/img-${idx}.png`,
      alt: `img ${idx}`,
    }));
    const tooManyRes = await runRequest(`/api/posts/${postId}/comments`, {
      method: 'POST',
      token: commenterToken,
      body: { content: 'too many', images: fiveImages },
    });
    assert.equal(tooManyRes.status, 400);

    // 3. Invalid image URL (javascript:) -> 400
    const badUrlRes = await runRequest(`/api/posts/${postId}/comments`, {
      method: 'POST',
      token: commenterToken,
      body: {
        content: 'bad url',
        images: [{ url: 'javascript:alert(1)', alt: 'xss' }],
      },
    });
    assert.equal(badUrlRes.status, 400);

    // 4. Alt text exceeding 1000 characters -> 400
    const longAltRes = await runRequest(`/api/posts/${postId}/comments`, {
      method: 'POST',
      token: commenterToken,
      body: {
        content: 'long alt',
        images: [
          { url: '/api/uploads/img_sample_01.png', alt: 'a'.repeat(1001) },
        ],
      },
    });
    assert.equal(longAltRes.status, 400);
  });

  it('enforces require_alt_text on both comments and replies', async () => {
    // Missing alt on comment -> 400
    const missingAltComment = await runRequest(
      `/api/posts/${postId}/comments`,
      {
        method: 'POST',
        token: strictAltToken,
        body: {
          content: 'comment missing alt',
          images: [{ url: '/api/uploads/img_alt_01.png', alt: '   ' }],
        },
      },
    );
    assert.equal(missingAltComment.status, 400);
    const missingAltBody = (await missingAltComment.json()) as {
      error?: string;
    };
    assert.match(missingAltBody.error ?? '', /替代文本|Alt/);

    // Valid alt on comment -> 201
    const validAltComment = await runRequest(`/api/posts/${postId}/comments`, {
      method: 'POST',
      token: strictAltToken,
      body: {
        content: '',
        images: [
          {
            url: '/api/uploads/img_alt_01.png',
            alt: '屏幕截图：无障碍设置面板',
          },
        ],
      },
    });
    assert.equal(validAltComment.status, 201);
    const createdComment = (await validAltComment.json()) as {
      comment: {
        id: string;
        content: string;
        images: Array<{ url: string; alt: string }>;
      };
    };
    assert.equal(createdComment.comment.content, '');
    assert.deepEqual(createdComment.comment.images, [
      { url: '/api/uploads/img_alt_01.png', alt: '屏幕截图：无障碍设置面板' },
    ]);

    // Missing alt on reply -> 400
    const missingAltReply = await runRequest(
      `/api/posts/${postId}/comments/${createdComment.comment.id}/replies`,
      {
        method: 'POST',
        token: strictAltToken,
        body: {
          content: 'reply missing alt',
          images: [
            { url: '/api/uploads/img_reply_01.png', alt: '第一张有描述' },
            { url: '/api/uploads/img_reply_02.png', alt: '' },
          ],
        },
      },
    );
    assert.equal(missingAltReply.status, 400);

    // Valid alt on image-only reply -> 201
    const validAltReply = await runRequest(
      `/api/posts/${postId}/comments/${createdComment.comment.id}/replies`,
      {
        method: 'POST',
        token: strictAltToken,
        body: {
          content: '',
          images: [{ url: '/api/uploads/img_reply_01.png', alt: '示意图说明' }],
        },
      },
    );
    assert.equal(validAltReply.status, 201);
    const createdReply = (await validAltReply.json()) as {
      reply: {
        id: string;
        content: string;
        images: Array<{ url: string; alt: string }>;
      };
    };
    assert.equal(createdReply.reply.content, '');
    assert.deepEqual(createdReply.reply.images, [
      { url: '/api/uploads/img_reply_01.png', alt: '示意图说明' },
    ]);
  });

  it('persists multi-image comments/replies across list, context, edit, and data export', async () => {
    const commentImages = [
      {
        url: '/api/uploads/img_comment_01.png',
        alt: '图一',
        focus: { x: 0.25, y: 0.75 },
      },
      { url: '/api/uploads/img_comment_02.webp', alt: '图二' },
    ];
    const createCommentRes = await runRequest(`/api/posts/${postId}/comments`, {
      method: 'POST',
      token: commenterToken,
      body: {
        content: '带图主评论',
        images: commentImages,
      },
    });
    assert.equal(createCommentRes.status, 201);
    const { comment } = (await createCommentRes.json()) as {
      comment: { id: string; images: unknown[] };
    };
    assert.deepEqual(comment.images, commentImages);

    const replyImages = [
      { url: '/api/uploads/img_reply_persist_01.jpg', alt: '回复配图' },
    ];
    const createReplyRes = await runRequest(
      `/api/posts/${postId}/comments/${comment.id}/replies`,
      {
        method: 'POST',
        token: commenterToken,
        body: {
          content: '带图二级回复',
          images: replyImages,
        },
      },
    );
    assert.equal(createReplyRes.status, 201);
    const { reply } = (await createReplyRes.json()) as {
      reply: { id: string; images: unknown[] };
    };
    assert.deepEqual(reply.images, replyImages);

    // 1. Verify GET /:id/comments returns images on both comment and reply
    const listRes = await runRequest(`/api/posts/${postId}/comments`, {
      method: 'GET',
      token: commenterToken,
    });
    assert.equal(listRes.status, 200);
    const listBody = (await listRes.json()) as {
      comments: Array<{
        id: string;
        images?: unknown[];
        replies?: Array<{ id: string; images?: unknown[] }>;
      }>;
    };
    const foundComment = listBody.comments.find((c) => c.id === comment.id);
    assert.ok(foundComment);
    assert.deepEqual(foundComment.images, commentImages);
    const foundReply = foundComment.replies?.find((r) => r.id === reply.id);
    assert.ok(foundReply);
    assert.deepEqual(foundReply.images, replyImages);

    // 2. Verify GET /:id/comments/:commentId/context returns images
    const ctxRes = await runRequest(
      `/api/posts/${postId}/comments/${reply.id}/context`,
      {
        method: 'GET',
        token: commenterToken,
      },
    );
    assert.equal(ctxRes.status, 200);
    const ctxBody = (await ctxRes.json()) as {
      status: string;
      comment: {
        id: string;
        images?: unknown[];
        replies?: Array<{ id: string; images?: unknown[] }>;
      } | null;
    };
    assert.equal(ctxBody.status, 'visible');
    assert.deepEqual(ctxBody.comment?.images, commentImages);
    assert.deepEqual(
      ctxBody.comment?.replies?.find((r) => r.id === reply.id)?.images,
      replyImages,
    );

    // 3. Verify PATCH preserves images and allows empty content when images exist
    const patchCommentRes = await runRequest(
      `/api/posts/${postId}/comments/${comment.id}`,
      {
        method: 'PATCH',
        token: commenterToken,
        body: { content: '' },
      },
    );
    assert.equal(patchCommentRes.status, 200);
    const patchedCommentBody = (await patchCommentRes.json()) as {
      comment: { content: string; images?: unknown[] };
    };
    assert.equal(patchedCommentBody.comment.content, '');
    assert.deepEqual(patchedCommentBody.comment.images, commentImages);

    const patchReplyRes = await runRequest(
      `/api/posts/${postId}/comments/${comment.id}/replies/${reply.id}`,
      {
        method: 'PATCH',
        token: commenterToken,
        body: { content: '' },
      },
    );
    assert.equal(patchReplyRes.status, 200);
    const patchedReplyBody = (await patchReplyRes.json()) as {
      reply: { content: string; images?: unknown[] };
    };
    assert.equal(patchedReplyBody.reply.content, '');
    assert.deepEqual(patchedReplyBody.reply.images, replyImages);

    // 4. Verify data export includes images on comments and commentReplies
    const archive = await buildFullUserArchive(
      db,
      commenterId,
      resolveExportConfig({}),
    );
    const exportedComment = archive.content.comments.find(
      (c) => c.id === comment.id,
    );
    assert.ok(exportedComment);
    assert.deepEqual(exportedComment.images, commentImages);

    const exportedReply = archive.content.commentReplies.find(
      (r) => r.id === reply.id,
    );
    assert.ok(exportedReply);
    assert.deepEqual(exportedReply.images, replyImages);
  });
});
