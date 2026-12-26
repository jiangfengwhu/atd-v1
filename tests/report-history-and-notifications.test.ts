import assert from 'node:assert/strict';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import type {
  D1Database,
  DurableObjectNamespace,
} from '@cloudflare/workers-types';
import { Hono } from 'hono';
import { getPlatformProxy } from 'wrangler';
import {
  DEFAULT_PUSH_ALERTS,
  notificationTypeToPushAlertKey,
} from '../shared/web-push';
import { ADMIN_SESSION_COOKIE, USER_SESSION_COOKIE } from '../src/lib/cookies';
import { sha256Hex } from '../src/lib/crypto';
import {
  DEFAULT_NOTIFICATION_PREFERENCES,
  evaluateNotificationPolicy,
  type NotificationPreferences,
} from '../src/lib/notifications';
import { OFFICIAL_FEEDBACK_USER_ID } from '../src/lib/official';
import { buildNotificationWebPushPayload } from '../src/lib/web-push';
import { adminRoutes } from '../src/routes/admin';
import { notificationRoutes } from '../src/routes/notifications';
import {
  extractSafeReportSnapshotSummary,
  reportRoutes,
} from '../src/routes/reports';
import type { AppEnv } from '../src/types';

const app = new Hono<AppEnv>();
app.route('/api/reports', reportRoutes);
app.route('/api/admin', adminRoutes);
app.route('/api/notifications', notificationRoutes);

interface CapturedRealtimePush {
  userId: string;
  event: {
    type: string;
    unreadCount?: number;
    unreadByType?: Record<string, number>;
    notification?: {
      id: string;
      type: string;
      contentPreview: string;
      actor?: { id: string; nickname: string };
    };
  };
}

function createMockRealtimeNamespace(
  captured: CapturedRealtimePush[],
  options?: { shouldThrow?: boolean },
): DurableObjectNamespace {
  return {
    idFromName(name: string) {
      return { name } as unknown as ReturnType<
        DurableObjectNamespace['idFromName']
      >;
    },
    get(id: ReturnType<DurableObjectNamespace['idFromName']>) {
      const userId = (id as unknown as { name: string }).name;
      return {
        async fetch(_input: unknown, init?: { body?: string }) {
          if (options?.shouldThrow) {
            throw new Error('simulated realtime failure');
          }
          if (typeof init?.body === 'string') {
            captured.push({
              userId,
              event: JSON.parse(init.body),
            });
          }
          return new Response(JSON.stringify({ ok: true, delivered: 1 }), {
            status: 200,
          });
        },
      } as unknown as ReturnType<DurableObjectNamespace['get']>;
    },
  } as unknown as DurableObjectNamespace;
}

