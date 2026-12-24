import assert from 'node:assert/strict';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import type { D1Database } from '@cloudflare/workers-types';
import { Hono } from 'hono';
import { getPlatformProxy } from 'wrangler';
import { buildDeleteUserAccountStatements } from '../src/lib/account-security';
import { USER_SESSION_COOKIE } from '../src/lib/cookies';
import { sha256Hex } from '../src/lib/crypto';
import {
  OFFICIAL_FEEDBACK_USER_ID,
  OFFICIAL_TRENDS_USER_ID,
} from '../src/lib/official';
import {
  getBlockStateBetween,
  hasBlockBetween,
  shouldSuppressNotification,
} from '../src/lib/safety';
import {
  deleteModerationListCascade,
  MAX_MODERATION_LIST_MEMBERS,
  MAX_MODERATION_LIST_SUBSCRIPTIONS_PER_USER,
  MAX_MODERATION_LISTS_PER_USER,
  moderationListRoutes,
} from '../src/routes/moderation-lists';
import { notificationRoutes } from '../src/routes/notifications';
import { postRoutes } from '../src/routes/posts';
import { reportRoutes } from '../src/routes/reports';
import { userRoutes } from '../src/routes/users';
import type { AppEnv } from '../src/types';

function createTestApp() {
  const app = new Hono<AppEnv>();
  app.route('/api/moderation-lists', moderationListRoutes);
  app.route('/api/posts', postRoutes);
  app.route('/api/notifications', notificationRoutes);
  app.route('/api/users', userRoutes);
  app.route('/api/reports', reportRoutes);
  return app;
}

