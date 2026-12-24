import { Hono } from 'hono';
import { runInBackground } from '../lib/background';
import {
  buildNotificationsUnreadByTypeStatement,
  getNotificationPreferences,
  mapUnreadByTypeRows,
  NOTIFICATION_POST_CONTENT_PREVIEW_SQL,
  type NotificationPreferences,
  type NotificationRow,
  type NotificationType,
  serializeNotification,
  sumUnreadByType,
  type UnreadByTypeRow,
  upsertNotificationPreferences,
} from '../lib/notifications';
import { pushUserEvent } from '../lib/realtime';
import {
  buildNotificationMutedWordsFilter,
  buildNotificationThreadMuteFilter,
  buildNotificationVisibilityFilter,
} from '../lib/safety';
import type { AppEnv } from '../types';
import { getSessionUser, getSessionUserForNotifications } from './auth';
import { buildMessagesUnreadCountStatement } from './messages';

const VALID_TYPES = new Set([
  'all',
  'comment',
  'like',
  'follow',
  'follow_request',
  'mention',
  'repost',
  'quote',
]);

export const notificationRoutes = new Hono<AppEnv>();

notificationRoutes.get('/', async (c) => {
  const nowIso = new Date().toISOString();
  const { user, hasNotificationMutedWords, hasMutedThreads } =
    await getSessionUserForNotifications(c, nowIso);
  if (!user) {
    return c.json({ error: '请先登录' }, 401);
  }

  const rawType = c.req.query('type');
  const type = rawType === undefined ? 'all' : rawType;
  const limitRaw = c.req.query('limit');
  const offsetRaw = c.req.query('offset');

  const limit = limitRaw !== undefined ? Number(limitRaw) : 30;
  const offset = offsetRaw !== undefined ? Number(offsetRaw) : 0;

  if (
    !VALID_TYPES.has(type) ||
    limitRaw === '' ||
    offsetRaw === '' ||
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > 50 ||
    !Number.isInteger(offset) ||
    offset < 0
  ) {
    return c.json({ error: '通知查询参数无效' }, 400);
  }

  const safety = buildNotificationVisibilityFilter(
    'n.actor_id',
    user.id,
    nowIso,
  );
  const clauses = [...safety.clauses];
  const safetyParams = [...safety.params];
  if (hasMutedThreads) {
    const threadMute = buildNotificationThreadMuteFilter('n', 'p', user.id);
    clauses.push(...threadMute.clauses);
    safetyParams.push(...threadMute.params);
  }
  if (hasNotificationMutedWords) {
    const mutedWords = buildNotificationMutedWordsFilter(
      'n',
      'p',
      user.id,
      nowIso,
    );
    clauses.push(...mutedWords.clauses);
    safetyParams.push(...mutedWords.params);
  }
  const baseWhere =
    type === 'all' ? 'n.recipient_id = ?' : 'n.recipient_id = ? AND n.type = ?';
  const whereSql = `${baseWhere} AND ${clauses.join(' AND ')}`;
  const filterBindings =
    type === 'all'
      ? [user.id, ...safetyParams]
      : [user.id, type, ...safetyParams];
  const needsPostsJoin = hasNotificationMutedWords || hasMutedThreads;
  const countFromSql = needsPostsJoin
    ? 'FROM notifications n LEFT JOIN posts p ON p.id = n.post_id'
    : 'FROM notifications n';

  const countStmt = c.env.DB.prepare(
    `SELECT COUNT(*) AS total ${countFromSql} WHERE ${whereSql}`,
  ).bind(...filterBindings);
  const unreadStmt = buildNotificationsUnreadByTypeStatement(
    c.env.DB,
    user.id,
    {
      nowIso,
      hasMutedWordRules: hasNotificationMutedWords,
      hasMutedThreads,
    },
  );
  const isThreadMutedSql = hasMutedThreads
    ? `CASE WHEN p.id IS NOT NULL AND EXISTS (
              SELECT 1 FROM user_muted_threads umt_me
              WHERE umt_me.user_id = ?
                AND umt_me.root_post_id = COALESCE(p.thread_root_id, p.id)
            ) THEN 1 ELSE 0 END AS is_thread_muted`
    : '0 AS is_thread_muted';
  const rowsBindings = hasMutedThreads
    ? [user.id, ...filterBindings, limit, offset]
    : [...filterBindings, limit, offset];
  const rowsStmt = c.env.DB.prepare(
    `SELECT n.id, n.recipient_id, n.actor_id, n.type, n.post_id, n.comment_id,
            n.content_preview, n.is_read, n.created_at,
            u.nickname AS actor_nickname, u.avatar_seed AS actor_avatar_seed,
            COALESCE(up.avatar_url, '') AS actor_avatar_url,
            COALESCE(up.bio, '') AS actor_bio,
            CASE WHEN fr.requester_id IS NOT NULL THEN 1 ELSE 0 END AS follow_request_pending,
            CASE WHEN uf_req.follower_id IS NOT NULL THEN 1 ELSE 0 END AS follow_request_approved,
            p.id AS joined_post_id, ${NOTIFICATION_POST_CONTENT_PREVIEW_SQL}, p.image_url AS post_image_url,
            COALESCE(p.content_warning, '') AS post_content_warning,
            COALESCE(p.is_sensitive, 0) AS post_is_sensitive,
            p.thread_root_id AS post_thread_root_id,
            CASE WHEN p.thread_root_id IS NOT NULL THEN (SELECT COUNT(*) FROM posts pt_cnt WHERE pt_cnt.thread_root_id = p.thread_root_id) ELSE 1 END AS post_thread_count,
            ${isThreadMutedSql}
     FROM notifications n
     JOIN users u ON u.id = n.actor_id
     LEFT JOIN user_profiles up ON up.user_id = u.id
     LEFT JOIN posts p ON p.id = n.post_id
     LEFT JOIN follow_requests fr ON n.type = 'follow_request' AND fr.target_id = n.recipient_id AND fr.requester_id = n.actor_id
     LEFT JOIN user_follows uf_req ON n.type = 'follow_request' AND uf_req.following_id = n.recipient_id AND uf_req.follower_id = n.actor_id
     WHERE ${whereSql}
     ORDER BY n.created_at DESC
     LIMIT ? OFFSET ?`,
  ).bind(...rowsBindings);

  const [countRes, unreadRes, rowsRes] = await c.env.DB.batch([
    countStmt,
    unreadStmt,
    rowsStmt,
  ]);

  const countRow = countRes.results?.[0] as { total: number } | undefined;
  const unreadByType = mapUnreadByTypeRows(
    unreadRes.results as UnreadByTypeRow[] | undefined,
  );
  const rows = (rowsRes.results ?? []) as NotificationRow[];

  return c.json({
    notifications: rows.map(serializeNotification),
    total: Number(countRow?.total ?? 0),
    unreadCount: sumUnreadByType(unreadByType),
    unreadByType,
  });
});

