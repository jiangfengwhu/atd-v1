import assert from 'node:assert/strict';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import type { D1Database } from '@cloudflare/workers-types';
import { Hono } from 'hono';
import { getPlatformProxy } from 'wrangler';
import { ADMIN_SESSION_COOKIE, USER_SESSION_COOKIE } from '../src/lib/cookies';
import { sha256Hex } from '../src/lib/crypto';
import {
  evaluateReplyPermission,
  isValidReplyPolicy,
  normalizeReplyPolicy,
  REPLY_BLOCKED_REASON,
  REPLY_POLICY_FOLLOWING_REASON,
  REPLY_POLICY_MENTIONED_REASON,
  REPLY_POLICY_NONE_REASON,
} from '../src/lib/reply-policy';
import { postRoutes } from '../src/routes/posts';
import type { AppEnv } from '../src/types';

const app = new Hono<AppEnv>();
app.route('/api/posts', postRoutes);

describe('reply-policy pure evaluation unit tests', () => {
  it('validates and normalizes reply policies', () => {
    assert.equal(isValidReplyPolicy('everyone'), true);
    assert.equal(isValidReplyPolicy('following'), true);
    assert.equal(isValidReplyPolicy('mentioned'), true);
    assert.equal(isValidReplyPolicy('none'), true);
    assert.equal(isValidReplyPolicy('invalid'), false);
    assert.equal(isValidReplyPolicy(null), false);
    assert.equal(normalizeReplyPolicy('following'), 'following');
    assert.equal(normalizeReplyPolicy('invalid'), 'everyone');
    assert.equal(normalizeReplyPolicy(undefined), 'everyone');
  });

  it('always exempts post author and official ticket operations', () => {
    const authorRes = evaluateReplyPermission({
      replyPolicy: 'none',
      isAuthor: true,
      isOfficialExempt: false,
      isBlocked: true,
      authorFollowsViewer: false,
      viewerIsMentioned: false,
    });
    assert.equal(authorRes.canReply, true);
    assert.equal(authorRes.code, 'allowed');

    const officialRes = evaluateReplyPermission({
      replyPolicy: 'none',
      isAuthor: false,
      isOfficialExempt: true,
      isBlocked: true,
      authorFollowsViewer: false,
      viewerIsMentioned: false,
    });
    assert.equal(officialRes.canReply, true);
    assert.equal(officialRes.code, 'allowed');
  });

  it('prioritizes bidirectional block over reply_policy', () => {
    const res = evaluateReplyPermission({
      replyPolicy: 'following',
      isAuthor: false,
      isOfficialExempt: false,
      isBlocked: true,
      authorFollowsViewer: false,
      viewerIsMentioned: false,
    });
    assert.equal(res.canReply, false);
    assert.equal(res.code, 'blocked');
    assert.equal(res.reason, REPLY_BLOCKED_REASON);
  });

  it('enforces none, following, mentioned, and everyone rules', () => {
    assert.equal(
      evaluateReplyPermission({
        replyPolicy: 'none',
        isAuthor: false,
        isOfficialExempt: false,
        isBlocked: false,
        authorFollowsViewer: true,
        viewerIsMentioned: true,
      }).reason,
      REPLY_POLICY_NONE_REASON,
    );

    assert.equal(
      evaluateReplyPermission({
        replyPolicy: 'following',
        isAuthor: false,
        isOfficialExempt: false,
        isBlocked: false,
        authorFollowsViewer: false,
        viewerIsMentioned: true,
      }).reason,
      REPLY_POLICY_FOLLOWING_REASON,
    );

    assert.equal(
      evaluateReplyPermission({
        replyPolicy: 'following',
        isAuthor: false,
        isOfficialExempt: false,
        isBlocked: false,
        authorFollowsViewer: true,
        viewerIsMentioned: false,
      }).canReply,
      true,
    );

    assert.equal(
      evaluateReplyPermission({
        replyPolicy: 'mentioned',
        isAuthor: false,
        isOfficialExempt: false,
        isBlocked: false,
        authorFollowsViewer: true,
        viewerIsMentioned: false,
      }).reason,
      REPLY_POLICY_MENTIONED_REASON,
    );

    assert.equal(
      evaluateReplyPermission({
        replyPolicy: 'mentioned',
        isAuthor: false,
        isOfficialExempt: false,
        isBlocked: false,
        authorFollowsViewer: false,
        viewerIsMentioned: true,
      }).canReply,
      true,
    );
  });
});