describe('Report history (GET /api/reports/mine) & resolution notifications (report_resolved)', () => {
  let disposeProxy: () => Promise<void>;
  let db: D1Database;

  const prefix = `rhn_${Date.now()}`;
  const adminToken = `${prefix}_admin_token`;
  const reporterToken = `${prefix}_reporter_token`;
  const otherUserToken = `${prefix}_other_token`;

  const reporterId = `${prefix}_reporter`;
  const otherUserId = `${prefix}_other`;
  const authorId = `${prefix}_author`;
  const post1Id = `${prefix}_post_1`;
  const post2Id = `${prefix}_post_2`;
  const post3Id = `${prefix}_post_3`;

  const capturedPushes: CapturedRealtimePush[] = [];

  async function requestApi(
    pathname: string,
    options?: {
      method?: string;
      body?: unknown;
      role?: 'admin' | 'reporter' | 'other' | 'none';
      realtime?: DurableObjectNamespace;
    },
  ) {
    const headers = new Headers();
    if (options?.role === 'admin') {
      headers.set('Cookie', `${ADMIN_SESSION_COOKIE}=${adminToken}`);
    } else if (options?.role === 'reporter') {
      headers.set('Cookie', `${USER_SESSION_COOKIE}=${reporterToken}`);
    } else if (options?.role === 'other') {
      headers.set('Cookie', `${USER_SESSION_COOKIE}=${otherUserToken}`);
    }
    if (options?.body !== undefined) {
      headers.set('Content-Type', 'application/json');
    }
    const req = new Request(`http://127.0.0.1${pathname}`, {
      method: options?.method ?? 'GET',
      headers,
      ...(options?.body !== undefined
        ? { body: JSON.stringify(options.body) }
        : {}),
    });
    return app.fetch(req, {
      DB: db,
      USER_REALTIME:
        options?.realtime ?? createMockRealtimeNamespace(capturedPushes),
    } as AppEnv['Bindings']);
  }

  before(async () => {
    const proxy = await getPlatformProxy<{ DB: D1Database }>({
      configPath: path.resolve(process.cwd(), 'wrangler.toml'),
      persist: { path: path.resolve(process.cwd(), '.wrangler/state/v3') },
    });
    disposeProxy = proxy.dispose;
    db = proxy.env.DB;

    const now = new Date().toISOString();
    const expiresAt = new Date(Date.now() + 3600_000).toISOString();
    const [adminHash, reporterHash, otherHash] = await Promise.all([
      sha256Hex(adminToken),
      sha256Hex(reporterToken),
      sha256Hex(otherUserToken),
    ]);

    await db.batch([
      db
        .prepare(
          `INSERT INTO admin_config (id, password_hash, is_default_password, updated_at)
           VALUES (1, ?, 0, ?)
           ON CONFLICT(id) DO UPDATE SET
             password_hash = COALESCE(NULLIF(password_hash, ''), excluded.password_hash),
             is_default_password = 0,
             updated_at = excluded.updated_at`,
        )
        .bind('test_non_default_hash', now),
      db
        .prepare(
          `INSERT INTO users (id, email, nickname, avatar_seed, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?), (?, ?, ?, ?, ?, ?), (?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          reporterId,
          `${prefix}_reporter@example.com`,
          `Reporter_${prefix.slice(-4)}`,
          'seed-rep',
          now,
          now,
          otherUserId,
          `${prefix}_other@example.com`,
          `Other_${prefix.slice(-4)}`,
          'seed-other',
          now,
          now,
          authorId,
          `${prefix}_secret_author@example.com`,
          `Author_${prefix.slice(-4)}`,
          'seed-author',
          now,
          now,
        ),
      db
        .prepare(
          'INSERT INTO admin_sessions (id, token_hash, expires_at, created_at) VALUES (?, ?, ?, ?)',
        )
        .bind(`${prefix}_admin_sess`, adminHash, expiresAt, now),
      db
        .prepare(
          'INSERT INTO sessions (id, user_id, token_hash, expires_at, created_at) VALUES (?, ?, ?, ?, ?), (?, ?, ?, ?, ?)',
        )
        .bind(
          `${prefix}_rep_sess`,
          reporterId,
          reporterHash,
          expiresAt,
          now,
          `${prefix}_other_sess`,
          otherUserId,
          otherHash,
          expiresAt,
          now,
        ),
      db
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, images_json, tags_json, likes_count, comments_count, created_at, updated_at)
           VALUES (?, ?, ?, '', '', '[]', 0, 0, ?, ?),
                  (?, ?, ?, '', '', '[]', 0, 0, ?, ?),
                  (?, ?, ?, '', '', '[]', 0, 0, ?, ?)`,
        )
        .bind(
          post1Id,
          authorId,
          `${prefix} 违规广告内容第一条`,
          now,
          now,
          post2Id,
          authorId,
          `${prefix} 骚扰辱骂内容第二条`,
          now,
          now,
          post3Id,
          authorId,
          `${prefix} 虚假信息内容第三条`,
          now,
          now,
        ),
    ]);
  });

  after(async () => {
    await db.batch([
      db
        .prepare(
          'DELETE FROM notifications WHERE recipient_id IN (?, ?, ?) OR actor_id IN (?, ?, ?)',
        )
        .bind(
          reporterId,
          otherUserId,
          authorId,
          reporterId,
          otherUserId,
          authorId,
        ),
      db
        .prepare('DELETE FROM user_notification_preferences WHERE user_id = ?')
        .bind(reporterId),
      db
        .prepare('DELETE FROM user_muted_words WHERE user_id = ?')
        .bind(reporterId),
      db
        .prepare('DELETE FROM content_reports WHERE reporter_id IN (?, ?)')
        .bind(reporterId, otherUserId),
      db
        .prepare('DELETE FROM posts WHERE id IN (?, ?, ?)')
        .bind(post1Id, post2Id, post3Id),
      db
        .prepare('DELETE FROM sessions WHERE user_id IN (?, ?)')
        .bind(reporterId, otherUserId),
      db
        .prepare('DELETE FROM admin_sessions WHERE id = ?')
        .bind(`${prefix}_admin_sess`),
      db
        .prepare('DELETE FROM users WHERE id IN (?, ?, ?)')
        .bind(reporterId, otherUserId, authorId),
    ]);
    await disposeProxy();
  });

  it('preserves all 13 notifications indexes after migration 0108', async () => {
    const res = await db
      .prepare(
        `SELECT name FROM sqlite_master WHERE type = 'index' AND tbl_name = 'notifications'`,
      )
      .all<{ name: string }>();
    const names = new Set((res.results ?? []).map((r) => r.name));
    const expected = [
      'idx_notifications_recipient_created',
      'idx_notifications_recipient_type_created',
      'idx_notifications_recipient_unread',
      'idx_notifications_post_id',
      'idx_notifications_dedup',
      'idx_notifications_recipient_type_post_created',
      'idx_notifications_recipient_filtered_created',
      'idx_notifications_recipient_unread_type_actor',
      'idx_notifications_recipient_filtered_covering',
      'idx_notifications_comment_id',
      'idx_notifications_actor_id',
      'idx_notifications_recipient_main_created_id',
      'idx_notifications_recipient_type_main_created_id',
    ];
    for (const idx of expected) {
      assert.ok(names.has(idx), `Missing notifications index: ${idx}`);
    }
  });

  it('requires authentication for GET /api/reports/mine', async () => {
    const res = await requestApi('/api/reports/mine', { role: 'none' });
    assert.equal(res.status, 401);
  });

  it('extractSafeReportSnapshotSummary handles malformed JSON and extracts safe fields only', () => {
    const malformed = extractSafeReportSnapshotSummary('post', '{bad-json');
    assert.deepEqual(malformed, {
      targetType: 'post',
      authorNickname: '',
      previewText: '',
    });

    const userSummary = extractSafeReportSnapshotSummary(
      'user',
      JSON.stringify({
        nickname: 'BadActor',
        bio: 'Some bio text',
        email: 'should-not-leak@example.com',
      }),
    );
    assert.equal(userSummary.authorNickname, 'BadActor');
    assert.equal(userSummary.previewText, 'Some bio text');
    assert.equal('email' in userSummary, false);
  });

  it('lists only caller reports with pagination, status filter, counts, and no leaked fields', async () => {
    // Submit 2 reports as reporter and 1 report as otherUser
    const r1 = await requestApi('/api/reports', {
      method: 'POST',
      role: 'reporter',
      body: {
        targetType: 'post',
        targetId: post1Id,
        reasonCategory: 'spam',
        details: '明显垃圾广告',
      },
    });
    assert.equal(r1.status, 201);
    const r1Data = (await r1.json()) as { report: { id: string } };

    // Small delay so created_at ordering is deterministic
    await new Promise((r) => setTimeout(r, 15));

    const r2 = await requestApi('/api/reports', {
      method: 'POST',
      role: 'reporter',
      body: {
        targetType: 'post',
        targetId: post2Id,
        reasonCategory: 'harassment',
        details: '人身攻击评论',
      },
    });
    assert.equal(r2.status, 201);
    const r2Data = (await r2.json()) as { report: { id: string } };

    const rOther = await requestApi('/api/reports', {
      method: 'POST',
      role: 'other',
      body: {
        targetType: 'post',
        targetId: post3Id,
        reasonCategory: 'misinformation',
        details: '他人提交的举报',
      },
    });
    assert.equal(rOther.status, 201);

    // Reporter fetches page 1 (limit=1)
    const page1Res = await requestApi('/api/reports/mine?limit=1&offset=0', {
      role: 'reporter',
    });
    assert.equal(page1Res.status, 200);
    const page1 = (await page1Res.json()) as {
      reports: Array<Record<string, unknown>>;
      total: number;
      hasMore: boolean;
      counts: {
        all: number;
        pending: number;
        resolved: number;
        dismissed: number;
      };
    };
    assert.equal(page1.total, 2);
    assert.equal(page1.hasMore, true);
    assert.deepEqual(page1.counts, {
      all: 2,
      pending: 2,
      resolved: 0,
      dismissed: 0,
    });
    assert.equal(page1.reports.length, 1);
    assert.equal(page1.reports[0].id, r2Data.report.id);

    // Privacy check: no emails, no admin fields, no raw contentSnapshot
    const serialized = JSON.stringify(page1.reports[0]);
    assert.equal(serialized.includes('secret_author@example.com'), false);
    assert.equal('reporter' in page1.reports[0], false);
    assert.equal('targetAuthor' in page1.reports[0], false);
    assert.equal('contentSnapshot' in page1.reports[0], false);

    // Reporter fetches page 2
    const page2Res = await requestApi('/api/reports/mine?limit=1&offset=1', {
      role: 'reporter',
    });
    assert.equal(page2Res.status, 200);
    const page2 = (await page2Res.json()) as {
      reports: Array<{ id: string }>;
      hasMore: boolean;
    };
    assert.equal(page2.reports.length, 1);
    assert.equal(page2.reports[0].id, r1Data.report.id);
    assert.equal(page2.hasMore, false);

    // Other user only sees their own 1 report
    const otherRes = await requestApi('/api/reports/mine', { role: 'other' });
    assert.equal(otherRes.status, 200);
    const otherData = (await otherRes.json()) as {
      reports: Array<{ targetId: string }>;
      total: number;
    };
    assert.equal(otherData.total, 1);
    assert.equal(otherData.reports[0].targetId, post3Id);

    // Invalid status returns 400
    const badStatusRes = await requestApi('/api/reports/mine?status=invalid', {
      role: 'reporter',
    });
    assert.equal(badStatusRes.status, 400);
  });

  it('dispatches report_resolved notification on valid terminal transition, avoids duplicates, and bypasses strict filters & muted words', async () => {
    // Enable strictest notification filters + muted word matching resolution note for reporter
    const now = new Date().toISOString();
    await db.batch([
      db
        .prepare(
          `INSERT INTO user_notification_preferences (
             user_id, allow_like, allow_comment, allow_mention, allow_repost, allow_quote, allow_follow,
             only_from_following, for_not_following, for_not_followers, for_new_accounts, for_no_avatar, updated_at
           )
           VALUES (?, 0, 0, 0, 0, 0, 0, 1, 'drop', 'drop', 'drop', 'drop', ?)
           ON CONFLICT(user_id) DO UPDATE SET
             only_from_following = 1,
             for_not_following = 'drop',
             for_not_followers = 'drop',
             for_new_accounts = 'drop',
             for_no_avatar = 'drop',
             updated_at = excluded.updated_at`,
        )
        .bind(reporterId, now),
      db
        .prepare(
          `INSERT INTO user_muted_words (
             id, user_id, keyword, target, actor_scope, action, contexts, mute_notifications, expires_at, created_at
           )
           VALUES (?, ?, ?, 'both', 'all', 'hide', '["notifications"]', 1, NULL, ?)`,
        )
        .bind(`${prefix}_mw_1`, reporterId, '核实下架', now),
    ]);

    // Find one of reporter's pending reports
    const mineRes = await requestApi('/api/reports/mine?status=pending', {
      role: 'reporter',
    });
    const mineData = (await mineRes.json()) as {
      reports: Array<{ id: string }>;
    };
    const targetReportId = mineData.reports[0].id;
    assert.ok(targetReportId);

    capturedPushes.length = 0;

    // 1. Admin resolves report: pending -> resolved (should create 1 notification)
    const resolveRes = await requestApi(
      `/api/admin/reports/${targetReportId}`,
      {
        method: 'PATCH',
        role: 'admin',
        body: {
          status: 'resolved',
          resolutionNote: '经核实下架处理，感谢反馈',
        },
      },
    );
    assert.equal(resolveRes.status, 200);

    const notifsAfterResolve = await db
      .prepare(
        `SELECT id, recipient_id, actor_id, type, content_preview, is_read, filtered_reason
         FROM notifications
         WHERE recipient_id = ? AND type = 'report_resolved'`,
      )
      .bind(reporterId)
      .all<{
        id: string;
        recipient_id: string;
        actor_id: string;
        type: string;
        content_preview: string;
        is_read: number;
        filtered_reason: string | null;
      }>();
    assert.equal(notifsAfterResolve.results?.length, 1);
    assert.equal(
      notifsAfterResolve.results?.[0].actor_id,
      OFFICIAL_FEEDBACK_USER_ID,
    );
    assert.equal(notifsAfterResolve.results?.[0].is_read, 0);
    assert.equal(notifsAfterResolve.results?.[0].filtered_reason, null);
    assert.ok(
      notifsAfterResolve.results?.[0].content_preview.includes(
        '经核实下架处理',
      ),
    );

    // Realtime push fired
    const pushedForReporter = capturedPushes.filter(
      (p) =>
        p.userId === reporterId &&
        p.event.type === 'notification:new' &&
        p.event.notification?.type === 'report_resolved',
    );
    assert.equal(pushedForReporter.length, 1);
    assert.equal(pushedForReporter[0].event.unreadByType?.report_resolved, 1);

    // Notification API returns report_resolved even with muted word matching content_preview
    const notifListRes = await requestApi(
      '/api/notifications?type=report_resolved',
      { role: 'reporter' },
    );
    assert.equal(notifListRes.status, 200);
    const notifList = (await notifListRes.json()) as {
      notifications: Array<{
        id: string;
        type: string;
        contentPreview: string;
      }>;
      unreadByType: { report_resolved: number };
    };
    assert.equal(notifList.notifications.length, 1);
    assert.equal(notifList.notifications[0].type, 'report_resolved');
    assert.equal(notifList.unreadByType.report_resolved, 1);

    // 2. Admin edits resolutionNote WITHOUT changing status (resolved -> resolved): NO duplicate notification
    const editNoteRes = await requestApi(
      `/api/admin/reports/${targetReportId}`,
      {
        method: 'PATCH',
        role: 'admin',
        body: {
          status: 'resolved',
          resolutionNote: '补充结案说明',
        },
      },
    );
    assert.equal(editNoteRes.status, 200);
    const countAfterEdit = await db
      .prepare(
        `SELECT COUNT(*) AS cnt FROM notifications WHERE recipient_id = ? AND type = 'report_resolved'`,
      )
      .bind(reporterId)
      .first<{ cnt: number }>();
    assert.equal(Number(countAfterEdit?.cnt ?? 0), 1);

    // 3. Admin reverts to pending (resolved -> pending): NO notification
    const revertRes = await requestApi(`/api/admin/reports/${targetReportId}`, {
      method: 'PATCH',
      role: 'admin',
      body: {
        status: 'pending',
        resolutionNote: '重新复核',
      },
    });
    assert.equal(revertRes.status, 200);
    const countAfterRevert = await db
      .prepare(
        `SELECT COUNT(*) AS cnt FROM notifications WHERE recipient_id = ? AND type = 'report_resolved'`,
      )
      .bind(reporterId)
      .first<{ cnt: number }>();
    assert.equal(Number(countAfterRevert?.cnt ?? 0), 1);

    // 4. Admin dismisses report (pending -> dismissed) with failing realtime DO:
    //    PATCH still succeeds (200) and report status persists without rollback.
    const dismissRes = await requestApi(
      `/api/admin/reports/${targetReportId}`,
      {
        method: 'PATCH',
        role: 'admin',
        realtime: createMockRealtimeNamespace(capturedPushes, {
          shouldThrow: true,
        }),
        body: {
          status: 'dismissed',
          resolutionNote: '未发现违反社区规范的情形',
        },
      },
    );
    assert.equal(dismissRes.status, 200);
    const dismissedFilterRes = await requestApi(
      '/api/reports/mine?status=dismissed',
      { role: 'reporter' },
    );
    assert.equal(dismissedFilterRes.status, 200);
    const dismissedData = (await dismissedFilterRes.json()) as {
      reports: Array<{ id: string; status: string; resolutionNote: string }>;
      counts: { dismissed: number };
    };
    assert.equal(dismissedData.counts.dismissed, 1);
    assert.equal(dismissedData.reports[0].id, targetReportId);
    assert.equal(
      dismissedData.reports[0].resolutionNote,
      '未发现违反社区规范的情形',
    );
  });

  it('always accepts report_resolved in evaluateNotificationPolicy and maps web-push payload', () => {
    const strictPrefs: NotificationPreferences = {
      ...DEFAULT_NOTIFICATION_PREFERENCES,
      like: false,
      comment: false,
      mention: false,
      repost: false,
      quote: false,
      follow: false,
      newPost: false,
      poll: false,
      postEdit: false,
      onlyFromFollowing: true,
      forNotFollowing: 'drop',
      forNotFollowers: 'drop',
      forNewAccounts: 'drop',
      forNoAvatar: 'drop',
    };

    const decision = evaluateNotificationPolicy(
      strictPrefs,
      'report_resolved',
      {
        recipientFollowsActor: false,
        actorFollowsRecipient: false,
        actorCreatedAt: new Date().toISOString(),
        actorAvatarUrl: '',
      },
    );
    assert.deepEqual(decision, { action: 'accept', reason: null });

    assert.equal(
      notificationTypeToPushAlertKey('report_resolved'),
      'report_resolved',
    );
    assert.equal(DEFAULT_PUSH_ALERTS.report_resolved, true);

    const payload = buildNotificationWebPushPayload({
      id: 'notif-1',
      type: 'report_resolved',
      contentPreview: '你举报的动态（垃圾广告或刷屏）已处理',
      actor: {
        id: OFFICIAL_FEEDBACK_USER_ID,
        nickname: '官方反馈',
      },
    });
    assert.equal(payload.title, '举报处理结果通知');
    assert.ok(payload.body.includes('已处理'));
    assert.equal(payload.url, '/notifications');
  });
});