notificationRoutes.get('/unread-count', async (c) => {
  const nowIso = new Date().toISOString();
  const { user, hasNotificationMutedWords, hasMutedThreads } =
    await getSessionUserForNotifications(c, nowIso);
  if (!user) {
    return c.json({ error: '请先登录' }, 401);
  }

  const [unreadRes, messagesRes] = await c.env.DB.batch([
    buildNotificationsUnreadByTypeStatement(c.env.DB, user.id, {
      nowIso,
      hasMutedWordRules: hasNotificationMutedWords,
      hasMutedThreads,
    }),
    buildMessagesUnreadCountStatement(c.env.DB, user.id),
  ]);

  const unreadByType = mapUnreadByTypeRows(
    unreadRes.results as UnreadByTypeRow[] | undefined,
  );
  const messagesRow = messagesRes.results?.[0] as { cnt: number } | undefined;
  const messagesUnread = Number(messagesRow?.cnt ?? 0);
  const notificationsUnread = sumUnreadByType(unreadByType);
  return c.json({
    notificationsUnread,
    unreadByType,
    messagesUnread,
    totalUnread: notificationsUnread + messagesUnread,
  });
});

notificationRoutes.post('/read', async (c) => {
  const nowIso = new Date().toISOString();
  const { user, hasNotificationMutedWords, hasMutedThreads } =
    await getSessionUserForNotifications(c, nowIso);
  if (!user) {
    return c.json({ error: '请先登录' }, 401);
  }

  const body = await c.req
    .json<{ all?: unknown; ids?: unknown; type?: unknown }>()
    .catch(() => null);
  if (!body || typeof body !== 'object') {
    return c.json({ error: '请求格式错误' }, 400);
  }

  const unreadStmt = buildNotificationsUnreadByTypeStatement(
    c.env.DB,
    user.id,
    {
      nowIso,
      hasMutedWordRules: hasNotificationMutedWords,
      hasMutedThreads,
    },
  );

  if (body.type !== undefined) {
    if (typeof body.type !== 'string' || !VALID_TYPES.has(body.type)) {
      return c.json({ error: '通知分类参数无效' }, 400);
    }

    const updateStmt =
      body.type === 'all'
        ? c.env.DB.prepare(
            'UPDATE notifications SET is_read = 1 WHERE recipient_id = ? AND is_read = 0',
          ).bind(user.id)
        : c.env.DB.prepare(
            'UPDATE notifications SET is_read = 1 WHERE recipient_id = ? AND type = ? AND is_read = 0',
          ).bind(user.id, body.type);

    const [, unreadRes] = await c.env.DB.batch([updateStmt, unreadStmt]);
    const unreadByType = mapUnreadByTypeRows(
      unreadRes.results as UnreadByTypeRow[] | undefined,
    );
    const unreadCount = sumUnreadByType(unreadByType);
    const readType = body.type;
    runInBackground(
      c,
      () =>
        pushUserEvent(c.env, user.id, {
          type: 'notification:read',
          unreadCount,
          unreadByType,
          ...(readType === 'all'
            ? { all: true }
            : { category: readType as NotificationType }),
        }),
      'notifications-read-by-type-push',
    );

    return c.json({ ok: true, unreadCount, unreadByType });
  }

  if (body.all === true) {
    const updateStmt = c.env.DB.prepare(
      'UPDATE notifications SET is_read = 1 WHERE recipient_id = ? AND is_read = 0',
    ).bind(user.id);

    const [, unreadRes] = await c.env.DB.batch([updateStmt, unreadStmt]);
    const unreadByType = mapUnreadByTypeRows(
      unreadRes.results as UnreadByTypeRow[] | undefined,
    );
    const unreadCount = sumUnreadByType(unreadByType);
    runInBackground(
      c,
      () =>
        pushUserEvent(c.env, user.id, {
          type: 'notification:read',
          unreadCount,
          unreadByType,
          all: true,
        }),
      'notifications-read-all-push',
    );

    return c.json({ ok: true, unreadCount, unreadByType });
  }

  if (
    !Array.isArray(body.ids) ||
    body.ids.length < 1 ||
    body.ids.length > 100
  ) {
    return c.json(
      { error: '请指定要标记已读的通知 ID、分类或设置 all: true' },
      400,
    );
  }

  const cleanIds: string[] = [];
  for (const item of body.ids) {
    if (typeof item !== 'string' || !item.trim()) {
      return c.json({ error: '通知 ID 格式无效' }, 400);
    }
    cleanIds.push(item.trim());
  }
  const uniqueIds = Array.from(new Set(cleanIds));
  const placeholders = uniqueIds.map(() => '?').join(', ');

  const updateStmt = c.env.DB.prepare(
    `UPDATE notifications
     SET is_read = 1
     WHERE recipient_id = ? AND is_read = 0 AND id IN (${placeholders})`,
  ).bind(user.id, ...uniqueIds);

  const [, unreadRes] = await c.env.DB.batch([updateStmt, unreadStmt]);
  const unreadByType = mapUnreadByTypeRows(
    unreadRes.results as UnreadByTypeRow[] | undefined,
  );
  const unreadCount = sumUnreadByType(unreadByType);
  runInBackground(
    c,
    () =>
      pushUserEvent(c.env, user.id, {
        type: 'notification:read',
        unreadCount,
        unreadByType,
        ids: uniqueIds,
      }),
    'notifications-read-ids-push',
  );

  return c.json({ ok: true, unreadCount, unreadByType });
});

