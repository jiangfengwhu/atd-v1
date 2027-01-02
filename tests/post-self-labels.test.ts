import assert from 'node:assert/strict';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import type { D1Database } from '@cloudflare/workers-types';
import { Hono } from 'hono';
import { getPlatformProxy } from 'wrangler';
import type { PostSelfLabel } from '../shared/display-preferences';
import {
  formatSelfLabelsNotice,
  projectProtectedContent,
} from '../src/lib/content-protection';
import { USER_SESSION_COOKIE } from '../src/lib/cookies';
import { sha256Hex } from '../src/lib/crypto';
import { serializeNotification } from '../src/lib/notifications';
import { buildNotificationWebPushPayload } from '../src/lib/web-push';
import { messageRoutes } from '../src/routes/messages';
import { notificationRoutes } from '../src/routes/notifications';
import {
  embedRoutes,
  oembedRoutes,
  resolveEmbedPostTitle,
} from '../src/routes/oembed';
import { postRoutes } from '../src/routes/posts';
import { safetyRoutes } from '../src/routes/safety';
import { scheduledPostRoutes } from '../src/routes/scheduled-posts';
import { userRoutes } from '../src/routes/users';
import type { AppEnv } from '../src/types';

const app = new Hono<AppEnv>();
app.route('/api/posts', postRoutes);
app.route('/api/scheduled-posts', scheduledPostRoutes);
app.route('/api/notifications', notificationRoutes);
app.route('/api/messages', messageRoutes);
app.route('/api/users', userRoutes);
app.route('/api/safety', safetyRoutes);
app.route('/api/oembed', oembedRoutes);
app.route('/embed', embedRoutes);

