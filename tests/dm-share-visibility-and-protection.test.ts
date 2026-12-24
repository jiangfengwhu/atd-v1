import assert from 'node:assert/strict';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import type {
  D1Database,
  DurableObjectId,
  DurableObjectNamespace,
  DurableObjectStub,
  ExecutionContext,
} from '@cloudflare/workers-types';
import { Hono } from 'hono';
import { getPlatformProxy } from 'wrangler';
import { USER_SESSION_COOKIE } from '../src/lib/cookies';
import { sha256Hex } from '../src/lib/crypto';
import type {
  RealtimeServerEvent,
  SharedPostSummary,
} from '../src/lib/realtime';
import { messageRoutes } from '../src/routes/messages';
import { postRoutes } from '../src/routes/posts';
import type { AppEnv, Bindings } from '../src/types';

const app = new Hono<AppEnv>();
app.route('/api/messages', messageRoutes);
app.route('/api/posts', postRoutes);

function createMockRealtimeNamespace() {
  const pushes: Array<{ userId: string; event: RealtimeServerEvent }> = [];
  const ns = {
    idFromName(name: string): DurableObjectId {
      return name as unknown as DurableObjectId;
    },
    get(id: DurableObjectId): DurableObjectStub {
      const userId = String(id);
      return {
        fetch: async (_input: RequestInfo | URL, init?: RequestInit) => {
          if (typeof init?.body === 'string') {
            pushes.push({
              userId,
              event: JSON.parse(init.body) as RealtimeServerEvent,
            });
          }
          return new Response('ok', { status: 200 });
        },
      } as unknown as DurableObjectStub;
    },
  } as unknown as DurableObjectNamespace;
  return { ns, pushes };
}

function createMockExecutionCtx() {
  const pending: Promise<unknown>[] = [];
  const ctx = {
    waitUntil(p: Promise<unknown>) {
      pending.push(p);
    },
    passThroughOnException() {},
  } as unknown as ExecutionContext;
  return {
    ctx,
    async flush() {
      while (pending.length > 0) {
        const batch = pending.splice(0, pending.length);
        await Promise.all(batch);
      }
    },
  };
}

