import assert from 'node:assert/strict';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import type { D1Database } from '@cloudflare/workers-types';
import { Hono } from 'hono';
import { getPlatformProxy } from 'wrangler';
import { USER_SESSION_COOKIE } from '../src/lib/cookies';
import { sha256Hex } from '../src/lib/crypto';
import { buildConversationKey, messageRoutes } from '../src/routes/messages';
import { notificationRoutes } from '../src/routes/notifications';
import { postRoutes } from '../src/routes/posts';
import type { AppEnv } from '../src/types';

const app = new Hono<AppEnv>();
app.route('/api/notifications', notificationRoutes);
app.route('/api/messages', messageRoutes);
app.route('/api/posts', postRoutes);

describe('Bot badge isBot propagation in notifications and direct messages', () => {
  let disposeProxy: () => Promise<void>;
  let db: D1Database;

  const prefix = `botprop_${Date.now()}`;
  const viewerId = `${prefix}_viewer`;
  const botId = `${prefix}_bot`;
  const humanId = `${prefix}_human`;
  const viewerToken = `${prefix}_viewer_tok`;
  const botToken = `${prefix}_bot_tok`;
  const botNickname = `AutoBot_${prefix.slice(-5)}`;
  const humanNickname = `HumanUser_${prefix.slice(-5)}`;
  const viewerNickname = `Viewer_${prefix.slice(-5)}`;
  const viewerPostId = `${prefix}_viewer_post`;
  const botPostId = `${prefix}_bot_post`;
  const nowIso = '2026-07-01T10:00:00.000Z';
  const laterIso = '2026-07-01T10:05:00.000Z';
  const futureExp = '2099-01-01T00:00:00.000Z';

  async function req(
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
      { id: viewerId, nick: viewerNickname, token: viewerToken, isBot: 0 },
      { id: botId, nick: botNickname, token: botToken, isBot: 1 },
      { id: humanId, nick: humanNickname, token: null, isBot: 0 },
    ];

    for (const u of users) {
      await db
        .prepare(
          `INSERT INTO users (id, email, nickname, nickname_lower, avatar_seed, is_bot, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          u.id,
          `${u.id}@example.com`,
          u.nick,
          u.nick.toLowerCase(),
          `seed_${u.id}`,
          u.isBot,
          nowIso,
          nowIso,
        )
        .run();

      if (u.token) {
        const tokenHash = await sha256Hex(u.token);
        await db
          .prepare(
            `INSERT INTO sessions (id, user_id, token_hash, expires_at, created_at)
             VALUES (?, ?, ?, ?, ?)`,
          )
          .bind(crypto.randomUUID(), u.id, tokenHash, futureExp, nowIso)
          .run();
      }
    }

    await db
      .prepare(
        `INSERT INTO posts (id, author_id, content, image_url, tags_json, visibility, created_at, updated_at)
         VALUES (?, ?, ?, '', '[]', 'public', ?, ?)`,
      )
      .bind(
        viewerPostId,
        viewerId,
        'Viewer post for bot notifications',
        nowIso,
        nowIso,
      )
      .run();

    await db
      .prepare(
        `INSERT INTO posts (id, author_id, content, image_url, tags_json, visibility, created_at, updated_at)
         VALUES (?, ?, ?, '', '[]', 'public', ?, ?)`,
      )
      .bind(botPostId, botId, 'Automated bot broadcast post', nowIso, nowIso)
      .run();

    // Seed notifications: both bot and human like viewerPostId (for grouping + group-actors),
    // and bot comments on viewerPostId (single notification).
    await db
      .prepare(
        `INSERT INTO notifications (id, recipient_id, actor_id, type, post_id, comment_id, content_preview, is_read, created_at)
         VALUES (?, ?, ?, 'like', ?, NULL, '点赞了你的动态', 0, ?)`,
      )
      .bind(
        `${prefix}_notif_like_human`,
        viewerId,
        humanId,
        viewerPostId,
        nowIso,
      )
      .run();

    await db
      .prepare(
        `INSERT INTO notifications (id, recipient_id, actor_id, type, post_id, comment_id, content_preview, is_read, created_at)
         VALUES (?, ?, ?, 'like', ?, NULL, '点赞了你的动态', 0, ?)`,
      )
      .bind(`${prefix}_notif_like_bot`, viewerId, botId, viewerPostId, laterIso)
      .run();

    await db
      .prepare(
        `INSERT INTO notifications (id, recipient_id, actor_id, type, post_id, comment_id, content_preview, is_read, created_at)
         VALUES (?, ?, ?, 'comment', ?, ?, '机器人自动回复', 0, ?)`,
      )
      .bind(
        `${prefix}_notif_comment_bot`,
        viewerId,
        botId,
        viewerPostId,
        `${prefix}_c1`,
        laterIso,
      )
      .run();

    // Seed DM conversations: viewer <-> bot and viewer <-> human
    const botConvKey = buildConversationKey(viewerId, botId);
    const humanConvKey = buildConversationKey(viewerId, humanId);
    await db
      .prepare(
        `INSERT INTO direct_messages (id, conversation_key, sender_id, receiver_id, content, images_json, is_read, created_at)
         VALUES (?, ?, ?, ?, ?, '[]', 0, ?)`,
      )
      .bind(
        `${prefix}_dm_bot_1`,
        botConvKey,
        botId,
        viewerId,
        `BotDigest_${prefix.slice(-5)} 你好`,
        laterIso,
      )
      .run();

    await db
      .prepare(
        `INSERT INTO direct_messages (id, conversation_key, sender_id, receiver_id, content, images_json, is_read, created_at)
         VALUES (?, ?, ?, ?, ?, '[]', 0, ?)`,
      )
      .bind(
        `${prefix}_dm_human_1`,
        humanConvKey,
        humanId,
        viewerId,
        `HumanMsg_${prefix.slice(-5)} 你好`,
        nowIso,
      )
      .run();

    // Share bot-authored post into viewer <-> human DM thread
    await db
      .prepare(
        `INSERT INTO direct_message_post_shares (message_id, post_id, created_at)
         VALUES (?, ?, ?)`,
      )
      .bind(`${prefix}_dm_human_1`, botPostId, nowIso)
      .run();
  });

  after(async () => {
    try {
      await db
        .prepare(
          'DELETE FROM direct_message_post_shares WHERE message_id LIKE ?',
        )
        .bind(`${prefix}%`)
        .run();
      await db
        .prepare('DELETE FROM direct_messages WHERE id LIKE ?')
        .bind(`${prefix}%`)
        .run();
      await db
        .prepare(
          'DELETE FROM dm_conversation_states WHERE user_id LIKE ? OR peer_id LIKE ?',
        )
        .bind(`${prefix}%`, `${prefix}%`)
        .run();
      await db
        .prepare(
          'DELETE FROM notifications WHERE id LIKE ? OR recipient_id LIKE ?',
        )
        .bind(`${prefix}%`, `${prefix}%`)
        .run();
      await db
        .prepare('DELETE FROM posts WHERE id LIKE ?')
        .bind(`${prefix}%`)
        .run();
      await db
        .prepare('DELETE FROM sessions WHERE user_id LIKE ?')
        .bind(`${prefix}%`)
        .run();
      await db
        .prepare('DELETE FROM users WHERE id LIKE ?')
        .bind(`${prefix}%`)
        .run();
    } finally {
      if (disposeProxy) await disposeProxy();
    }
  });

  it('returns actor.isBot in ungrouped, grouped, and group-actors notification endpoints without false positives', async () => {
    // 1. Ungrouped notifications
    const ungroupedRes = await req(
      '/api/notifications?grouped=false&limit=20',
      {
        token: viewerToken,
      },
    );
    assert.equal(ungroupedRes.status, 200);
    const ungroupedData = (await ungroupedRes.json()) as {
      notifications: Array<{
        id: string;
        actor: { id: string; isBot?: boolean };
      }>;
    };
    const botNotif = ungroupedData.notifications.find(
      (n) => n.id === `${prefix}_notif_comment_bot`,
    );
    const humanNotif = ungroupedData.notifications.find(
      (n) => n.id === `${prefix}_notif_like_human`,
    );
    assert.ok(botNotif, 'Expected bot comment notification');
    assert.equal(botNotif.actor.isBot, true);
    assert.ok(humanNotif, 'Expected human like notification');
    assert.equal(Boolean(humanNotif.actor.isBot), false);

    // 2. Grouped notifications
    const groupedRes = await req('/api/notifications?grouped=true&limit=20', {
      token: viewerToken,
    });
    assert.equal(groupedRes.status, 200);
    const groupedData = (await groupedRes.json()) as {
      notifications: Array<{
        type: string;
        groupKey?: string;
        actor: { id: string; isBot?: boolean };
        actors?: Array<{ id: string; isBot?: boolean }>;
      }>;
    };
    const likeGroup = groupedData.notifications.find((n) => n.type === 'like');
    assert.ok(likeGroup, 'Expected grouped like notification');
    assert.equal(likeGroup.actor.id, botId);
    assert.equal(likeGroup.actor.isBot, true);
    const inlineBot = likeGroup.actors?.find((a) => a.id === botId);
    const inlineHuman = likeGroup.actors?.find((a) => a.id === humanId);
    assert.equal(inlineBot?.isBot, true);
    assert.equal(Boolean(inlineHuman?.isBot), false);

    // 3. Group actors endpoint
    assert.ok(
      likeGroup.groupKey,
      'Expected groupKey on grouped like notification',
    );
    const actorsRes = await req(
      `/api/notifications/groups/${encodeURIComponent(likeGroup.groupKey)}/actors`,
      { token: viewerToken },
    );
    assert.equal(actorsRes.status, 200);
    const actorsData = (await actorsRes.json()) as {
      actors: Array<{ id: string; isBot?: boolean }>;
    };
    const fetchedBot = actorsData.actors.find((a) => a.id === botId);
    const fetchedHuman = actorsData.actors.find((a) => a.id === humanId);
    assert.equal(fetchedBot?.isBot, true);
    assert.equal(Boolean(fetchedHuman?.isBot), false);
  });

  it('returns isBot across DM conversations, peer thread, shared post author, share recipients, and DM search', async () => {
    // 1. Conversations list
    const convsRes = await req('/api/messages/conversations?limit=20', {
      token: viewerToken,
    });
    assert.equal(convsRes.status, 200);
    const convsData = (await convsRes.json()) as {
      conversations: Array<{ peer: { id: string; isBot?: boolean } }>;
    };
    const botConv = convsData.conversations.find((c) => c.peer.id === botId);
    const humanConv = convsData.conversations.find(
      (c) => c.peer.id === humanId,
    );
    assert.ok(botConv, 'Expected bot conversation');
    assert.equal(botConv.peer.isBot, true);
    assert.ok(humanConv, 'Expected human conversation');
    assert.equal(Boolean(humanConv.peer.isBot), false);

    // 2. GET /api/messages/with/:peerId (bot peer)
    const botThreadRes = await req(
      `/api/messages/with/${encodeURIComponent(botId)}`,
      {
        token: viewerToken,
      },
    );
    assert.equal(botThreadRes.status, 200);
    const botThreadData = (await botThreadRes.json()) as {
      peer: { id: string; isBot?: boolean };
    };
    assert.equal(botThreadData.peer.isBot, true);

    // 3. GET /api/messages/with/:peerId (human peer with bot-authored shared post)
    const humanThreadRes = await req(
      `/api/messages/with/${encodeURIComponent(humanId)}`,
      { token: viewerToken },
    );
    assert.equal(humanThreadRes.status, 200);
    const humanThreadData = (await humanThreadRes.json()) as {
      peer: { id: string; isBot?: boolean };
      messages: Array<{
        id: string;
        sharedPost?: { author?: { id: string; isBot?: boolean } | null } | null;
      }>;
    };
    assert.equal(Boolean(humanThreadData.peer.isBot), false);
    const sharedMsg = humanThreadData.messages.find(
      (m) => m.id === `${prefix}_dm_human_1`,
    );
    assert.equal(sharedMsg?.sharedPost?.author?.id, botId);
    assert.equal(sharedMsg?.sharedPost?.author?.isBot, true);

    // 4. Share recipients
    const recipientsRes = await req(
      `/api/messages/share-recipients?q=${encodeURIComponent(botNickname)}&limit=10`,
      { token: viewerToken },
    );
    assert.equal(recipientsRes.status, 200);
    const recipientsData = (await recipientsRes.json()) as {
      recipients: Array<{ id: string; isBot?: boolean }>;
    };
    const botRecipient = recipientsData.recipients.find((r) => r.id === botId);
    assert.ok(botRecipient, 'Expected bot in share recipients');
    assert.equal(botRecipient.isBot, true);

    const humanRecipientsRes = await req(
      `/api/messages/share-recipients?q=${encodeURIComponent(humanNickname)}&limit=10`,
      { token: viewerToken },
    );
    assert.equal(humanRecipientsRes.status, 200);
    const humanRecipientsData = (await humanRecipientsRes.json()) as {
      recipients: Array<{ id: string; isBot?: boolean }>;
    };
    const humanRecipient = humanRecipientsData.recipients.find(
      (r) => r.id === humanId,
    );
    assert.ok(humanRecipient, 'Expected human in share recipients');
    assert.equal(Boolean(humanRecipient.isBot), false);

    // 5. DM search (conversation + message hit)
    const searchRes = await req(
      `/api/messages/search?q=${encodeURIComponent(`BotDigest_${prefix.slice(-5)}`)}`,
      { token: viewerToken },
    );
    assert.equal(searchRes.status, 200);
    const searchData = (await searchRes.json()) as {
      messages: Array<{ id: string; peer: { id: string; isBot?: boolean } }>;
    };
    const hit = searchData.messages.find((m) => m.id === `${prefix}_dm_bot_1`);
    assert.ok(hit, 'Expected bot DM message hit in search');
    assert.equal(hit.peer.isBot, true);
  });
});