describe('Post self-labels API (posts, threads, quotes, edits, scheduled posts)', () => {
  let proxy: Awaited<ReturnType<typeof getPlatformProxy<{ DB: D1Database }>>>;
  let db: D1Database;
  const runId = `selflbl_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

  const userId = `${runId}_user`;
  const token = `${runId}_token`;
  const cookie = `${USER_SESSION_COOKIE}=${token}`;
  const createdPostIds: string[] = [];
  const createdScheduledIds: string[] = [];

  before(async () => {
    proxy = await getPlatformProxy<{ DB: D1Database }>({
      configPath: path.resolve(process.cwd(), 'wrangler.toml'),
      persist: {
        path: path.resolve(process.cwd(), '.wrangler/state/v3'),
      },
    });
    db = proxy.env.DB;

    const now = new Date().toISOString();
    const expiresAt = new Date(Date.now() + 86400_000).toISOString();
    const hash = await sha256Hex(token);

    await db.batch([
      db
        .prepare(
          `INSERT INTO users (id, email, nickname, nickname_lower, avatar_seed, status, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, 'active', ?, ?)`,
        )
        .bind(
          userId,
          `${userId}@example.com`,
          'SelfLabelUser',
          'selflabeluser',
          'seed_sl',
          now,
          now,
        ),
      db
        .prepare(
          `INSERT INTO sessions (id, user_id, token_hash, device_label, client_type, last_active_at, expires_at, created_at)
           VALUES (?, ?, ?, 'Test Device', 'desktop', ?, ?, ?)`,
        )
        .bind(`${runId}_sess`, userId, hash, now, expiresAt, now),
    ]);
  });

  after(async () => {
    try {
      for (const id of createdScheduledIds) {
        await db
          .prepare('DELETE FROM scheduled_posts WHERE id = ?')
          .bind(id)
          .run();
      }
      for (const id of createdPostIds) {
        await db.prepare('DELETE FROM posts WHERE id = ?').bind(id).run();
      }
      await db.batch([
        db.prepare('DELETE FROM sessions WHERE user_id = ?').bind(userId),
        db.prepare('DELETE FROM users WHERE id = ?').bind(userId),
      ]);
    } finally {
      await proxy.dispose();
    }
  });

  it('rejects invalid selfLabels payloads on POST /api/posts with 400', async () => {
    const invalidPayloads: unknown[] = [
      { content: 'bad type', selfLabels: 'spoiler' },
      { content: 'unknown key', selfLabels: ['unknown_category'] },
      { content: 'non-string item', selfLabels: [123] },
      {
        content: 'too many labels',
        selfLabels: ['spoiler', 'nudity', 'sexual', 'graphic_media', 'spoiler'],
      },
    ];

    for (const payload of invalidPayloads) {
      const res = await app.request(
        'http://localhost/api/posts',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Cookie: cookie,
          },
          body: JSON.stringify(payload),
        },
        { DB: db },
      );
      assert.equal(
        res.status,
        400,
        `Expected 400 for ${JSON.stringify(payload)}`,
      );
    }
  });

  it('persists selfLabels, deduplicates in canonical order, auto-derives isSensitive for media-sensitive labels, and exposes on quotes & edits', async () => {
    // 1. Spoiler-only post: does NOT auto-derive isSensitive
    const resSpoiler = await app.request(
      'http://localhost/api/posts',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: cookie,
        },
        body: JSON.stringify({
          content: '电影结局剧透讨论',
          selfLabels: ['spoiler'],
        }),
      },
      { DB: db },
    );
    assert.equal(resSpoiler.status, 201);
    const spoilerData = (await resSpoiler.json()) as {
      post: { id: string; selfLabels: PostSelfLabel[]; isSensitive: boolean };
    };
    createdPostIds.push(spoilerData.post.id);
    assert.deepEqual(spoilerData.post.selfLabels, ['spoiler']);
    assert.equal(spoilerData.post.isSensitive, false);

    // 2. Media-sensitive labels with duplicates: deduplicates & auto-derives isSensitive = true
    const resMedia = await app.request(
      'http://localhost/api/posts',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: cookie,
        },
        body: JSON.stringify({
          content: '包含艺术裸露与剧透的图片动态',
          selfLabels: ['nudity', 'spoiler', 'nudity'],
          isSensitive: false,
        }),
      },
      { DB: db },
    );
    assert.equal(resMedia.status, 201);
    const mediaData = (await resMedia.json()) as {
      post: { id: string; selfLabels: PostSelfLabel[]; isSensitive: boolean };
    };
    createdPostIds.push(mediaData.post.id);
    assert.deepEqual(mediaData.post.selfLabels, ['nudity', 'spoiler']);
    assert.equal(mediaData.post.isSensitive, true);

    // 3. Quote the labeled post and verify quotedPost.selfLabels is serialized
    const resQuote = await app.request(
      'http://localhost/api/posts',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: cookie,
        },
        body: JSON.stringify({
          content: '引用一下这条带标签的动态',
          quotedPostId: mediaData.post.id,
        }),
      },
      { DB: db },
    );
    assert.equal(resQuote.status, 201);
    const quoteData = (await resQuote.json()) as {
      post: {
        id: string;
        quotedPost: { id: string; selfLabels?: PostSelfLabel[] } | null;
      };
    };
    createdPostIds.push(quoteData.post.id);
    assert.deepEqual(quoteData.post.quotedPost?.selfLabels, [
      'nudity',
      'spoiler',
    ]);

    // 4. PATCH /api/posts/:id updates selfLabels and auto-derives isSensitive
    const resPatch = await app.request(
      `http://localhost/api/posts/${spoilerData.post.id}`,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Cookie: cookie,
        },
        body: JSON.stringify({
          content: '电影结局剧透讨论（补充血腥画面）',
          selfLabels: ['spoiler', 'graphic_media'],
        }),
      },
      { DB: db },
    );
    assert.equal(resPatch.status, 200);
    const patchData = (await resPatch.json()) as {
      post: { selfLabels: PostSelfLabel[]; isSensitive: boolean };
    };
    assert.deepEqual(patchData.post.selfLabels, ['spoiler', 'graphic_media']);
    assert.equal(patchData.post.isSensitive, true);
  });

  it('persists selfLabels in thread creation and scheduled posts', async () => {
    // 1. Thread creation
    const resThread = await app.request(
      'http://localhost/api/posts/threads',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: cookie,
        },
        body: JSON.stringify({
          posts: [
            { content: '串联第一条（剧透）', selfLabels: ['spoiler'] },
            { content: '串联第二条（成人内容）', selfLabels: ['sexual'] },
          ],
        }),
      },
      { DB: db },
    );
    assert.equal(resThread.status, 201);
    const threadData = (await resThread.json()) as {
      posts: Array<{
        id: string;
        selfLabels: PostSelfLabel[];
        isSensitive: boolean;
      }>;
    };
    for (const p of threadData.posts) {
      createdPostIds.push(p.id);
    }
    assert.deepEqual(threadData.posts[0]?.selfLabels, ['spoiler']);
    assert.equal(threadData.posts[0]?.isSensitive, false);
    assert.deepEqual(threadData.posts[1]?.selfLabels, ['sexual']);
    assert.equal(threadData.posts[1]?.isSensitive, true);

    // 2. Scheduled post create & update
    const futureIso = new Date(Date.now() + 3600_000).toISOString();
    const resSched = await app.request(
      'http://localhost/api/scheduled-posts',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: cookie,
        },
        body: JSON.stringify({
          content: '定时发布的带标签动态',
          scheduledAt: futureIso,
          selfLabels: ['spoiler', 'nudity'],
        }),
      },
      { DB: db },
    );
    assert.equal(resSched.status, 201);
    const schedData = (await resSched.json()) as {
      scheduledPost: {
        id: string;
        selfLabels: PostSelfLabel[];
        isSensitive: boolean;
      };
    };
    createdScheduledIds.push(schedData.scheduledPost.id);
    assert.deepEqual(schedData.scheduledPost.selfLabels, ['spoiler', 'nudity']);
    assert.equal(schedData.scheduledPost.isSensitive, true);

    const resSchedPatch = await app.request(
      `http://localhost/api/scheduled-posts/${schedData.scheduledPost.id}`,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Cookie: cookie,
        },
        body: JSON.stringify({
          selfLabels: ['graphic_media'],
        }),
      },
      { DB: db },
    );
    assert.equal(resSchedPatch.status, 200);
    const schedPatchData = (await resSchedPatch.json()) as {
      scheduledPost: { selfLabels: PostSelfLabel[]; isSensitive: boolean };
    };
    assert.deepEqual(schedPatchData.scheduledPost.selfLabels, [
      'graphic_media',
    ]);
    assert.equal(schedPatchData.scheduledPost.isSensitive, true);
  });

  it('protects self-labeled posts in projectProtectedContent, Web Push, and oEmbed title resolution', () => {
    // 1. Spoiler-only post without free-text contentWarning
    const spoilerProj = projectProtectedContent({
      content: '秘密剧透正文：最终反派其实是主角的克隆体',
      imageUrl: '/api/uploads/spoiler-shot.png',
      contentWarning: '',
      selfLabels: ['spoiler'],
      isSensitive: false,
      maxLength: 80,
    });
    assert.equal(spoilerProj.hasContentWarning, false);
    assert.equal(spoilerProj.hasSelfLabels, true);
    assert.deepEqual(spoilerProj.selfLabels, ['spoiler']);
    assert.equal(spoilerProj.warningNotice, '内容提示：剧透内容');
    assert.equal(spoilerProj.summaryText, '内容提示：剧透内容');
    assert.equal(spoilerProj.summaryText.includes('最终反派'), false);
    assert.equal(spoilerProj.shouldBlurMedia, true);

    // 2. Both free-text contentWarning and selfLabels: preserves custom CW without duplicate concatenation
    const combinedProj = projectProtectedContent({
      content: '秘密剧透正文',
      imageUrl: '/api/uploads/combined.png',
      contentWarning: '第 10 集结局',
      selfLabels: ['spoiler', 'nudity'],
      isSensitive: true,
    });
    assert.equal(combinedProj.hasContentWarning, true);
    assert.equal(combinedProj.hasSelfLabels, true);
    assert.deepEqual(combinedProj.selfLabels, ['spoiler', 'nudity']);
    assert.equal(combinedProj.warningNotice, '内容警告：第 10 集结局');
    assert.equal(combinedProj.summaryText, '内容警告：第 10 集结局');
    assert.equal(combinedProj.shouldBlurMedia, true);

    // 3. Legacy unlabeled post remains backward compatible
    const plainProj = projectProtectedContent({
      content: '普通日常动态',
      imageUrl: '/api/uploads/plain.png',
      contentWarning: '',
      selfLabels: [],
      isSensitive: false,
    });
    assert.equal(plainProj.hasSelfLabels, false);
    assert.deepEqual(plainProj.selfLabels, []);
    assert.equal(plainProj.summaryText, '普通日常动态');
    assert.equal(plainProj.shouldBlurMedia, false);

    // 4. Web Push payload does not leak raw spoiler text when contentWarning is absent
    const pushSpoiler = buildNotificationWebPushPayload({
      id: 'notif-1',
      type: 'like',
      postId: 'post-1',
      contentPreview: '秘密剧透正文：不能泄露',
      actor: { id: 'u2', nickname: 'Bob' },
      post: {
        id: 'post-1',
        content: '秘密剧透正文：不能泄露',
        selfLabels: ['spoiler'],
      },
    });
    assert.equal(pushSpoiler.body, formatSelfLabelsNotice(['spoiler']));
    assert.equal(pushSpoiler.body.includes('不能泄露'), false);

    // 5. Web Push preserves explicit contentWarning when both exist
    const pushCombined = buildNotificationWebPushPayload({
      id: 'notif-2',
      type: 'like',
      postId: 'post-2',
      contentPreview: '秘密剧透正文',
      actor: { id: 'u2', nickname: 'Bob' },
      post: {
        id: 'post-2',
        contentWarning: '剧透预警',
        selfLabels: ['spoiler'],
      },
    });
    assert.equal(pushCombined.body, '内容预警：剧透预警');

    // 6. Notification serializer masks post-derived preview and exposes selfLabels
    const serializedNotif = serializeNotification({
      id: 'n-spoiler',
      recipient_id: 'u1',
      actor_id: 'u2',
      type: 'like',
      post_id: 'p-spoiler',
      comment_id: null,
      content_preview: '旧版未脱敏剧透正文',
      is_read: 0,
      created_at: new Date().toISOString(),
      actor_nickname: 'Bob',
      actor_avatar_seed: 'seed',
      actor_avatar_url: '',
      joined_post_id: 'p-spoiler',
      post_content: '秘密剧透正文：大结局反转',
      post_image_url: '/api/uploads/spoiler.png',
      post_content_warning: '',
      post_self_labels_json: '["spoiler"]',
      post_is_sensitive: 0,
    });
    assert.equal(serializedNotif.contentPreview, '内容提示：剧透内容');
    assert.equal(serializedNotif.post?.contentPreview, '内容提示：剧透内容');
    assert.deepEqual(serializedNotif.post?.selfLabels, ['spoiler']);

    // 7. oEmbed title resolution masks spoiler-only post without falling back to raw text
    const embedTitle = resolveEmbedPostTitle({
      author_nickname: 'SelfLabelUser',
      content_warning: '',
      self_labels_json: '["spoiler"]',
      is_sensitive: 0,
      content: '秘密剧透正文：绝不能出现在标题中',
    });
    assert.equal(embedTitle, '内容提示：剧透内容');
    assert.equal(embedTitle.includes('绝不能出现'), false);
  });

  it('masks spoiler-only posts across notifications, DM share cards, profile comments/replies, safety lists, and oEmbed endpoints', async () => {
    const now = new Date().toISOString();
    const expiresAt = new Date(Date.now() + 86400_000).toISOString();
    const peerId = `${runId}_peer`;
    const peerToken = `${runId}_peer_token`;
    const peerCookie = `${USER_SESSION_COOKIE}=${peerToken}`;
    const peerHash = await sha256Hex(peerToken);
    const spoilerSecret = '绝密剧透台词XYZ98765';
    const spoilerPostId = `${runId}_spoiler_post`;
    const commentId = `${runId}_spoiler_comment`;
    const replyId = `${runId}_spoiler_reply`;
    const notifId = `${runId}_spoiler_notif`;

    await db.batch([
      db
        .prepare(
          `INSERT INTO users (id, email, nickname, nickname_lower, avatar_seed, status, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, 'active', ?, ?)`,
        )
        .bind(
          peerId,
          `${peerId}@example.com`,
          'PeerReviewer',
          'peerreviewer',
          'seed_peer',
          now,
          now,
        ),
      db
        .prepare(
          `INSERT INTO sessions (id, user_id, token_hash, device_label, client_type, last_active_at, expires_at, created_at)
           VALUES (?, ?, ?, 'Peer Device', 'desktop', ?, ?, ?)`,
        )
        .bind(`${runId}_peer_sess`, peerId, peerHash, now, expiresAt, now),
      db
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, images_json, tags_json, content_warning, self_labels_json, is_sensitive, visibility, likes_count, comments_count, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, '[]', '', '["spoiler"]', 0, 'public', 0, 1, ?, ?)`,
        )
        .bind(
          spoilerPostId,
          userId,
          spoilerSecret,
          '/api/uploads/spoiler-card.png',
          JSON.stringify([{ url: '/api/uploads/spoiler-card.png', alt: '' }]),
          now,
          now,
        ),
      db
        .prepare(
          `INSERT INTO notifications (id, recipient_id, actor_id, type, post_id, comment_id, content_preview, is_read, created_at)
           VALUES (?, ?, ?, 'like', ?, NULL, ?, 0, ?)`,
        )
        .bind(notifId, userId, peerId, spoilerPostId, spoilerSecret, now),
      db
        .prepare(
          `INSERT INTO comments (id, post_id, author_id, content, created_at)
           VALUES (?, ?, ?, '这条评论讨论剧情', ?)`,
        )
        .bind(commentId, spoilerPostId, peerId, now),
      db
        .prepare(
          `INSERT INTO comment_replies (id, comment_id, post_id, author_id, reply_to_user_id, content, created_at)
           VALUES (?, ?, ?, ?, ?, '我也觉得这个反转很精彩', ?)`,
        )
        .bind(replyId, commentId, spoilerPostId, userId, peerId, now),
      db
        .prepare(
          `INSERT INTO user_muted_threads (user_id, root_post_id, created_at)
           VALUES (?, ?, ?)`,
        )
        .bind(peerId, spoilerPostId, now),
      db
        .prepare(
          `INSERT INTO user_hidden_posts (user_id, post_id, created_at)
           VALUES (?, ?, ?)`,
        )
        .bind(peerId, spoilerPostId, now),
    ]);
    createdPostIds.push(spoilerPostId);

    try {
      // 1. Notifications list endpoint
      const notifRes = await app.request(
        'http://localhost/api/notifications?limit=10',
        { headers: { Cookie: cookie } },
        { DB: db },
      );
      assert.equal(notifRes.status, 200);
      const notifJson = (await notifRes.json()) as {
        notifications: Array<{
          id: string;
          contentPreview: string;
          post?: {
            id: string;
            contentPreview: string;
            selfLabels?: PostSelfLabel[];
          } | null;
        }>;
      };
      const foundNotif = notifJson.notifications.find(
        (n) => n.post?.id === spoilerPostId,
      );
      assert.ok(foundNotif, 'Expected notification for spoiler post');
      assert.equal(foundNotif.contentPreview, '内容提示：剧透内容');
      assert.equal(foundNotif.post?.contentPreview, '内容提示：剧透内容');
      assert.deepEqual(foundNotif.post?.selfLabels, ['spoiler']);
      assert.equal(JSON.stringify(foundNotif).includes(spoilerSecret), false);

      // 2. Share post to DM & read DM messages
      const shareRes = await app.request(
        `http://localhost/api/posts/${spoilerPostId}/share-dm`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Cookie: cookie,
          },
          body: JSON.stringify({ recipientIds: [peerId], note: '看看这个' }),
        },
        { DB: db },
      );
      assert.equal(shareRes.status, 201);
      const shareJson = (await shareRes.json()) as {
        messages: Array<{
          sharedPost?: {
            contentPreview: string;
            selfLabels?: PostSelfLabel[];
          };
        }>;
      };
      assert.equal(
        shareJson.messages[0]?.sharedPost?.contentPreview,
        '内容提示：剧透内容',
      );
      assert.deepEqual(shareJson.messages[0]?.sharedPost?.selfLabels, [
        'spoiler',
      ]);

      const dmRes = await app.request(
        `http://localhost/api/messages/with/${userId}?limit=10`,
        { headers: { Cookie: peerCookie } },
        { DB: db },
      );
      assert.equal(dmRes.status, 200);
      const dmJson = (await dmRes.json()) as {
        messages: Array<{
          sharedPost?: {
            id: string;
            contentPreview: string;
            selfLabels?: PostSelfLabel[];
          } | null;
        }>;
      };
      const dmShared = dmJson.messages.find(
        (m) => m.sharedPost?.id === spoilerPostId,
      )?.sharedPost;
      assert.ok(dmShared, 'Expected sharedPost in DM thread');
      assert.equal(dmShared.contentPreview, '内容提示：剧透内容');
      assert.deepEqual(dmShared.selfLabels, ['spoiler']);
      assert.equal(JSON.stringify(dmShared).includes(spoilerSecret), false);

      // 3. Profile comments & replies activity context
      const commentsActivityRes = await app.request(
        `http://localhost/api/users/${peerId}/activity?tab=comments&limit=10`,
        { headers: { Cookie: peerCookie } },
        { DB: db },
      );
      assert.equal(commentsActivityRes.status, 200);
      const commentsActivityJson = (await commentsActivityRes.json()) as {
        items: Array<{
          postId: string;
          postContentPreview: string;
          postSelfLabels?: PostSelfLabel[];
        }>;
      };
      const commentCtx = commentsActivityJson.items.find(
        (item) => item.postId === spoilerPostId,
      );
      assert.ok(commentCtx, 'Expected comment activity for spoiler post');
      assert.equal(commentCtx.postContentPreview, '内容提示：剧透内容');
      assert.deepEqual(commentCtx.postSelfLabels, ['spoiler']);

      const repliesActivityRes = await app.request(
        `http://localhost/api/users/${peerId}/activity?tab=replies&limit=10`,
        { headers: { Cookie: peerCookie } },
        { DB: db },
      );
      assert.equal(repliesActivityRes.status, 200);
      const repliesActivityJson = (await repliesActivityRes.json()) as {
        items: Array<{
          postId: string;
          postContentPreview: string;
          postSelfLabels?: PostSelfLabel[];
        }>;
      };
      const replyCtx = repliesActivityJson.items.find(
        (item) => item.postId === spoilerPostId,
      );
      assert.ok(replyCtx, 'Expected reply activity for spoiler post');
      assert.equal(replyCtx.postContentPreview, '内容提示：剧透内容');
      assert.deepEqual(replyCtx.postSelfLabels, ['spoiler']);

      // 4. Safety lists (muted threads & hidden posts)
      const mutedRes = await app.request(
        'http://localhost/api/safety/muted-threads?limit=10',
        { headers: { Cookie: peerCookie } },
        { DB: db },
      );
      assert.equal(mutedRes.status, 200);
      const mutedJson = (await mutedRes.json()) as {
        threads: Array<{
          rootPostId: string;
          contentPreview: string;
          selfLabels?: PostSelfLabel[];
        }>;
      };
      const mutedItem = mutedJson.threads.find(
        (t) => t.rootPostId === spoilerPostId,
      );
      assert.ok(mutedItem, 'Expected muted thread item');
      assert.equal(mutedItem.contentPreview, '内容提示：剧透内容');
      assert.deepEqual(mutedItem.selfLabels, ['spoiler']);

      const hiddenRes = await app.request(
        'http://localhost/api/safety/hidden-posts?limit=10',
        { headers: { Cookie: peerCookie } },
        { DB: db },
      );
      assert.equal(hiddenRes.status, 200);
      const hiddenJson = (await hiddenRes.json()) as {
        posts: Array<{
          postId: string;
          contentPreview: string;
          selfLabels?: PostSelfLabel[];
        }>;
      };
      const hiddenItem = hiddenJson.posts.find(
        (p) => p.postId === spoilerPostId,
      );
      assert.ok(hiddenItem, 'Expected hidden post item');
      assert.equal(hiddenItem.contentPreview, '内容提示：剧透内容');
      assert.deepEqual(hiddenItem.selfLabels, ['spoiler']);

      // 5. oEmbed JSON & embed HTML
      const oembedRes = await app.request(
        `http://localhost/api/oembed?url=${encodeURIComponent(`http://localhost/posts/${spoilerPostId}`)}`,
        {},
        { DB: db },
      );
      assert.equal(oembedRes.status, 200);
      const oembedJson = (await oembedRes.json()) as {
        title: string;
        html: string;
      };
      assert.equal(oembedJson.title, '内容提示：剧透内容');
      assert.equal(oembedJson.title.includes(spoilerSecret), false);
      assert.equal(oembedJson.html.includes(spoilerSecret), false);

      const embedHtmlRes = await app.request(
        `http://localhost/embed/posts/${spoilerPostId}`,
        {},
        { DB: db },
      );
      assert.equal(embedHtmlRes.status, 200);
      const embedHtml = await embedHtmlRes.text();
      assert.ok(embedHtml.includes('embed-spoiler'));
      assert.ok(embedHtml.includes('内容提示：剧透内容'));
    } finally {
      await db.batch([
        db
          .prepare('DELETE FROM direct_message_post_shares WHERE post_id = ?')
          .bind(spoilerPostId),
        db
          .prepare(
            'DELETE FROM direct_messages WHERE sender_id = ? OR receiver_id = ?',
          )
          .bind(peerId, peerId),
        db
          .prepare(
            'DELETE FROM dm_conversation_states WHERE user_id = ? OR peer_id = ?',
          )
          .bind(peerId, peerId),
        db
          .prepare('DELETE FROM user_muted_threads WHERE user_id = ?')
          .bind(peerId),
        db
          .prepare('DELETE FROM user_hidden_posts WHERE user_id = ?')
          .bind(peerId),
        db.prepare('DELETE FROM comment_replies WHERE id = ?').bind(replyId),
        db.prepare('DELETE FROM comments WHERE id = ?').bind(commentId),
        db.prepare('DELETE FROM notifications WHERE id = ?').bind(notifId),
        db.prepare('DELETE FROM sessions WHERE user_id = ?').bind(peerId),
        db.prepare('DELETE FROM users WHERE id = ?').bind(peerId),
      ]);
    }
  });
});