async function seedUserWithSession(
  db: D1Database,
  id: string,
  nickname: string,
): Promise<string> {
  const now = new Date().toISOString();
  const email = `${id}@test.local`;
  const token = `tok_${id}_${crypto.randomUUID()}`;
  const tokenHash = await sha256Hex(token);
  const expiresAt = new Date(Date.now() + 86400 * 1000).toISOString();

  await db.batch([
    db
      .prepare(
        `INSERT OR REPLACE INTO users (id, email, nickname, avatar_seed, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
      )
      .bind(id, email, nickname, id, now, now),
    db
      .prepare(
        `INSERT OR REPLACE INTO sessions (id, user_id, token_hash, expires_at, created_at)
         VALUES (?, ?, ?, ?, ?)`,
      )
      .bind(`sess_${id}_${crypto.randomUUID()}`, id, tokenHash, expiresAt, now),
  ]);

  return `${USER_SESSION_COOKIE}=${token}`;
}

async function seedPost(
  db: D1Database,
  postId: string,
  authorId: string,
  content: string,
) {
  const now = new Date().toISOString();
  await db
    .prepare(
      `INSERT INTO posts (id, author_id, content, image_url, tags_json, created_at, updated_at)
       VALUES (?, ?, ?, '', '[]', ?, ?)`,
    )
    .bind(postId, authorId, content, now, now)
    .run();
}

describe('Moderation Lists API & Dynamic Safety Filtering', () => {
  let proxy: Awaited<ReturnType<typeof getPlatformProxy>>;
  let db: D1Database;
  let env: AppEnv['Bindings'];
  const app = createTestApp();
  const prefix = `mlt_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;

  let curatorId: string;
  let curatorCookie: string;
  let subscriberId: string;
  let subscriberCookie: string;
  let spammerId: string;
  let bystanderId: string;

  before(async () => {
    proxy = await getPlatformProxy({
      configPath: path.resolve(process.cwd(), 'wrangler.toml'),
      persist: { path: path.resolve(process.cwd(), '.wrangler/state/v3') },
    });
    const proxyEnv = proxy.env as unknown as AppEnv['Bindings'];
    db = proxyEnv.DB;
    env = proxyEnv;

    curatorId = `${prefix}_curator`;
    subscriberId = `${prefix}_sub`;
    spammerId = `${prefix}_spam`;
    bystanderId = `${prefix}_bystander`;

    curatorCookie = await seedUserWithSession(db, curatorId, '社区维护者');
    subscriberCookie = await seedUserWithSession(
      db,
      subscriberId,
      '普通订阅者',
    );
    await seedUserWithSession(db, spammerId, '广告刷屏号');
    await seedUserWithSession(db, bystanderId, '普通旁观者');
  });

  after(async () => {
    if (proxy) {
      await proxy.dispose();
    }
  });

  async function req(
    urlPath: string,
    options?: { method?: string; cookie?: string; body?: unknown },
  ) {
    const headers: Record<string, string> = {};
    if (options?.cookie) headers.Cookie = options.cookie;
    if (options?.body !== undefined)
      headers['Content-Type'] = 'application/json';
    const request = new Request(`http://127.0.0.1${urlPath}`, {
      method: options?.method ?? 'GET',
      headers,
      body:
        options?.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
    return await app.fetch(request, env);
  }

  it('supports create, public guest read, member management without notifications, pagination, edit, and cascade delete', async () => {
    // 1. Create list
    const createRes = await req('/api/moderation-lists', {
      method: 'POST',
      cookie: curatorCookie,
      body: {
        name: '反广告垃圾账号名单',
        description: '收录高频发送垃圾广告的账号',
        recommendedMode: 'mute',
      },
    });
    assert.equal(createRes.status, 201);
    const created = (await createRes.json()) as {
      ok: boolean;
      list: {
        id: string;
        name: string;
        recommendedMode: string;
        sharePath: string;
      };
    };
    assert.equal(created.ok, true);
    assert.equal(created.list.name, '反广告垃圾账号名单');
    assert.equal(created.list.recommendedMode, 'mute');
    assert.equal(
      created.list.sharePath,
      `/moderation-lists/${encodeURIComponent(created.list.id)}`,
    );
    const listId = created.list.id;

    // 2. Non-owner cannot edit or add members
    const forbiddenEdit = await req(`/api/moderation-lists/${listId}`, {
      method: 'PATCH',
      cookie: subscriberCookie,
      body: { name: '篡改名称' },
    });
    assert.equal(forbiddenEdit.status, 403);

    const forbiddenAdd = await req(`/api/moderation-lists/${listId}/members`, {
      method: 'POST',
      cookie: subscriberCookie,
      body: { userId: spammerId },
    });
    assert.equal(forbiddenAdd.status, 403);

    // 3. Owner adds members; verify NO notification is created for added user
    const addRes1 = await req(`/api/moderation-lists/${listId}/members`, {
      method: 'POST',
      cookie: curatorCookie,
      body: { userId: spammerId },
    });
    assert.equal(addRes1.status, 201);
    const addRes2 = await req(`/api/moderation-lists/${listId}/members`, {
      method: 'POST',
      cookie: curatorCookie,
      body: { userId: bystanderId },
    });
    assert.equal(addRes2.status, 201);

    const notifCount = await db
      .prepare(
        'SELECT COUNT(*) AS cnt FROM notifications WHERE recipient_id = ?',
      )
      .bind(spammerId)
      .first<{ cnt: number }>();
    assert.equal(
      Number(notifCount?.cnt ?? 0),
      0,
      'Adding member must not send notification',
    );

    // 4. Guest (unauthenticated) can view public detail and paginated members
    const guestDetailRes = await req(`/api/moderation-lists/${listId}`);
    assert.equal(guestDetailRes.status, 200);
    const guestDetail = (await guestDetailRes.json()) as {
      list: {
        name: string;
        description: string;
        membersCount: number;
        isOwner: boolean;
        subscription: null;
        owner: { id: string; nickname: string };
      };
    };
    assert.equal(guestDetail.list.name, '反广告垃圾账号名单');
    assert.equal(guestDetail.list.membersCount, 2);
    assert.equal(guestDetail.list.isOwner, false);
    assert.equal(guestDetail.list.subscription, null);
    assert.equal(guestDetail.list.owner.id, curatorId);
    assert.equal(guestDetail.list.owner.nickname, '社区维护者');

    const page1Res = await req(
      `/api/moderation-lists/${listId}/members?limit=1&offset=0`,
    );
    assert.equal(page1Res.status, 200);
    const page1 = (await page1Res.json()) as {
      members: Array<{ id: string }>;
      total: number;
      hasMore: boolean;
    };
    assert.equal(page1.total, 2);
    assert.equal(page1.members.length, 1);
    assert.equal(page1.hasMore, true);

    const page2Res = await req(
      `/api/moderation-lists/${listId}/members?limit=1&offset=1`,
    );
    assert.equal(page2Res.status, 200);
    const page2 = (await page2Res.json()) as {
      members: Array<{ id: string }>;
      total: number;
      hasMore: boolean;
    };
    assert.equal(page2.members.length, 1);
    assert.equal(page2.hasMore, false);

    // 5. Edit metadata
    const editRes = await req(`/api/moderation-lists/${listId}`, {
      method: 'PATCH',
      cookie: curatorCookie,
      body: { name: '反垃圾治理名单 v2', recommendedMode: 'block' },
    });
    assert.equal(editRes.status, 200);
    const edited = (await editRes.json()) as {
      list: { name: string; recommendedMode: string };
    };
    assert.equal(edited.list.name, '反垃圾治理名单 v2');
    assert.equal(edited.list.recommendedMode, 'block');

    // 6. Subscriber subscribes, then owner deletes list -> cascade cleanup
    const subRes = await req(`/api/moderation-lists/${listId}/subscription`, {
      method: 'PUT',
      cookie: subscriberCookie,
      body: { actionMode: 'mute' },
    });
    assert.equal(subRes.status, 200);

    const delRes = await req(`/api/moderation-lists/${listId}`, {
      method: 'DELETE',
      cookie: curatorCookie,
    });
    assert.equal(delRes.status, 200);

    const [remMembers, remSubs, remLists] = await db.batch([
      db
        .prepare(
          'SELECT COUNT(*) AS cnt FROM moderation_list_members WHERE list_id = ?',
        )
        .bind(listId),
      db
        .prepare(
          'SELECT COUNT(*) AS cnt FROM moderation_list_subscriptions WHERE list_id = ?',
        )
        .bind(listId),
      db
        .prepare('SELECT COUNT(*) AS cnt FROM moderation_lists WHERE id = ?')
        .bind(listId),
    ]);
    assert.equal(
      Number(
        (remMembers.results?.[0] as { cnt?: number } | undefined)?.cnt ?? -1,
      ),
      0,
    );
    assert.equal(
      Number((remSubs.results?.[0] as { cnt?: number } | undefined)?.cnt ?? -1),
      0,
    );
    assert.equal(
      Number(
        (remLists.results?.[0] as { cnt?: number } | undefined)?.cnt ?? -1,
      ),
      0,
    );
  });

  it('dynamically hides posts, comments, notifications, enforces block-mode interactions, and restores cleanly on unsubscribe without mutating personal tables', async () => {
    // Seed a personal follow from subscriber -> spammer to verify it is NOT mutated
    const now = new Date().toISOString();
    await db
      .prepare(
        'INSERT OR IGNORE INTO user_follows (follower_id, following_id, created_at) VALUES (?, ?, ?)',
      )
      .bind(subscriberId, spammerId, now)
      .run();

    // Seed posts & comment & notification from spammer
    const spamPostId = `${prefix}_spam_post`;
    const normalPostId = `${prefix}_normal_post`;
    const spamCommentId = `${prefix}_spam_comment`;
    const spamNotifId = `${prefix}_spam_notif`;
    await seedPost(db, spamPostId, spammerId, `垃圾广告内容 ${prefix}`);
    await seedPost(db, normalPostId, bystanderId, `正常社区内容 ${prefix}`);
    await db
      .prepare(
        `INSERT INTO comments (id, post_id, author_id, content, created_at)
         VALUES (?, ?, ?, ?, ?)`,
      )
      .bind(spamCommentId, normalPostId, spammerId, '垃圾评论内容', now)
      .run();
    await db
      .prepare(
        `INSERT INTO notifications (id, recipient_id, actor_id, type, post_id, content_preview, is_read, created_at)
         VALUES (?, ?, ?, 'comment', ?, '垃圾通知预览', 0, ?)`,
      )
      .bind(spamNotifId, subscriberId, spammerId, normalPostId, now)
      .run();

    // Create moderation list and add spammer
    const createRes = await req('/api/moderation-lists', {
      method: 'POST',
      cookie: curatorCookie,
      body: { name: '动态过滤测试名单', recommendedMode: 'mute' },
    });
    const listId = ((await createRes.json()) as { list: { id: string } }).list
      .id;
    await req(`/api/moderation-lists/${listId}/members`, {
      method: 'POST',
      cookie: curatorCookie,
      body: { userId: spammerId },
    });

    // Before subscribing: subscriber sees spammer's post, comment, and notification
    const feedBeforeRes = await req(
      `/api/posts?q=${encodeURIComponent(prefix)}`,
      {
        cookie: subscriberCookie,
      },
    );
    const feedBefore = (await feedBeforeRes.json()) as {
      posts: Array<{ id: string }>;
    };
    assert.ok(feedBefore.posts.some((p) => p.id === spamPostId));

    // Subscribe in 'mute' mode
    const subMuteRes = await req(
      `/api/moderation-lists/${listId}/subscription`,
      {
        method: 'PUT',
        cookie: subscriberCookie,
        body: { actionMode: 'mute' },
      },
    );
    assert.equal(subMuteRes.status, 200);

    // Posts, comments, and notifications from spammer are hidden
    const feedMutedRes = await req(
      `/api/posts?q=${encodeURIComponent(prefix)}`,
      {
        cookie: subscriberCookie,
      },
    );
    const feedMuted = (await feedMutedRes.json()) as {
      posts: Array<{ id: string }>;
    };
    assert.equal(
      feedMuted.posts.some((p) => p.id === spamPostId),
      false,
      'Spammer post must be hidden in mute mode',
    );
    assert.ok(
      feedMuted.posts.some((p) => p.id === normalPostId),
      'Bystander post must remain visible',
    );

    const commentsMutedRes = await req(`/api/posts/${normalPostId}/comments`, {
      cookie: subscriberCookie,
    });
    const commentsMuted = (await commentsMutedRes.json()) as {
      comments: Array<{ id: string }>;
    };
    assert.equal(
      commentsMuted.comments.some((cm) => cm.id === spamCommentId),
      false,
      'Spammer comment must be hidden in mute mode',
    );

    const notifsMutedRes = await req('/api/notifications', {
      cookie: subscriberCookie,
    });
    const notifsMuted = (await notifsMutedRes.json()) as {
      notifications: Array<{ id: string }>;
    };
    assert.equal(
      notifsMuted.notifications.some((n) => n.id === spamNotifId),
      false,
      'Spammer notification must be hidden in mute mode',
    );

    assert.equal(
      await shouldSuppressNotification(db, subscriberId, spammerId),
      true,
    );
    // In mute mode, hasBlockBetween must be false
    assert.equal(await hasBlockBetween(db, subscriberId, spammerId), false);

    // Switch subscription to 'block' mode
    const subBlockRes = await req(
      `/api/moderation-lists/${listId}/subscription`,
      {
        method: 'PUT',
        cookie: subscriberCookie,
        body: { actionMode: 'block' },
      },
    );
    assert.equal(subBlockRes.status, 200);

    // Now block checks return true and interactions (follow / comment) are intercepted
    assert.equal(await hasBlockBetween(db, subscriberId, spammerId), true);
    const blockState = await getBlockStateBetween(db, subscriberId, spammerId);
    assert.deepEqual(blockState, { isBlockedByMe: true, hasBlockedMe: false });
    const reverseState = await getBlockStateBetween(
      db,
      spammerId,
      subscriberId,
    );
    assert.deepEqual(reverseState, {
      isBlockedByMe: false,
      hasBlockedMe: true,
    });

    const commentAttemptRes = await req(`/api/posts/${spamPostId}/comments`, {
      method: 'POST',
      cookie: subscriberCookie,
      body: { content: '尝试评论被拉黑名单成员' },
    });
    assert.equal(commentAttemptRes.status, 403);

    // Verify personal tables (user_blocks, user_mutes, user_follows) were NOT mutated
    const [personalBlock, personalMute, personalFollow] = await db.batch([
      db
        .prepare(
          'SELECT COUNT(*) AS cnt FROM user_blocks WHERE blocker_id = ? AND blocked_id = ?',
        )
        .bind(subscriberId, spammerId),
      db
        .prepare(
          'SELECT COUNT(*) AS cnt FROM user_mutes WHERE muter_id = ? AND muted_id = ?',
        )
        .bind(subscriberId, spammerId),
      db
        .prepare(
          'SELECT COUNT(*) AS cnt FROM user_follows WHERE follower_id = ? AND following_id = ?',
        )
        .bind(subscriberId, spammerId),
    ]);
    assert.equal(
      Number(
        (personalBlock.results?.[0] as { cnt?: number } | undefined)?.cnt ?? -1,
      ),
      0,
    );
    assert.equal(
      Number(
        (personalMute.results?.[0] as { cnt?: number } | undefined)?.cnt ?? -1,
      ),
      0,
    );
    assert.equal(
      Number(
        (personalFollow.results?.[0] as { cnt?: number } | undefined)?.cnt ??
          -1,
      ),
      1,
    );

    // Maintainer removes spammer -> immediately visible again without subscriber re-subscribing
    await req(`/api/moderation-lists/${listId}/members/${spammerId}`, {
      method: 'DELETE',
      cookie: curatorCookie,
    });
    assert.equal(await hasBlockBetween(db, subscriberId, spammerId), false);
    const feedAfterRemoveRes = await req(
      `/api/posts?q=${encodeURIComponent(prefix)}`,
      { cookie: subscriberCookie },
    );
    const feedAfterRemove = (await feedAfterRemoveRes.json()) as {
      posts: Array<{ id: string }>;
    };
    assert.ok(feedAfterRemove.posts.some((p) => p.id === spamPostId));

    // Re-add spammer, then subscriber unsubscribes -> restored cleanly
    await req(`/api/moderation-lists/${listId}/members`, {
      method: 'POST',
      cookie: curatorCookie,
      body: { userId: spammerId },
    });
    assert.equal(await hasBlockBetween(db, subscriberId, spammerId), true);

    const unsubRes = await req(`/api/moderation-lists/${listId}/subscription`, {
      method: 'DELETE',
      cookie: subscriberCookie,
    });
    assert.equal(unsubRes.status, 200);
    assert.equal(await hasBlockBetween(db, subscriberId, spammerId), false);

    // Cleanup list
    await deleteModerationListCascade(db, listId);
  });

  it('always exempts self and exempts official accounts from block-mode interception', async () => {
    const createRes = await req('/api/moderation-lists', {
      method: 'POST',
      cookie: curatorCookie,
      body: { name: '边界豁免测试名单', recommendedMode: 'block' },
    });
    const listId = ((await createRes.json()) as { list: { id: string } }).list
      .id;

    // Ensure official_feedback exists in users table and add self + official accounts to the list
    const now = new Date().toISOString();
    await db
      .prepare(
        `INSERT OR IGNORE INTO users (id, email, nickname, avatar_seed, created_at, updated_at)
         VALUES (?, 'official_feedback@system.local', '官方反馈', 'official_feedback', ?, ?)`,
      )
      .bind(OFFICIAL_FEEDBACK_USER_ID, now, now)
      .run();
    await db
      .prepare(
        `INSERT OR IGNORE INTO users (id, email, nickname, avatar_seed, created_at, updated_at)
         VALUES (?, 'official_trends@system.local', '热点观察', 'official_trends', ?, ?)`,
      )
      .bind(OFFICIAL_TRENDS_USER_ID, now, now)
      .run();

    await req(`/api/moderation-lists/${listId}/members`, {
      method: 'POST',
      cookie: curatorCookie,
      body: { userId: subscriberId },
    });
    await req(`/api/moderation-lists/${listId}/members`, {
      method: 'POST',
      cookie: curatorCookie,
      body: { userId: OFFICIAL_FEEDBACK_USER_ID },
    });
    await req(`/api/moderation-lists/${listId}/members`, {
      method: 'POST',
      cookie: curatorCookie,
      body: { userId: OFFICIAL_TRENDS_USER_ID },
    });

    // Subscriber subscribes to this list in 'block' mode
    await req(`/api/moderation-lists/${listId}/subscription`, {
      method: 'PUT',
      cookie: subscriberCookie,
      body: { actionMode: 'block' },
    });

    // Seed posts from subscriber (self) and official_feedback
    const selfPostId = `${prefix}_self_post`;
    const officialPostId = `${prefix}_official_post`;
    await seedPost(db, selfPostId, subscriberId, `自己的帖子 ${prefix}_exempt`);
    await seedPost(
      db,
      officialPostId,
      OFFICIAL_FEEDBACK_USER_ID,
      `官方公告 ${prefix}_exempt`,
    );

    // Self is NEVER blocked or hidden
    assert.equal(await hasBlockBetween(db, subscriberId, subscriberId), false);
    // Official accounts are NEVER blocked in block mode
    assert.equal(
      await hasBlockBetween(db, subscriberId, OFFICIAL_FEEDBACK_USER_ID),
      false,
    );
    assert.equal(
      await hasBlockBetween(db, subscriberId, OFFICIAL_TRENDS_USER_ID),
      false,
    );
    assert.deepEqual(
      await getBlockStateBetween(db, subscriberId, OFFICIAL_FEEDBACK_USER_ID),
      { isBlockedByMe: false, hasBlockedMe: false },
    );
    assert.equal(
      await shouldSuppressNotification(
        db,
        subscriberId,
        OFFICIAL_FEEDBACK_USER_ID,
      ),
      false,
    );

    // Both self post and official post remain visible in feed under block-mode subscription
    const feedRes = await req(
      `/api/posts?q=${encodeURIComponent(`${prefix}_exempt`)}`,
      { cookie: subscriberCookie },
    );
    const feed = (await feedRes.json()) as { posts: Array<{ id: string }> };
    assert.ok(
      feed.posts.some((p) => p.id === selfPostId),
      'Own post must remain visible even if self is in subscribed moderation list',
    );
    assert.ok(
      feed.posts.some((p) => p.id === officialPostId),
      'Official post must remain visible in block-mode moderation list',
    );

    await deleteModerationListCascade(db, listId);
  });

  it('enforces limits (10 owned lists, 500 members, 20 subscriptions), supports reporting, and cascades on account deletion', async () => {
    const limitUserId = `${prefix}_limit_user`;
    const limitCookie = await seedUserWithSession(
      db,
      limitUserId,
      '配额测试员',
    );
    const createdIds: string[] = [];

    // 1. Create MAX_MODERATION_LISTS_PER_USER (10) lists, 11th fails
    for (let i = 0; i < MAX_MODERATION_LISTS_PER_USER; i += 1) {
      const res = await req('/api/moderation-lists', {
        method: 'POST',
        cookie: limitCookie,
        body: { name: `限额名单 ${i + 1}` },
      });
      assert.equal(res.status, 201);
      createdIds.push(((await res.json()) as { list: { id: string } }).list.id);
    }
    const eleventhRes = await req('/api/moderation-lists', {
      method: 'POST',
      cookie: limitCookie,
      body: { name: '第 11 个名单' },
    });
    assert.equal(eleventhRes.status, 400);

    // 2. Test 500 members cap on first list
    const targetListId = createdIds[0];
    const now = new Date().toISOString();
    const bulkStmts = [];
    for (let i = 0; i < MAX_MODERATION_LIST_MEMBERS; i += 1) {
      bulkStmts.push(
        db
          .prepare(
            'INSERT OR IGNORE INTO moderation_list_members (list_id, member_user_id, added_at) VALUES (?, ?, ?)',
          )
          .bind(targetListId, `${prefix}_dummy_member_${i}`, now),
      );
    }
    // Batch in chunks of 100
    for (let i = 0; i < bulkStmts.length; i += 100) {
      await db.batch(bulkStmts.slice(i, i + 100));
    }
    const overflowMemberRes = await req(
      `/api/moderation-lists/${targetListId}/members`,
      {
        method: 'POST',
        cookie: limitCookie,
        body: { userId: spammerId },
      },
    );
    assert.equal(overflowMemberRes.status, 400);

    // 3. Test 20 subscriptions cap
    const subLimitUserId = `${prefix}_sub_limit`;
    const subLimitCookie = await seedUserWithSession(
      db,
      subLimitUserId,
      '订阅上限测试员',
    );
    const extraListIds: string[] = [];
    for (
      let i = 0;
      i < MAX_MODERATION_LIST_SUBSCRIPTIONS_PER_USER + 1;
      i += 1
    ) {
      const lid = `${prefix}_subcap_list_${i}`;
      extraListIds.push(lid);
      await db
        .prepare(
          `INSERT INTO moderation_lists (id, owner_id, name, description, recommended_mode, created_at, updated_at)
           VALUES (?, ?, ?, '', 'mute', ?, ?)`,
        )
        .bind(lid, curatorId, `订阅池 ${i}`, now, now)
        .run();
    }
    for (let i = 0; i < MAX_MODERATION_LIST_SUBSCRIPTIONS_PER_USER; i += 1) {
      const res = await req(
        `/api/moderation-lists/${extraListIds[i]}/subscription`,
        {
          method: 'PUT',
          cookie: subLimitCookie,
          body: { actionMode: 'mute' },
        },
      );
      assert.equal(res.status, 200);
    }
    const twentyFirstSub = await req(
      `/api/moderation-lists/${extraListIds[MAX_MODERATION_LIST_SUBSCRIPTIONS_PER_USER]}/subscription`,
      {
        method: 'PUT',
        cookie: subLimitCookie,
        body: { actionMode: 'mute' },
      },
    );
    assert.equal(twentyFirstSub.status, 400);

    // 4. Report a moderation list via /api/reports
    const reportRes = await req('/api/reports', {
      method: 'POST',
      cookie: subscriberCookie,
      body: {
        targetType: 'moderation_list',
        targetId: targetListId,
        reasonCategory: 'harassment',
        details: '恶意骚扰名单',
      },
    });
    assert.equal(reportRes.status, 201);

    // Self-report rejected
    const selfReportRes = await req('/api/reports', {
      method: 'POST',
      cookie: limitCookie,
      body: {
        targetType: 'moderation_list',
        targetId: targetListId,
        reasonCategory: 'spam',
      },
    });
    assert.equal(selfReportRes.status, 400);

    // 5. Account deletion cascade cleans up all owned lists, members, and subscriptions
    await req(`/api/moderation-lists/${targetListId}/subscription`, {
      method: 'PUT',
      cookie: subscriberCookie,
      body: { actionMode: 'block' },
    });
    await db.batch(
      buildDeleteUserAccountStatements(
        db,
        limitUserId,
        `${limitUserId}@test.local`,
        now,
      ),
    );

    const [leftLists, leftMembers, leftSubs] = await db.batch([
      db
        .prepare(
          'SELECT COUNT(*) AS cnt FROM moderation_lists WHERE owner_id = ?',
        )
        .bind(limitUserId),
      db
        .prepare(
          'SELECT COUNT(*) AS cnt FROM moderation_list_members WHERE list_id = ?',
        )
        .bind(targetListId),
      db
        .prepare(
          'SELECT COUNT(*) AS cnt FROM moderation_list_subscriptions WHERE list_id = ?',
        )
        .bind(targetListId),
    ]);
    assert.equal(
      Number(
        (leftLists.results?.[0] as { cnt?: number } | undefined)?.cnt ?? -1,
      ),
      0,
    );
    assert.equal(
      Number(
        (leftMembers.results?.[0] as { cnt?: number } | undefined)?.cnt ?? -1,
      ),
      0,
    );
    assert.equal(
      Number(
        (leftSubs.results?.[0] as { cnt?: number } | undefined)?.cnt ?? -1,
      ),
      0,
    );

    // Cleanup extra pool lists
    for (const lid of extraListIds) {
      await deleteModerationListCascade(db, lid);
    }
  });
});