describe('DM post share visibility, bidirectional block, and content protection', () => {
  let disposeProxy: () => Promise<void>;
  let db: D1Database;

  const prefix = `dmshare_${Date.now()}`;
  const authorId = `${prefix}_author`;
  const senderId = `${prefix}_sender`; // follows author
  const followerRecipId = `${prefix}_follower`; // follows author
  const nonFollowerRecipId = `${prefix}_nonfollower`; // does not follow author
  const mentionedRecipId = `${prefix}_mentioned`; // does not follow author, but mentioned
  const blockedByAuthorId = `${prefix}_blocked_by_author`; // author blocks this user
  const blocksAuthorId = `${prefix}_blocks_author`; // this user blocks author

  const tokens = {
    author: `${prefix}_tok_author`,
    sender: `${prefix}_tok_sender`,
    follower: `${prefix}_tok_follower`,
    nonFollower: `${prefix}_tok_nonfollower`,
    mentioned: `${prefix}_tok_mentioned`,
    blockedByAuthor: `${prefix}_tok_blocked_by_author`,
    blocksAuthor: `${prefix}_tok_blocks_author`,
  };

  const now = '2026-06-15T00:00:00.000Z';
  const futureExp = '2099-01-01T00:00:00.000Z';

  const publicPostId = `${prefix}_post_public`;
  const followersPostId = `${prefix}_post_followers`;
  const cwPostId = `${prefix}_post_cw`;
  const sensitivePostId = `${prefix}_post_sensitive`;
  const dynamicRevokePostId = `${prefix}_post_dynamic_revoke`;

  async function req(
    pathname: string,
    options: {
      method?: string;
      token?: string;
      body?: unknown;
      realtime?: DurableObjectNamespace;
      execCtx?: ExecutionContext;
    } = {},
  ): Promise<Response> {
    const headers: Record<string, string> = {};
    if (options.token) {
      headers.Cookie = `${USER_SESSION_COOKIE}=${options.token}`;
    }
    if (options.body !== undefined) {
      headers['Content-Type'] = 'application/json';
    }
    const env: Bindings = {
      DB: db,
      ...(options.realtime ? { USER_REALTIME: options.realtime } : {}),
    };
    return app.fetch(
      new Request(`http://localhost${pathname}`, {
        method: options.method ?? 'GET',
        headers,
        body:
          options.body !== undefined ? JSON.stringify(options.body) : undefined,
      }),
      env,
      options.execCtx,
    );
  }

  before(async () => {
    const proxy = await getPlatformProxy<{ DB: D1Database }>({
      configPath: path.resolve(process.cwd(), 'wrangler.toml'),
    });
    db = proxy.env.DB;
    disposeProxy = proxy.dispose;

    const users = [
      {
        id: authorId,
        nick: `Author_${prefix.slice(-4)}`,
        token: tokens.author,
      },
      {
        id: senderId,
        nick: `Sender_${prefix.slice(-4)}`,
        token: tokens.sender,
      },
      {
        id: followerRecipId,
        nick: `Follower_${prefix.slice(-4)}`,
        token: tokens.follower,
      },
      {
        id: nonFollowerRecipId,
        nick: `NonFollower_${prefix.slice(-4)}`,
        token: tokens.nonFollower,
      },
      {
        id: mentionedRecipId,
        nick: `Mentioned_${prefix.slice(-4)}`,
        token: tokens.mentioned,
      },
      {
        id: blockedByAuthorId,
        nick: `BlockedByAuthor_${prefix.slice(-4)}`,
        token: tokens.blockedByAuthor,
      },
      {
        id: blocksAuthorId,
        nick: `BlocksAuthor_${prefix.slice(-4)}`,
        token: tokens.blocksAuthor,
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

    // Follows: sender and followerRecip follow author
    await db.batch([
      db
        .prepare(
          'INSERT INTO user_follows (follower_id, following_id, created_at) VALUES (?, ?, ?)',
        )
        .bind(senderId, authorId, now),
      db
        .prepare(
          'INSERT INTO user_follows (follower_id, following_id, created_at) VALUES (?, ?, ?)',
        )
        .bind(followerRecipId, authorId, now),
      // Blocks: author blocks blockedByAuthorId; blocksAuthorId blocks author
      db
        .prepare(
          'INSERT INTO user_blocks (blocker_id, blocked_id, created_at) VALUES (?, ?, ?)',
        )
        .bind(authorId, blockedByAuthorId, now),
      db
        .prepare(
          'INSERT INTO user_blocks (blocker_id, blocked_id, created_at) VALUES (?, ?, ?)',
        )
        .bind(blocksAuthorId, authorId, now),
      // Seed posts
      db
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, visibility, content_warning, is_sensitive, created_at, updated_at)
           VALUES (?, ?, ?, ?, 'public', '', 0, ?, ?)`,
        )
        .bind(
          publicPostId,
          authorId,
          'Public post content for DM share',
          '/uploads/public-pic.png',
          now,
          now,
        ),
      db
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, visibility, content_warning, is_sensitive, created_at, updated_at)
           VALUES (?, ?, ?, ?, 'followers', '', 0, ?, ?)`,
        )
        .bind(
          followersPostId,
          authorId,
          'Secret followers-only text that must not leak',
          '/uploads/followers-only.png',
          now,
          now,
        ),
      db
        .prepare(
          `INSERT INTO post_mentions (post_id, mentioned_user_id, created_at)
           VALUES (?, ?, ?)`,
        )
        .bind(followersPostId, mentionedRecipId, now),
      db
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, visibility, content_warning, is_sensitive, created_at, updated_at)
           VALUES (?, ?, ?, ?, 'public', ?, 0, ?, ?)`,
        )
        .bind(
          cwPostId,
          authorId,
          'Spoiler secret ending details that must be hidden behind CW',
          '/uploads/cw-pic.png',
          '剧透警告',
          now,
          now,
        ),
      db
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, visibility, content_warning, is_sensitive, created_at, updated_at)
           VALUES (?, ?, ?, ?, 'public', '', 1, ?, ?)`,
        )
        .bind(
          sensitivePostId,
          authorId,
          'Sensitive image post caption',
          '/uploads/sensitive-pic.png',
          now,
          now,
        ),
      db
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, visibility, content_warning, is_sensitive, created_at, updated_at)
           VALUES (?, ?, ?, ?, 'public', '', 0, ?, ?)`,
        )
        .bind(
          dynamicRevokePostId,
          authorId,
          'Initially public post that will later be restricted',
          '/uploads/dynamic-revoke.png',
          now,
          now,
        ),
    ]);
  });

  after(async () => {
    const userIds = [
      authorId,
      senderId,
      followerRecipId,
      nonFollowerRecipId,
      mentionedRecipId,
      blockedByAuthorId,
      blocksAuthorId,
    ];
    const postIds = [
      publicPostId,
      followersPostId,
      cwPostId,
      sensitivePostId,
      dynamicRevokePostId,
    ];
    const uPh = userIds.map(() => '?').join(', ');
    const pPh = postIds.map(() => '?').join(', ');

    await db.batch([
      db
        .prepare(
          `DELETE FROM direct_message_post_shares WHERE post_id IN (${pPh})`,
        )
        .bind(...postIds),
      db
        .prepare(
          `DELETE FROM direct_messages WHERE sender_id IN (${uPh}) OR receiver_id IN (${uPh})`,
        )
        .bind(...userIds, ...userIds),
      db
        .prepare(`DELETE FROM post_mentions WHERE post_id IN (${pPh})`)
        .bind(...postIds),
      db
        .prepare(`DELETE FROM post_metrics WHERE post_id IN (${pPh})`)
        .bind(...postIds),
      db.prepare(`DELETE FROM posts WHERE id IN (${pPh})`).bind(...postIds),
      db
        .prepare(
          `DELETE FROM user_follows WHERE follower_id IN (${uPh}) OR following_id IN (${uPh})`,
        )
        .bind(...userIds, ...userIds),
      db
        .prepare(
          `DELETE FROM user_blocks WHERE blocker_id IN (${uPh}) OR blocked_id IN (${uPh})`,
        )
        .bind(...userIds, ...userIds),
      db
        .prepare(`DELETE FROM sessions WHERE user_id IN (${uPh})`)
        .bind(...userIds),
      db.prepare(`DELETE FROM users WHERE id IN (${uPh})`).bind(...userIds),
    ]);
    await disposeProxy();
  });

  it('rejects sender who lacks visibility or has bidirectional block with post author', async () => {
    // Non-follower sender cannot share followers-only post
    const nonFollowerRes = await req(`/api/posts/${followersPostId}/share-dm`, {
      method: 'POST',
      token: tokens.nonFollower,
      body: { recipientIds: [followerRecipId] },
    });
    assert.equal(nonFollowerRes.status, 403);
    const nonFollowerErr = (await nonFollowerRes.json()) as { error: string };
    assert.match(nonFollowerErr.error, /隐私或权限限制/);

    // Sender blocked by author cannot share even public post
    const blockedByAuthorRes = await req(
      `/api/posts/${publicPostId}/share-dm`,
      {
        method: 'POST',
        token: tokens.blockedByAuthor,
        body: { recipientIds: [followerRecipId] },
      },
    );
    assert.equal(blockedByAuthorRes.status, 403);

    // Sender who blocked author cannot share even public post
    const blocksAuthorRes = await req(`/api/posts/${publicPostId}/share-dm`, {
      method: 'POST',
      token: tokens.blocksAuthor,
      body: { recipientIds: [followerRecipId] },
    });
    assert.equal(blocksAuthorRes.status, 403);
  });

  it('atomically rejects unauthorized recipients without leaking third-party relationship details', async () => {
    // Batch share followers-only post to [followerRecipId (ok), nonFollowerRecipId (restricted)]
    const followersBatchRes = await req(
      `/api/posts/${followersPostId}/share-dm`,
      {
        method: 'POST',
        token: tokens.sender,
        body: { recipientIds: [followerRecipId, nonFollowerRecipId] },
      },
    );
    assert.equal(followersBatchRes.status, 403);
    const followersErr = (await followersBatchRes.json()) as {
      error: string;
      blockedRecipientIds: string[];
    };
    assert.deepEqual(followersErr.blockedRecipientIds, [nonFollowerRecipId]);
    assert.match(followersErr.error, /隐私或权限限制/);
    assert.doesNotMatch(followersErr.error, /拉黑|未关注/);

    // Share public post to recipient blocked by author -> 403 with unified message
    const blockedByAuthorRes = await req(
      `/api/posts/${publicPostId}/share-dm`,
      {
        method: 'POST',
        token: tokens.sender,
        body: { recipientIds: [blockedByAuthorId] },
      },
    );
    assert.equal(blockedByAuthorRes.status, 403);
    const blockedByAuthorErr = (await blockedByAuthorRes.json()) as {
      error: string;
      blockedRecipientIds: string[];
    };
    assert.deepEqual(blockedByAuthorErr.blockedRecipientIds, [
      blockedByAuthorId,
    ]);
    assert.equal(
      blockedByAuthorErr.error,
      '由于隐私或权限限制，暂时无法将该动态分享给该好友',
    );

    // Share public post to recipient who blocks author -> identical unified message
    const blocksAuthorRes = await req(`/api/posts/${publicPostId}/share-dm`, {
      method: 'POST',
      token: tokens.sender,
      body: { recipientIds: [blocksAuthorId] },
    });
    assert.equal(blocksAuthorRes.status, 403);
    const blocksAuthorErr = (await blocksAuthorRes.json()) as {
      error: string;
      blockedRecipientIds: string[];
    };
    assert.deepEqual(blocksAuthorErr.blockedRecipientIds, [blocksAuthorId]);
    assert.equal(blocksAuthorErr.error, blockedByAuthorErr.error);

    // Verify 0 messages were written for followerRecipId during rejected batch
    const countRow = await db
      .prepare(
        'SELECT COUNT(*) AS cnt FROM direct_messages WHERE sender_id = ? AND receiver_id = ?',
      )
      .bind(senderId, followerRecipId)
      .first<{ cnt: number }>();
    assert.equal(Number(countRow?.cnt ?? 0), 0);
  });

  it('allows sharing followers-only post to follower, mentioned user, and post author', async () => {
    const res = await req(`/api/posts/${followersPostId}/share-dm`, {
      method: 'POST',
      token: tokens.sender,
      body: {
        recipientIds: [followerRecipId, mentionedRecipId, authorId],
        note: 'Allowed recipients',
      },
    });
    assert.equal(res.status, 201);
    const json = (await res.json()) as {
      ok: boolean;
      sentCount: number;
      messages: Array<{ sharedPost: SharedPostSummary }>;
    };
    assert.equal(json.ok, true);
    assert.equal(json.sentCount, 3);
    assert.equal(json.messages[0].sharedPost.unavailable, false);
  });

  it('projects content_warning and is_sensitive across HTTP 201, realtime dm:new, and GET /api/messages/with/:peerId', async () => {
    const realtime = createMockRealtimeNamespace();
    const exec = createMockExecutionCtx();

    // 1. Content-warning post
    const cwRes = await req(`/api/posts/${cwPostId}/share-dm`, {
      method: 'POST',
      token: tokens.sender,
      body: { recipientIds: [followerRecipId] },
      realtime: realtime.ns,
      execCtx: exec.ctx,
    });
    assert.equal(cwRes.status, 201);
    const cwJson = (await cwRes.json()) as {
      messages: Array<{ id: string; sharedPost: SharedPostSummary }>;
    };
    const cwShared = cwJson.messages[0].sharedPost;
    assert.equal(cwShared.unavailable, false);
    assert.equal(cwShared.contentPreview, '内容警告：剧透警告');
    assert.equal(cwShared.contentWarning, '剧透警告');
    assert.equal(cwShared.imageUrl, '/uploads/cw-pic.png');
    assert.doesNotMatch(cwShared.contentPreview, /Spoiler secret ending/);

    await exec.flush();
    const cwPush = realtime.pushes.find(
      (p) =>
        p.userId === followerRecipId &&
        p.event.type === 'dm:new' &&
        p.event.message.id === cwJson.messages[0].id,
    );
    assert.ok(cwPush && cwPush.event.type === 'dm:new');
    assert.equal(
      cwPush.event.message.sharedPost?.contentPreview,
      '内容警告：剧透警告',
    );
    assert.equal(cwPush.event.message.sharedPost?.contentWarning, '剧透警告');

    // 2. Sensitive post (no CW)
    const sensRes = await req(`/api/posts/${sensitivePostId}/share-dm`, {
      method: 'POST',
      token: tokens.sender,
      body: { recipientIds: [followerRecipId] },
      realtime: realtime.ns,
      execCtx: exec.ctx,
    });
    assert.equal(sensRes.status, 201);
    const sensJson = (await sensRes.json()) as {
      messages: Array<{ id: string; sharedPost: SharedPostSummary }>;
    };
    const sensShared = sensJson.messages[0].sharedPost;
    assert.equal(sensShared.isSensitive, true);
    assert.equal(sensShared.imageUrl, '/uploads/sensitive-pic.png');

    await exec.flush();
    const sensPush = realtime.pushes.find(
      (p) =>
        p.userId === followerRecipId &&
        p.event.type === 'dm:new' &&
        p.event.message.id === sensJson.messages[0].id,
    );
    assert.ok(sensPush && sensPush.event.type === 'dm:new');
    assert.equal(sensPush.event.message.sharedPost?.isSensitive, true);

    // 3. Verify GET /api/messages/with/:peerId returns identical projections
    const threadRes = await req(`/api/messages/with/${senderId}`, {
      token: tokens.follower,
    });
    assert.equal(threadRes.status, 200);
    const threadJson = (await threadRes.json()) as {
      messages: Array<{ id: string; sharedPost: SharedPostSummary | null }>;
    };
    const cwMsg = threadJson.messages.find(
      (m) => m.id === cwJson.messages[0].id,
    );
    assert.ok(cwMsg?.sharedPost);
    assert.equal(cwMsg.sharedPost.contentPreview, '内容警告：剧透警告');
    assert.equal(cwMsg.sharedPost.contentWarning, '剧透警告');
    assert.equal(cwMsg.sharedPost.imageUrl, '/uploads/cw-pic.png');

    const sensMsg = threadJson.messages.find(
      (m) => m.id === sensJson.messages[0].id,
    );
    assert.ok(sensMsg?.sharedPost);
    assert.equal(sensMsg.sharedPost.isSensitive, true);
    assert.equal(sensMsg.sharedPost.imageUrl, '/uploads/sensitive-pic.png');
  });

  it('dynamically degrades historical shared posts to unavailable after unfollow, block, or visibility change', async () => {
    // Share initially public dynamicRevokePostId to nonFollowerRecipId
    const sharePublicRes = await req(
      `/api/posts/${dynamicRevokePostId}/share-dm`,
      {
        method: 'POST',
        token: tokens.sender,
        body: { recipientIds: [nonFollowerRecipId] },
      },
    );
    assert.equal(sharePublicRes.status, 201);
    const sharePublicJson = (await sharePublicRes.json()) as {
      messages: Array<{ id: string }>;
    };
    const dynamicMsgId = sharePublicJson.messages[0].id;

    // 1. Change dynamicRevokePostId visibility to 'followers' -> nonFollowerRecipId loses access
    await db
      .prepare("UPDATE posts SET visibility = 'followers' WHERE id = ?")
      .bind(dynamicRevokePostId)
      .run();

    const nonFollowerThreadRes = await req(`/api/messages/with/${senderId}`, {
      token: tokens.nonFollower,
    });
    assert.equal(nonFollowerThreadRes.status, 200);
    const nonFollowerThread = (await nonFollowerThreadRes.json()) as {
      messages: Array<{ id: string; sharedPost: SharedPostSummary | null }>;
    };
    const degradedByVis = nonFollowerThread.messages.find(
      (m) => m.id === dynamicMsgId,
    );
    assert.deepEqual(degradedByVis?.sharedPost, {
      id: dynamicRevokePostId,
      unavailable: true,
      contentPreview: '',
      imageUrl: '',
      author: null,
      createdAt: null,
    });

    // Sender (who follows author) still sees it
    const senderThreadRes = await req(
      `/api/messages/with/${nonFollowerRecipId}`,
      { token: tokens.sender },
    );
    const senderThread = (await senderThreadRes.json()) as {
      messages: Array<{ id: string; sharedPost: SharedPostSummary | null }>;
    };
    const senderView = senderThread.messages.find((m) => m.id === dynamicMsgId);
    assert.equal(senderView?.sharedPost?.unavailable, false);

    // 2. Unfollow: followerRecipId unfollows author -> historical followersPostId degrades to unavailable
    await db
      .prepare(
        'DELETE FROM user_follows WHERE follower_id = ? AND following_id = ?',
      )
      .bind(followerRecipId, authorId)
      .run();

    const afterUnfollowRes = await req(`/api/messages/with/${senderId}`, {
      token: tokens.follower,
    });
    const afterUnfollow = (await afterUnfollowRes.json()) as {
      messages: Array<{ id: string; sharedPost: SharedPostSummary | null }>;
    };
    const unfollowedCard = afterUnfollow.messages.find(
      (m) => m.sharedPost?.id === followersPostId,
    );
    assert.deepEqual(unfollowedCard?.sharedPost, {
      id: followersPostId,
      unavailable: true,
      contentPreview: '',
      imageUrl: '',
      author: null,
      createdAt: null,
    });

    // 3. Block: author blocks followerRecipId -> even previously shared public cwPostId degrades to unavailable
    await db
      .prepare(
        'INSERT INTO user_blocks (blocker_id, blocked_id, created_at) VALUES (?, ?, ?)',
      )
      .bind(authorId, followerRecipId, now)
      .run();

    const afterBlockRes = await req(`/api/messages/with/${senderId}`, {
      token: tokens.follower,
    });
    const afterBlock = (await afterBlockRes.json()) as {
      messages: Array<{ id: string; sharedPost: SharedPostSummary | null }>;
    };
    const blockedCwCard = afterBlock.messages.find(
      (m) => m.sharedPost?.id === cwPostId,
    );
    assert.deepEqual(blockedCwCard?.sharedPost, {
      id: cwPostId,
      unavailable: true,
      contentPreview: '',
      imageUrl: '',
      author: null,
      createdAt: null,
    });
  });
});
