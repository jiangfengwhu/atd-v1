import assert from 'node:assert/strict';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import type {
  D1Database,
  D1PreparedStatement,
} from '@cloudflare/workers-types';
import { Hono } from 'hono';
import { getPlatformProxy } from 'wrangler';
import { postRoutes } from '../src/routes/posts';
import type { AppEnv } from '../src/types';

interface D1CallTracker {
  prepareCalls: number;
  batchCalls: number;
  sqls: string[];
}

function wrapDbWithTracker(db: D1Database, tracker: D1CallTracker): D1Database {
  return new Proxy(db, {
    get(target, prop, receiver) {
      if (prop === 'prepare') {
        return (sql: string) => {
          tracker.prepareCalls += 1;
          tracker.sqls.push(sql);
          return target.prepare(sql);
        };
      }
      if (prop === 'batch') {
        return async (statements: D1PreparedStatement[]) => {
          tracker.batchCalls += 1;
          return target.batch(statements);
        };
      }
      const value = Reflect.get(target, prop, receiver);
      return typeof value === 'function' ? value.bind(target) : value;
    },
  });
}

function createMockExecutionCtx() {
  const pending: Promise<unknown>[] = [];
  return {
    ctx: {
      waitUntil(promise: Promise<unknown>) {
        pending.push(promise);
      },
      passThroughOnException() {},
      props: {},
    },
    pending,
    async flush() {
      await Promise.all(pending.splice(0, pending.length));
    },
  };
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

describe('posts route extracted helpers regression coverage', () => {
  let disposeProxy: () => Promise<void>;
  let rawDb: D1Database;

  const app = new Hono<AppEnv>();
  app.route('/api/posts', postRoutes);

  const prefix = `prh_${Date.now()}`;
  const authorId = `${prefix}_author`;
  const commenterId = `${prefix}_commenter`;
  const mentionedId = `${prefix}_mentioned`;
  const mentionedNickname = `Mention_${prefix.slice(-6)}`;

  const authorToken = `${prefix}_author_tok`;
  const commenterToken = `${prefix}_commenter_tok`;
  const adminToken = `${prefix}_admin_tok`;
  const authorCookie = `session_token=${authorToken}`;
  const commenterCookie = `session_token=${commenterToken}`;
  const adminCookie = `admin_session=${adminToken}`;

  const regularPostId = `${prefix}_post_regular`;
  const feedbackPostId = `${prefix}_post_feedback`;
  const feedbackTicketId = `${prefix}_ticket_feedback`;
  const feedbackQueueId = `${prefix}_queue_feedback`;
  const testTag = `tag_${prefix.slice(-6)}`;

  before(async () => {
    const proxy = await getPlatformProxy<{ DB: D1Database }>({
      configPath: path.resolve(process.cwd(), 'wrangler.toml'),
    });
    rawDb = proxy.env.DB;
    disposeProxy = proxy.dispose;

    const now = '2026-03-01T00:00:00.000Z';
    const [authorHash, commenterHash, adminHash] = await Promise.all([
      sha256Hex(authorToken),
      sha256Hex(commenterToken),
      sha256Hex(adminToken),
    ]);

    await rawDb.batch([
      rawDb
        .prepare(
          `INSERT INTO users (id, email, nickname, nickname_lower, avatar_seed, created_at, updated_at)
           VALUES (?, ?, 'HelperAuthor', 'helperauthor', 'seedA', ?, ?)`,
        )
        .bind(authorId, `${authorId}@example.com`, now, now),
      rawDb
        .prepare(
          `INSERT INTO users (id, email, nickname, nickname_lower, avatar_seed, created_at, updated_at)
           VALUES (?, ?, 'HelperCommenter', 'helpercommenter', 'seedB', ?, ?)`,
        )
        .bind(commenterId, `${commenterId}@example.com`, now, now),
      rawDb
        .prepare(
          `INSERT INTO users (id, email, nickname, nickname_lower, avatar_seed, created_at, updated_at)
           VALUES (?, ?, ?, ?, 'seedM', ?, ?)`,
        )
        .bind(
          mentionedId,
          `${mentionedId}@example.com`,
          mentionedNickname,
          mentionedNickname.toLowerCase(),
          now,
          now,
        ),
      rawDb
        .prepare(
          `INSERT INTO user_profiles (user_id, avatar_url, bio, updated_at) VALUES (?, '', '', ?)`,
        )
        .bind(authorId, now),
      rawDb
        .prepare(
          `INSERT INTO user_profiles (user_id, avatar_url, bio, updated_at) VALUES (?, '', '', ?)`,
        )
        .bind(commenterId, now),
      rawDb
        .prepare(
          `INSERT INTO user_profiles (user_id, avatar_url, bio, updated_at) VALUES (?, '', '', ?)`,
        )
        .bind(mentionedId, now),
      rawDb
        .prepare(
          `INSERT INTO sessions (token_hash, user_id, expires_at, created_at)
           VALUES (?, ?, '2099-01-01T00:00:00.000Z', ?)`,
        )
        .bind(authorHash, authorId, now),
      rawDb
        .prepare(
          `INSERT INTO sessions (token_hash, user_id, expires_at, created_at)
           VALUES (?, ?, '2099-01-01T00:00:00.000Z', ?)`,
        )
        .bind(commenterHash, commenterId, now),
      rawDb
        .prepare(
          `INSERT INTO admin_sessions (token_hash, expires_at, created_at)
           VALUES (?, '2099-01-01T00:00:00.000Z', ?)`,
        )
        .bind(adminHash, now),
      rawDb
        .prepare(
          `INSERT INTO posts (id, author_id, content, tags_json, created_at, updated_at)
           VALUES (?, ?, 'Regular post for metric and comment tests', ?, ?, ?)`,
        )
        .bind(regularPostId, authorId, JSON.stringify([testTag]), now, now),
      rawDb
        .prepare(
          `INSERT INTO post_tags (post_id, tag, post_created_at) VALUES (?, ?, ?)`,
        )
        .bind(regularPostId, testTag, now),
      rawDb
        .prepare(
          `INSERT INTO topic_stats (tag, posts_count, heat_score, updated_at)
           VALUES (?, 1, 10, ?)`,
        )
        .bind(testTag, now),
      rawDb
        .prepare(
          `INSERT INTO posts (id, author_id, content, tags_json, created_at, updated_at)
           VALUES (?, ?, 'Feedback ticket post', '["反馈"]', ?, ?)`,
        )
        .bind(feedbackPostId, authorId, now, now),
      rawDb
        .prepare(
          `INSERT INTO feedback_tickets (id, post_id, author_id, feedback_queue_id, content, status, status_note, updated_by_admin, created_at, updated_at)
           VALUES (?, ?, ?, ?, 'Feedback ticket content', 'pending', '', 0, ?, ?)`,
        )
        .bind(
          feedbackTicketId,
          feedbackPostId,
          authorId,
          feedbackQueueId,
          now,
          now,
        ),
    ]);
  });

  after(async () => {
    try {
      await rawDb.batch([
        rawDb
          .prepare('DELETE FROM notifications WHERE post_id IN (?, ?)')
          .bind(regularPostId, feedbackPostId),
        rawDb
          .prepare('DELETE FROM comment_mentions WHERE post_id IN (?, ?)')
          .bind(regularPostId, feedbackPostId),
        rawDb
          .prepare('DELETE FROM comment_ticket_events WHERE ticket_id = ?')
          .bind(feedbackTicketId),
        rawDb
          .prepare('DELETE FROM feedback_tickets WHERE id = ?')
          .bind(feedbackTicketId),
        rawDb
          .prepare('DELETE FROM comments WHERE post_id IN (?, ?)')
          .bind(regularPostId, feedbackPostId),
        rawDb
          .prepare('DELETE FROM post_metrics WHERE post_id IN (?, ?)')
          .bind(regularPostId, feedbackPostId),
        rawDb
          .prepare('DELETE FROM post_tags WHERE post_id IN (?, ?)')
          .bind(regularPostId, feedbackPostId),
        rawDb.prepare('DELETE FROM topic_stats WHERE tag = ?').bind(testTag),
        rawDb
          .prepare('DELETE FROM posts WHERE id IN (?, ?)')
          .bind(regularPostId, feedbackPostId),
        rawDb
          .prepare('DELETE FROM sessions WHERE user_id IN (?, ?)')
          .bind(authorId, commenterId),
        rawDb
          .prepare('DELETE FROM admin_sessions WHERE token_hash = ?')
          .bind(await sha256Hex(adminToken)),
        rawDb
          .prepare('DELETE FROM user_profiles WHERE user_id IN (?, ?, ?)')
          .bind(authorId, commenterId, mentionedId),
        rawDb
          .prepare('DELETE FROM users WHERE id IN (?, ?, ?)')
          .bind(authorId, commenterId, mentionedId),
      ]);
    } finally {
      await disposeProxy();
    }
  });

  it('POST /:id/view increments viewsCount, updates topic heat, and returns 404 before batching when missing', async () => {
    const missingTracker: D1CallTracker = {
      prepareCalls: 0,
      batchCalls: 0,
      sqls: [],
    };
    const missingRes = await app.fetch(
      new Request(`http://127.0.0.1/api/posts/${prefix}_missing/view`, {
        method: 'POST',
      }),
      { DB: wrapDbWithTracker(rawDb, missingTracker) } as AppEnv['Bindings'],
    );
    assert.equal(missingRes.status, 404);
    assert.deepEqual(await missingRes.json(), { error: '帖子不存在' });
    assert.equal(missingTracker.batchCalls, 0);

    const firstRes = await app.fetch(
      new Request(`http://127.0.0.1/api/posts/${regularPostId}/view`, {
        method: 'POST',
      }),
      { DB: rawDb } as AppEnv['Bindings'],
    );
    assert.equal(firstRes.status, 200);
    assert.deepEqual(await firstRes.json(), { ok: true, viewsCount: 1 });

    const secondRes = await app.fetch(
      new Request(`http://127.0.0.1/api/posts/${regularPostId}/view`, {
        method: 'POST',
      }),
      { DB: rawDb } as AppEnv['Bindings'],
    );
    assert.equal(secondRes.status, 200);
    assert.deepEqual(await secondRes.json(), { ok: true, viewsCount: 2 });

    const topic = await rawDb
      .prepare('SELECT heat_score FROM topic_stats WHERE tag = ? LIMIT 1')
      .bind(testTag)
      .first<{ heat_score: number }>();
    assert.equal(Number(topic?.heat_score), 12);
  });

  it('POST /:id/share validates channel before DB query, handles 404 before batching, and increments sharesCount', async () => {
    const invalidChannelTracker: D1CallTracker = {
      prepareCalls: 0,
      batchCalls: 0,
      sqls: [],
    };
    const invalidChannelRes = await app.fetch(
      new Request(`http://127.0.0.1/api/posts/${prefix}_missing/share`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ channel: 'invalid_channel' }),
      }),
      {
        DB: wrapDbWithTracker(rawDb, invalidChannelTracker),
      } as AppEnv['Bindings'],
    );
    assert.equal(invalidChannelRes.status, 400);
    assert.deepEqual(await invalidChannelRes.json(), {
      error: '分享渠道参数无效',
    });
    assert.equal(
      invalidChannelTracker.prepareCalls,
      0,
      'Invalid channel must return 400 before touching D1',
    );
    assert.equal(invalidChannelTracker.batchCalls, 0);

    const missingTracker: D1CallTracker = {
      prepareCalls: 0,
      batchCalls: 0,
      sqls: [],
    };
    const missingRes = await app.fetch(
      new Request(`http://127.0.0.1/api/posts/${prefix}_missing/share`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ channel: 'copy_text' }),
      }),
      { DB: wrapDbWithTracker(rawDb, missingTracker) } as AppEnv['Bindings'],
    );
    assert.equal(missingRes.status, 404);
    assert.deepEqual(await missingRes.json(), { error: '帖子不存在' });
    assert.equal(missingTracker.batchCalls, 0);

    const defaultShareRes = await app.fetch(
      new Request(`http://127.0.0.1/api/posts/${regularPostId}/share`, {
        method: 'POST',
      }),
      { DB: rawDb } as AppEnv['Bindings'],
    );
    assert.equal(defaultShareRes.status, 200);
    assert.deepEqual(await defaultShareRes.json(), {
      ok: true,
      sharesCount: 1,
      sharePath: `/posts/${regularPostId}`,
      channel: 'copy_link',
    });

    const externalShareRes = await app.fetch(
      new Request(`http://127.0.0.1/api/posts/${regularPostId}/share`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ channel: 'external' }),
      }),
      { DB: rawDb } as AppEnv['Bindings'],
    );
    assert.equal(externalShareRes.status, 200);
    assert.deepEqual(await externalShareRes.json(), {
      ok: true,
      sharesCount: 2,
      sharePath: `/posts/${regularPostId}`,
      channel: 'external',
    });
  });

  it('POST /:id/comments skips waitUntil on self-comment without mentions and fans out identically in regular and feedback-ticket branches', async () => {
    // 1. Self-comment without mentions on regular post -> no background task scheduled
    const selfExec = createMockExecutionCtx();
    const selfRes = await app.fetch(
      new Request(`http://127.0.0.1/api/posts/${regularPostId}/comments`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          cookie: authorCookie,
        },
        body: JSON.stringify({
          content: 'Author self comment without mention',
        }),
      }),
      { DB: rawDb } as AppEnv['Bindings'],
      selfExec.ctx,
    );
    assert.equal(selfRes.status, 201);
    assert.equal(
      selfExec.pending.length,
      0,
      'Self-comment with no mentions must not schedule runInBackground',
    );

    // 2. Regular comment by another user with @mention -> comment + mention notifications with raw content
    const regularExec = createMockExecutionCtx();
    const regularContent = `Regular comment pinging @${mentionedNickname}`;
    const regularRes = await app.fetch(
      new Request(`http://127.0.0.1/api/posts/${regularPostId}/comments`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          cookie: commenterCookie,
        },
        body: JSON.stringify({ content: regularContent }),
      }),
      { DB: rawDb } as AppEnv['Bindings'],
      regularExec.ctx,
    );
    assert.equal(regularRes.status, 201);
    const regularJson = (await regularRes.json()) as {
      comment: { id: string };
    };
    assert.equal(regularExec.pending.length, 1);
    await regularExec.flush();

    const regularNotifs = await rawDb
      .prepare(
        `SELECT recipient_id, actor_id, type, content_preview
         FROM notifications
         WHERE post_id = ? AND comment_id = ?
         ORDER BY type ASC`,
      )
      .bind(regularPostId, regularJson.comment.id)
      .all<{
        recipient_id: string;
        actor_id: string;
        type: string;
        content_preview: string;
      }>();
    assert.equal(regularNotifs.results.length, 2);
    assert.deepEqual(regularNotifs.results, [
      {
        recipient_id: authorId,
        actor_id: commenterId,
        type: 'comment',
        content_preview: regularContent,
      },
      {
        recipient_id: mentionedId,
        actor_id: commenterId,
        type: 'mention',
        content_preview: regularContent,
      },
    ]);

    // 3. Feedback-ticket branch: author + admin (not asOfficial) without mentions -> no background task
    const ticketSelfExec = createMockExecutionCtx();
    const ticketSelfRes = await app.fetch(
      new Request(`http://127.0.0.1/api/posts/${feedbackPostId}/comments`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          cookie: `${authorCookie}; ${adminCookie}`,
        },
        body: JSON.stringify({
          content: 'Author admin transition without mentions',
          ticketStatus: 'in_progress',
        }),
      }),
      { DB: rawDb } as AppEnv['Bindings'],
      ticketSelfExec.ctx,
    );
    assert.equal(ticketSelfRes.status, 201);
    assert.equal(
      ticketSelfExec.pending.length,
      0,
      'Feedback-ticket self-comment without mentions must not schedule runInBackground',
    );

    // 4. Feedback-ticket branch: official transition with @mention -> comment + mention notifications with transition preview
    const ticketExec = createMockExecutionCtx();
    const ticketContent = `Resolved and notifying @${mentionedNickname}`;
    const ticketRes = await app.fetch(
      new Request(`http://127.0.0.1/api/posts/${feedbackPostId}/comments`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          cookie: adminCookie,
        },
        body: JSON.stringify({
          content: ticketContent,
          ticketStatus: 'launched',
          asOfficial: true,
        }),
      }),
      { DB: rawDb } as AppEnv['Bindings'],
      ticketExec.ctx,
    );
    assert.equal(ticketRes.status, 201);
    const ticketJson = (await ticketRes.json()) as {
      comment: { id: string; author: { id: string } };
    };
    assert.equal(ticketExec.pending.length, 1);
    await ticketExec.flush();

    const ticketNotifs = await rawDb
      .prepare(
        `SELECT recipient_id, actor_id, type, content_preview
         FROM notifications
         WHERE post_id = ? AND comment_id = ?
         ORDER BY type ASC`,
      )
      .bind(feedbackPostId, ticketJson.comment.id)
      .all<{
        recipient_id: string;
        actor_id: string;
        type: string;
        content_preview: string;
      }>();
    assert.equal(ticketNotifs.results.length, 2);
    assert.equal(ticketNotifs.results[0].recipient_id, authorId);
    assert.equal(
      ticketNotifs.results[0].actor_id,
      ticketJson.comment.author.id,
    );
    assert.equal(ticketNotifs.results[0].type, 'comment');
    assert.equal(ticketNotifs.results[1].recipient_id, mentionedId);
    assert.equal(
      ticketNotifs.results[1].actor_id,
      ticketJson.comment.author.id,
    );
    assert.equal(ticketNotifs.results[1].type, 'mention');
    assert.equal(
      ticketNotifs.results[0].content_preview,
      ticketNotifs.results[1].content_preview,
      'Author comment notification and mention notification should share transition preview',
    );
    assert.ok(
      ticketNotifs.results[0].content_preview.includes(ticketContent),
      'Transition notification preview should include comment content',
    );
    assert.notEqual(
      ticketNotifs.results[0].content_preview,
      ticketContent,
      'Feedback-ticket branch should preserve transition.notificationPreview instead of raw content',
    );
  });
});