describe('Post reply_policy API enforcement and serialization', () => {
  let disposeProxy: () => Promise<void>;
  let db: D1Database;

  const prefix = `rpol_${Date.now()}`;
  const authorId = `${prefix}_author`;
  const followedId = `${prefix}_followed`;
  const mentionedId = `${prefix}_mentioned`;
  const strangerId = `${prefix}_stranger`;
  const blockedFollowedId = `${prefix}_blocked`;

  const authorToken = `${prefix}_author_tok`;
  const followedToken = `${prefix}_followed_tok`;
  const mentionedToken = `${prefix}_mentioned_tok`;
  const strangerToken = `${prefix}_stranger_tok`;
  const blockedToken = `${prefix}_blocked_tok`;
  const adminToken = `${prefix}_admin_tok`;

  const mentionedNick = `Mentioned_${prefix.slice(-5)}`;
  const now = '2026-06-01T00:00:00.000Z';
  const futureExp = '2099-01-01T00:00:00.000Z';
  const createdPostIds: string[] = [];

  async function req(
    pathname: string,
    options: {
      method?: string;
      token?: string;
      adminToken?: string;
      body?: unknown;
    } = {},
  ): Promise<Response> {
    const headers: Record<string, string> = {};
    const cookies: string[] = [];
    if (options.token) {
      cookies.push(`${USER_SESSION_COOKIE}=${options.token}`);
    }
    if (options.adminToken) {
      cookies.push(`${ADMIN_SESSION_COOKIE}=${options.adminToken}`);
    }
    if (cookies.length > 0) {
      headers.Cookie = cookies.join('; ');
    }
    if (options.body !== undefined) {
      headers['Content-Type'] = 'application/json';
    }
    return app.fetch(
      new Request(`http://localhost${pathname}`, {
        method: options.method ?? 'GET',
        headers,
        body:
          options.body !== undefined ? JSON.stringify(options.body) : undefined,
      }),
      { DB: db },
    );
  }

  before(async () => {
    const proxy = await getPlatformProxy<{ DB: D1Database }>({
      configPath: path.resolve(process.cwd(), 'wrangler.toml'),
    });
    db = proxy.env.DB;
    disposeProxy = proxy.dispose;

    const users = [
      { id: authorId, nick: `Author_${prefix.slice(-5)}`, token: authorToken },
      {
        id: followedId,
        nick: `Followed_${prefix.slice(-5)}`,
        token: followedToken,
      },
      { id: mentionedId, nick: mentionedNick, token: mentionedToken },
      {
        id: strangerId,
        nick: `Stranger_${prefix.slice(-5)}`,
        token: strangerToken,
      },
      {
        id: blockedFollowedId,
        nick: `Blocked_${prefix.slice(-5)}`,
        token: blockedToken,
      },
    ];

    for (const u of users) {
      await db
        .prepare(
          `INSERT INTO users (id, email, nickname, nickname_lower, avatar_seed, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          u.id,
          `${u.id}@example.com`,
          u.nick,
          u.nick.toLowerCase(),
          `seed_${u.id}`,
          now,
          now,
        )
        .run();

      const tokenHash = await sha256Hex(u.token);
      await db
        .prepare(
          `INSERT INTO sessions (id, user_id, token_hash, expires_at, created_at)
           VALUES (?, ?, ?, ?, ?)`,
        )
        .bind(crypto.randomUUID(), u.id, tokenHash, futureExp, now)
        .run();
    }

    // Create admin session for official ticket transition test
    const adminHash = await sha256Hex(adminToken);
    await db
      .prepare(
        `INSERT INTO admin_sessions (id, token_hash, expires_at, created_at)
         VALUES (?, ?, ?, ?)`,
      )
      .bind(crypto.randomUUID(), adminHash, futureExp, now)
      .run();

    // Author follows followedId and blockedFollowedId
    await db
      .prepare(
        `INSERT INTO user_follows (follower_id, following_id, created_at)
         VALUES (?, ?, ?), (?, ?, ?)`,
      )
      .bind(authorId, followedId, now, authorId, blockedFollowedId, now)
      .run();

    // Author blocks blockedFollowedId
    await db
      .prepare(
        `INSERT INTO user_blocks (blocker_id, blocked_id, created_at)
         VALUES (?, ?, ?)`,
      )
      .bind(authorId, blockedFollowedId, now)
      .run();
  });

  after(async () => {
    try {
      for (const pid of createdPostIds) {
        await db
          .prepare('DELETE FROM comment_ticket_events WHERE post_id = ?')
          .bind(pid)
          .run();
        await db
          .prepare('DELETE FROM feedback_tickets WHERE post_id = ?')
          .bind(pid)
          .run();
        await db
          .prepare('DELETE FROM comment_replies WHERE post_id = ?')
          .bind(pid)
          .run();
        await db
          .prepare('DELETE FROM comment_mentions WHERE post_id = ?')
          .bind(pid)
          .run();
        await db
          .prepare('DELETE FROM comments WHERE post_id = ?')
          .bind(pid)
          .run();
        await db
          .prepare('DELETE FROM post_mentions WHERE post_id = ?')
          .bind(pid)
          .run();
        await db
          .prepare('DELETE FROM post_tags WHERE post_id = ?')
          .bind(pid)
          .run();
        await db
          .prepare('DELETE FROM post_metrics WHERE post_id = ?')
          .bind(pid)
          .run();
        await db
          .prepare('DELETE FROM notifications WHERE post_id = ?')
          .bind(pid)
          .run();
        await db.prepare('DELETE FROM posts WHERE id = ?').bind(pid).run();
      }
      const allIds = [
        authorId,
        followedId,
        mentionedId,
        strangerId,
        blockedFollowedId,
      ];
      const ph = allIds.map(() => '?').join(', ');
      await db
        .prepare(
          `DELETE FROM user_blocks WHERE blocker_id IN (${ph}) OR blocked_id IN (${ph})`,
        )
        .bind(...allIds, ...allIds)
        .run();
      await db
        .prepare(
          `DELETE FROM user_follows WHERE follower_id IN (${ph}) OR following_id IN (${ph})`,
        )
        .bind(...allIds, ...allIds)
        .run();
      await db
        .prepare(`DELETE FROM sessions WHERE user_id IN (${ph})`)
        .bind(...allIds)
        .run();
      await db
        .prepare(`DELETE FROM users WHERE id IN (${ph})`)
        .bind(...allIds)
        .run();
      const adminHash = await sha256Hex(adminToken);
      await db
        .prepare('DELETE FROM admin_sessions WHERE token_hash = ?')
        .bind(adminHash)
        .run();
    } finally {
      await disposeProxy();
    }
  });

  it('defaults replyPolicy to everyone and rejects invalid replyPolicy with 400', async () => {
    const badRes = await req('/api/posts', {
      method: 'POST',
      token: authorToken,
      body: { content: '非法策略测试', replyPolicy: 'vip_only' },
    });
    assert.equal(badRes.status, 400);

    const okRes = await req('/api/posts', {
      method: 'POST',
      token: authorToken,
      body: { content: '默认策略动态' },
    });
    assert.equal(okRes.status, 201);
    const okData = (await okRes.json()) as {
      post: { id: string; replyPolicy: string };
    };
    createdPostIds.push(okData.post.id);
    assert.equal(okData.post.replyPolicy, 'everyone');
  });

  it('enforces following policy for comments and replies, with block priority', async () => {
    const createRes = await req('/api/posts', {
      method: 'POST',
      token: authorToken,
      body: { content: '仅关注者可评论测试', replyPolicy: 'following' },
    });
    assert.equal(createRes.status, 201);
    const { post } = (await createRes.json()) as {
      post: { id: string; replyPolicy: string };
    };
    createdPostIds.push(post.id);
    assert.equal(post.replyPolicy, 'following');

    // Detail endpoint reflects per-viewer permission
    const strangerDetail = (await (
      await req(`/api/posts/${post.id}`, { token: strangerToken })
    ).json()) as {
      post: {
        replyPolicy: string;
        canReply: boolean;
        replyDisabledReason: string | null;
      };
    };
    assert.equal(strangerDetail.post.replyPolicy, 'following');
    assert.equal(strangerDetail.post.canReply, false);
    assert.equal(
      strangerDetail.post.replyDisabledReason,
      REPLY_POLICY_FOLLOWING_REASON,
    );

    const followedDetail = (await (
      await req(`/api/posts/${post.id}`, { token: followedToken })
    ).json()) as {
      post: { canReply: boolean; replyDisabledReason: string | null };
    };
    assert.equal(followedDetail.post.canReply, true);
    assert.equal(followedDetail.post.replyDisabledReason, null);

    // Blocked user gets block reason even though author follows them
    const blockedDetail = (await (
      await req(`/api/posts/${post.id}`, { token: blockedToken })
    ).json()) as {
      post: { canReply: boolean; replyDisabledReason: string | null };
    };
    assert.equal(blockedDetail.post.canReply, false);
    assert.equal(blockedDetail.post.replyDisabledReason, REPLY_BLOCKED_REASON);

    // Stranger cannot comment
    const strangerComment = await req(`/api/posts/${post.id}/comments`, {
      method: 'POST',
      token: strangerToken,
      body: { content: '陌生人尝试评论' },
    });
    assert.equal(strangerComment.status, 403);
    assert.equal(
      ((await strangerComment.json()) as { error: string }).error,
      REPLY_POLICY_FOLLOWING_REASON,
    );

    // Blocked user gets blocked error
    const blockedComment = await req(`/api/posts/${post.id}/comments`, {
      method: 'POST',
      token: blockedToken,
      body: { content: '拉黑用户尝试评论' },
    });
    assert.equal(blockedComment.status, 403);
    assert.equal(
      ((await blockedComment.json()) as { error: string }).error,
      REPLY_BLOCKED_REASON,
    );

    // Followed user CAN comment
    const followedComment = await req(`/api/posts/${post.id}/comments`, {
      method: 'POST',
      token: followedToken,
      body: { content: '被作者关注的用户评论成功' },
    });
    assert.equal(followedComment.status, 201);
    const { comment } = (await followedComment.json()) as {
      comment: { id: string };
    };

    // Stranger cannot reply to that comment
    const strangerReply = await req(
      `/api/posts/${post.id}/comments/${comment.id}/replies`,
      {
        method: 'POST',
        token: strangerToken,
        body: { content: '陌生人尝试回复' },
      },
    );
    assert.equal(strangerReply.status, 403);
    assert.equal(
      ((await strangerReply.json()) as { error: string }).error,
      REPLY_POLICY_FOLLOWING_REASON,
    );

    // Followed user CAN reply
    const followedReply = await req(
      `/api/posts/${post.id}/comments/${comment.id}/replies`,
      {
        method: 'POST',
        token: followedToken,
        body: { content: '被作者关注的用户回复成功' },
      },
    );
    assert.equal(followedReply.status, 201);
  });

  it('enforces mentioned policy using persisted post_mentions', async () => {
    const createRes = await req('/api/posts', {
      method: 'POST',
      token: authorToken,
      body: {
        content: `仅被提及者可评论 @${mentionedNick} 请查看`,
        replyPolicy: 'mentioned',
      },
    });
    assert.equal(createRes.status, 201);
    const { post } = (await createRes.json()) as {
      post: { id: string; replyPolicy: string };
    };
    createdPostIds.push(post.id);
    assert.equal(post.replyPolicy, 'mentioned');

    // Followed user who is NOT mentioned is blocked by mentioned policy
    const followedAttempt = await req(`/api/posts/${post.id}/comments`, {
      method: 'POST',
      token: followedToken,
      body: { content: '未提及但已关注尝试评论' },
    });
    assert.equal(followedAttempt.status, 403);
    assert.equal(
      ((await followedAttempt.json()) as { error: string }).error,
      REPLY_POLICY_MENTIONED_REASON,
    );

    // Mentioned user CAN comment and reply
    const mentionedComment = await req(`/api/posts/${post.id}/comments`, {
      method: 'POST',
      token: mentionedToken,
      body: { content: '被提及用户评论成功' },
    });
    assert.equal(mentionedComment.status, 201);
    const { comment } = (await mentionedComment.json()) as {
      comment: { id: string };
    };

    const mentionedReply = await req(
      `/api/posts/${post.id}/comments/${comment.id}/replies`,
      {
        method: 'POST',
        token: mentionedToken,
        body: { content: '被提及用户回复成功' },
      },
    );
    assert.equal(mentionedReply.status, 201);

    // Non-mentioned user cannot reply
    const strangerReply = await req(
      `/api/posts/${post.id}/comments/${comment.id}/replies`,
      {
        method: 'POST',
        token: strangerToken,
        body: { content: '未提及用户回复' },
      },
    );
    assert.equal(strangerReply.status, 403);
    assert.equal(
      ((await strangerReply.json()) as { error: string }).error,
      REPLY_POLICY_MENTIONED_REASON,
    );
  });

  it('enforces none policy while exempting post author and official feedback ticket operations', async () => {
    const createRes = await req('/api/posts', {
      method: 'POST',
      token: authorToken,
      body: {
        content: '关闭评论的反馈动态 @官方反馈 请关注',
        replyPolicy: 'none',
      },
    });
    assert.equal(createRes.status, 201);
    const { post } = (await createRes.json()) as {
      post: { id: string; replyPolicy: string };
    };
    createdPostIds.push(post.id);
    assert.equal(post.replyPolicy, 'none');

    // Followed user cannot comment
    const followedAttempt = await req(`/api/posts/${post.id}/comments`, {
      method: 'POST',
      token: followedToken,
      body: { content: '尝试评论已关闭评论区的动态' },
    });
    assert.equal(followedAttempt.status, 403);
    assert.equal(
      ((await followedAttempt.json()) as { error: string }).error,
      REPLY_POLICY_NONE_REASON,
    );

    // Author CAN comment and reply on their own post
    const authorComment = await req(`/api/posts/${post.id}/comments`, {
      method: 'POST',
      token: authorToken,
      body: { content: '作者补充说明' },
    });
    assert.equal(authorComment.status, 201);
    const { comment } = (await authorComment.json()) as {
      comment: { id: string };
    };

    const authorReply = await req(
      `/api/posts/${post.id}/comments/${comment.id}/replies`,
      {
        method: 'POST',
        token: authorToken,
        body: { content: '作者二级补充' },
      },
    );
    assert.equal(authorReply.status, 201);

    // Official admin ticket transition (actAsOfficial) is exempt from reply_policy='none'
    const officialComment = await req(`/api/posts/${post.id}/comments`, {
      method: 'POST',
      adminToken,
      body: {
        content: '官方已确认该反馈并排期处理',
        ticketStatus: 'confirmed',
      },
    });
    assert.equal(officialComment.status, 201);

    // Author detail view reports canReply=true, anonymous reports canReply=false
    const authorDetail = (await (
      await req(`/api/posts/${post.id}`, { token: authorToken })
    ).json()) as { post: { canReply: boolean } };
    assert.equal(authorDetail.post.canReply, true);

    const anonDetail = (await (await req(`/api/posts/${post.id}`)).json()) as {
      post: { canReply: boolean; replyDisabledReason: string | null };
    };
    assert.equal(anonDetail.post.canReply, false);
    assert.equal(anonDetail.post.replyDisabledReason, REPLY_POLICY_NONE_REASON);
  });
});