notificationRoutes.get('/preferences', async (c) => {
  const user = await getSessionUser(c);
  if (!user) {
    return c.json({ error: '请先登录' }, 401);
  }

  const preferences = await getNotificationPreferences(c.env.DB, user.id);
  return c.json({ preferences });
});

notificationRoutes.put('/preferences', async (c) => {
  const user = await getSessionUser(c);
  if (!user) {
    return c.json({ error: '请先登录' }, 401);
  }

  const body = await c.req.json<Record<string, unknown>>().catch(() => null);
  if (
    !body ||
    typeof body !== 'object' ||
    Array.isArray(body) ||
    typeof body.like !== 'boolean' ||
    typeof body.comment !== 'boolean' ||
    typeof body.mention !== 'boolean' ||
    typeof body.repost !== 'boolean' ||
    typeof body.quote !== 'boolean' ||
    typeof body.follow !== 'boolean' ||
    typeof body.onlyFromFollowing !== 'boolean'
  ) {
    return c.json({ error: '通知偏好参数无效' }, 400);
  }

  const nextPreferences: NotificationPreferences = {
    like: body.like,
    comment: body.comment,
    mention: body.mention,
    repost: body.repost,
    quote: body.quote,
    follow: body.follow,
    onlyFromFollowing: body.onlyFromFollowing,
  };

  const preferences = await upsertNotificationPreferences(
    c.env.DB,
    user.id,
    nextPreferences,
  );
  return c.json({ ok: true, preferences });
});
