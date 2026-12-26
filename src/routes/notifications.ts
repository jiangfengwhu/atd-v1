import { type Context, Hono } from 'hono';
import {
  DEFAULT_PUSH_ALERTS,
  normalizePushAlerts,
  validatePushAlertsPatch,
} from '../../shared/web-push';
import { runInBackground } from '../lib/background';
import {
  accumulateGroupedNotificationRows,
  buildGroupedNotificationsStage1WindowQuery,
  buildNotificationsFilteredCountStatement,
  buildNotificationsUnreadByTypeStatement,
  buildSerializedNotificationStatement,
  computeGroupedNotificationsWindowSize,
  createGroupedNotificationAccumulator,
  FOLLOW_REQUEST_APPROVED_PREVIEW,
  GROUPED_NOTIFICATIONS_MAX_SCAN_WINDOWS,
  type GroupedNotificationScanCursor,
  type GroupedNotificationStage1Row,
  getNotificationPreferences,
  hydrateGroupedNotificationPage,
  isValidNotificationFilterAction,
  mapUnreadByTypeRows,
  NOTIFICATION_POST_CONTENT_PREVIEW_SQL,
  type NotificationFilterAction,
  type NotificationPreferences,
  type NotificationRow,
  type NotificationType,
  type ParsedNotificationGroupKey,
  parseNotificationGroupKey,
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
import {
  getVapidConfig,
  type PushSubscriptionRow,
  serializePushSubscriptionRow,
  validatePushEndpoint,
  validatePushKeys,
} from '../lib/web-push';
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
  'new_post',
  'poll',
  'post_edit',
  'report_resolved',
]);

const VALID_QUERY_TYPES = new Set([...VALID_TYPES, 'filtered']);

function buildGroupWhereClause(
  parsed: ParsedNotificationGroupKey,
  tableAlias = '',
): { clause: string; params: string[] } {
  const col = (name: string) => (tableAlias ? `${tableAlias}.${name}` : name);
  if (parsed.kind === 'post') {
    return {
      clause: `${col('type')} = ? AND ${col('post_id')} = ?`,
      params: [parsed.type, parsed.postId],
    };
  }
  if (parsed.kind === 'follow_window') {
    return {
      clause: `${col('type')} = 'follow' AND ${col('content_preview')} != ? AND ${col('created_at')} >= ? AND ${col('created_at')} < ?`,
      params: [
        FOLLOW_REQUEST_APPROVED_PREVIEW,
        parsed.windowStart,
        parsed.windowEnd,
      ],
    };
  }
  return {
    clause: `${col('id')} = ?`,
    params: [parsed.notificationId],
  };
}

function parseGroupedParam(raw: string | undefined): boolean | null {
  if (raw === undefined || raw === 'true' || raw === '1') return true;
  if (raw === 'false' || raw === '0') return false;
  return null;
}

type NotificationSessionAuth =
  | ({ ok: true; nowIso: string } & Omit<
      Awaited<ReturnType<typeof getSessionUserForNotifications>>,
      'user'
    > & {
        user: NonNullable<
          Awaited<ReturnType<typeof getSessionUserForNotifications>>['user']
        >;
      })
  | { ok: false; response: Response };

async function requireNotificationSession(
  c: Context<AppEnv>,
): Promise<NotificationSessionAuth> {
  const nowIso = new Date().toISOString();
  const {
    user,
    hasNotificationMutedWords,
    hasMutedThreads,
    moderationListGate,
  } = await getSessionUserForNotifications(c, nowIso);
  if (!user) {
    return { ok: false, response: c.json({ error: '请先登录' }, 401) };
  }
  return {
    ok: true,
    nowIso,
    user,
    hasNotificationMutedWords,
    hasMutedThreads,
    moderationListGate,
  };
}

type NotificationReadPushExtra = {
  ids?: string[];
  groupKey?: string;
  all?: boolean;
  category?: NotificationType;
};

async function executeMarkReadAndRespond(
  c: Context<AppEnv>,
  params: {
    userId: string;
    updateStmt: D1PreparedStatement;
    unreadStmt: D1PreparedStatement;
    pushExtra: NotificationReadPushExtra;
    backgroundTaskLabel: string;
  },
) {
  const [, unreadRes] = await c.env.DB.batch([
    params.updateStmt,
    params.unreadStmt,
  ]);
  const unreadByType = mapUnreadByTypeRows(
    unreadRes.results as UnreadByTypeRow[] | undefined,
  );
  const unreadCount = sumUnreadByType(unreadByType);
  runInBackground(
    c,
    () =>
      pushUserEvent(c.env, params.userId, {
        type: 'notification:read',
        unreadCount,
        unreadByType,
        ...params.pushExtra,
      }),
    params.backgroundTaskLabel,
  );

  return c.json({ ok: true, unreadCount, unreadByType });
}

export const notificationRoutes = new Hono<AppEnv>();

notificationRoutes.get('/', async (c) => {
  const session = await requireNotificationSession(c);
  if (!session.ok) return session.response;
  const {
    nowIso,
    user,
    hasNotificationMutedWords,
    hasMutedThreads,
    moderationListGate,
  } = session;

  const rawType = c.req.query('type');
  const type = rawType === undefined ? 'all' : rawType;
  const limitRaw = c.req.query('limit');
  const offsetRaw = c.req.query('offset');
  const grouped = parseGroupedParam(c.req.query('grouped'));

  const limit = limitRaw !== undefined ? Number(limitRaw) : 30;
  const offset = offsetRaw !== undefined ? Number(offsetRaw) : 0;

  if (
    !VALID_QUERY_TYPES.has(type) ||
    grouped === null ||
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

  const isFilteredQuery = type === 'filtered';
  const useGrouped = grouped && !isFilteredQuery;

  const safety = buildNotificationVisibilityFilter(
    'n.actor_id',
    user.id,
    nowIso,
    moderationListGate,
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
  const baseWhere = isFilteredQuery
    ? 'n.recipient_id = ? AND n.filtered_reason IS NOT NULL'
    : type === 'all'
      ? 'n.recipient_id = ? AND n.filtered_reason IS NULL'
      : 'n.recipient_id = ? AND n.type = ? AND n.filtered_reason IS NULL';
  const whereSql = `${baseWhere} AND ${clauses.join(' AND ')}`;
  const filterBindings =
    isFilteredQuery || type === 'all'
      ? [user.id, ...safetyParams]
      : [user.id, type, ...safetyParams];
  const needsPostsJoin = hasNotificationMutedWords || hasMutedThreads;
  const countFromSql = needsPostsJoin
    ? 'FROM notifications n LEFT JOIN posts p ON p.id = n.post_id'
    : 'FROM notifications n';

  const unreadStmt = buildNotificationsUnreadByTypeStatement(
    c.env.DB,
    user.id,
    {
      nowIso,
      hasMutedWordRules: hasNotificationMutedWords,
      hasMutedThreads,
      moderationListGate,
    },
  );
  const filteredCountStmt = buildNotificationsFilteredCountStatement(
    c.env.DB,
    user.id,
    {
      nowIso,
      hasMutedWordRules: hasNotificationMutedWords,
      hasMutedThreads,
      moderationListGate,
    },
  );
  const isThreadMutedSql = hasMutedThreads
    ? `CASE WHEN p.id IS NOT NULL AND EXISTS (
              SELECT 1 FROM user_muted_threads umt_me
              WHERE umt_me.user_id = ?
                AND umt_me.root_post_id = COALESCE(p.thread_root_id, p.id)
            ) THEN 1 ELSE 0 END AS is_thread_muted`
    : '0 AS is_thread_muted';

  if (!useGrouped) {
    const countStmt = c.env.DB.prepare(
      `SELECT COUNT(*) AS total ${countFromSql} WHERE ${whereSql}`,
    ).bind(...filterBindings);
    const rowsBindings = hasMutedThreads
      ? [user.id, ...filterBindings, limit, offset]
      : [...filterBindings, limit, offset];
    const rowsStmt = c.env.DB.prepare(
      `SELECT n.id, n.recipient_id, n.actor_id, n.type, n.post_id, n.comment_id,
              n.content_preview, n.is_read, n.created_at, n.filtered_reason,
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

    const batchStmts = isFilteredQuery
      ? [countStmt, unreadStmt, rowsStmt]
      : [countStmt, unreadStmt, rowsStmt, filteredCountStmt];
    const batchResults = await c.env.DB.batch(batchStmts);
    const countRes = batchResults[0];
    const unreadRes = batchResults[1];
    const rowsRes = batchResults[2];
    const filteredCountRes = isFilteredQuery ? undefined : batchResults[3];

    const countRow = countRes.results?.[0] as { total: number } | undefined;
    const total = Number(countRow?.total ?? 0);
    const unreadByType = mapUnreadByTypeRows(
      unreadRes.results as UnreadByTypeRow[] | undefined,
    );
    const filteredCount = isFilteredQuery
      ? total
      : Number(
          (filteredCountRes?.results?.[0] as { cnt?: number } | undefined)
            ?.cnt ?? 0,
        );
    const rows = (rowsRes.results ?? []) as NotificationRow[];

    return c.json({
      notifications: rows.map(serializeNotification),
      total,
      unreadCount: sumUnreadByType(unreadByType),
      unreadByType,
      filteredCount,
    });
  }

  const targetGroupCount = offset + limit + 1;
  const firstWindowLimit = computeGroupedNotificationsWindowSize(
    targetGroupCount,
    0,
  );
  const firstWindowQuery = buildGroupedNotificationsStage1WindowQuery({
    fromSql: countFromSql,
    whereSql,
    filterBindings,
    windowLimit: firstWindowLimit,
    cursor: null,
  });
  const firstWindowStmt = c.env.DB.prepare(firstWindowQuery.sql).bind(
    ...firstWindowQuery.params,
  );

  const [unreadRes, filteredCountRes, firstWindowRes] = await c.env.DB.batch([
    unreadStmt,
    filteredCountStmt,
    firstWindowStmt,
  ]);

  const unreadByType = mapUnreadByTypeRows(
    unreadRes.results as UnreadByTypeRow[] | undefined,
  );
  const filteredCount = Number(
    (filteredCountRes.results?.[0] as { cnt?: number } | undefined)?.cnt ?? 0,
  );

  const accumulator = createGroupedNotificationAccumulator();
  let windowRows = (firstWindowRes.results ??
    []) as GroupedNotificationStage1Row[];
  accumulateGroupedNotificationRows(accumulator, windowRows);

  let scanExhausted = windowRows.length < firstWindowLimit;
  let scanCursor: GroupedNotificationScanCursor | null =
    windowRows.length > 0
      ? {
          createdAt: windowRows[windowRows.length - 1].created_at,
          id: windowRows[windowRows.length - 1].id,
        }
      : null;

  for (
    let windowIndex = 1;
    !scanExhausted &&
    accumulator.orderedGroups.length < targetGroupCount &&
    windowIndex < GROUPED_NOTIFICATIONS_MAX_SCAN_WINDOWS &&
    scanCursor !== null;
    windowIndex += 1
  ) {
    const nextWindowLimit = computeGroupedNotificationsWindowSize(
      targetGroupCount,
      windowIndex,
    );
    const nextWindowQuery = buildGroupedNotificationsStage1WindowQuery({
      fromSql: countFromSql,
      whereSql,
      filterBindings,
      windowLimit: nextWindowLimit,
      cursor: scanCursor,
    });
    const nextWindowRes = await c.env.DB.prepare(nextWindowQuery.sql)
      .bind(...nextWindowQuery.params)
      .all<GroupedNotificationStage1Row>();
    windowRows = nextWindowRes.results ?? [];
    accumulateGroupedNotificationRows(accumulator, windowRows);

    if (windowRows.length < nextWindowLimit) {
      scanExhausted = true;
    } else {
      const lastRow = windowRows[windowRows.length - 1];
      scanCursor = lastRow
        ? { createdAt: lastRow.created_at, id: lastRow.id }
        : null;
    }
  }

  const pageGroups = accumulator.orderedGroups.slice(offset, offset + limit);
  const notifications = await hydrateGroupedNotificationPage({
    db: c.env.DB,
    userId: user.id,
    pageGroups,
    scanExhausted,
    scanCursor,
    countFromSql,
    safetyClausesSql: clauses.join(' AND '),
    safetyParams,
    hasMutedThreads,
  });

  const discoveredTotal = accumulator.orderedGroups.length;
  const hasMore =
    discoveredTotal > offset + pageGroups.length ||
    (!scanExhausted && pageGroups.length > 0);
  const total = scanExhausted
    ? discoveredTotal
    : Math.max(
        discoveredTotal,
        offset + notifications.length + (hasMore ? 1 : 0),
      );

  return c.json({
    notifications,
    total,
    unreadCount: sumUnreadByType(unreadByType),
    unreadByType,
    filteredCount,
  });
});

notificationRoutes.get('/groups/:groupKey/actors', async (c) => {
  const session = await requireNotificationSession(c);
  if (!session.ok) return session.response;
  const {
    nowIso,
    user,
    hasNotificationMutedWords,
    hasMutedThreads,
    moderationListGate,
  } = session;

  const rawGroupKey = c.req.param('groupKey');
  const parsedGroup = parseNotificationGroupKey(rawGroupKey);
  if (!parsedGroup) {
    return c.json({ error: '通知分组参数无效' }, 400);
  }

  const limitRaw = c.req.query('limit');
  const offsetRaw = c.req.query('offset');
  const limit = limitRaw !== undefined ? Number(limitRaw) : 20;
  const offset = offsetRaw !== undefined ? Number(offsetRaw) : 0;

  if (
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
    moderationListGate,
  );
  const groupWhere = buildGroupWhereClause(parsedGroup, 'n');
  const clauses = [groupWhere.clause, ...safety.clauses];
  const params: (string | number)[] = [
    user.id,
    ...groupWhere.params,
    ...safety.params,
  ];

  if (hasMutedThreads) {
    const threadMute = buildNotificationThreadMuteFilter('n', 'p', user.id);
    clauses.push(...threadMute.clauses);
    params.push(...threadMute.params);
  }
  if (hasNotificationMutedWords) {
    const mutedWords = buildNotificationMutedWordsFilter(
      'n',
      'p',
      user.id,
      nowIso,
    );
    clauses.push(...mutedWords.clauses);
    params.push(...mutedWords.params);
  }

  const needsPostsJoin = hasNotificationMutedWords || hasMutedThreads;
  const fromSql = needsPostsJoin
    ? 'FROM notifications n LEFT JOIN posts p ON p.id = n.post_id'
    : 'FROM notifications n';
  const whereSql = `n.recipient_id = ? AND n.filtered_reason IS NULL AND ${clauses.join(' AND ')}`;

  const countStmt = c.env.DB.prepare(
    `SELECT COUNT(DISTINCT n.actor_id) AS total ${fromSql} WHERE ${whereSql}`,
  ).bind(...params);

  const actorsStmt = c.env.DB.prepare(
    `SELECT
       n.actor_id AS id,
       u.nickname,
       u.avatar_seed,
       COALESCE(up.avatar_url, '') AS avatar_url,
       COALESCE(up.bio, '') AS bio,
       MAX(n.created_at) AS latest_created_at
     ${fromSql}
     JOIN users u ON u.id = n.actor_id
     LEFT JOIN user_profiles up ON up.user_id = u.id
     WHERE ${whereSql}
     GROUP BY n.actor_id, u.nickname, u.avatar_seed, up.avatar_url, up.bio
     ORDER BY latest_created_at DESC, n.actor_id ASC
     LIMIT ? OFFSET ?`,
  ).bind(...params, limit, offset);

  const [countRes, actorsRes] = await c.env.DB.batch([countStmt, actorsStmt]);
  const total = Number(
    (countRes.results?.[0] as { total?: number } | undefined)?.total ?? 0,
  );
  const rows = (actorsRes.results ?? []) as Array<{
    id: string;
    nickname: string;
    avatar_seed: string;
    avatar_url: string;
    bio: string;
    latest_created_at: string;
  }>;

  const actors = rows.map((r) => ({
    id: r.id,
    nickname: r.nickname,
    avatarSeed: r.avatar_seed,
    avatarUrl: r.avatar_url ?? '',
    ...(r.bio ? { bio: r.bio } : {}),
    latestCreatedAt: r.latest_created_at,
  }));

  return c.json({
    groupKey: rawGroupKey,
    actors,
    total,
    hasMore: offset + actors.length < total,
  });
});

notificationRoutes.get('/unread-count', async (c) => {
  const session = await requireNotificationSession(c);
  if (!session.ok) return session.response;
  const {
    nowIso,
    user,
    hasNotificationMutedWords,
    hasMutedThreads,
    moderationListGate,
  } = session;

  const [unreadRes, messagesRes, filteredCountRes] = await c.env.DB.batch([
    buildNotificationsUnreadByTypeStatement(c.env.DB, user.id, {
      nowIso,
      hasMutedWordRules: hasNotificationMutedWords,
      hasMutedThreads,
      moderationListGate,
    }),
    buildMessagesUnreadCountStatement(c.env.DB, user.id),
    buildNotificationsFilteredCountStatement(c.env.DB, user.id, {
      nowIso,
      hasMutedWordRules: hasNotificationMutedWords,
      hasMutedThreads,
      moderationListGate,
    }),
  ]);

  const unreadByType = mapUnreadByTypeRows(
    unreadRes.results as UnreadByTypeRow[] | undefined,
  );
  const messagesRow = messagesRes.results?.[0] as { cnt: number } | undefined;
  const messagesUnread = Number(messagesRow?.cnt ?? 0);
  const notificationsUnread = sumUnreadByType(unreadByType);
  const filteredCount = Number(
    (filteredCountRes.results?.[0] as { cnt?: number } | undefined)?.cnt ?? 0,
  );
  return c.json({
    notificationsUnread,
    unreadByType,
    filteredCount,
    messagesUnread,
    totalUnread: notificationsUnread + messagesUnread,
  });
});

notificationRoutes.post('/read', async (c) => {
  const session = await requireNotificationSession(c);
  if (!session.ok) return session.response;
  const {
    nowIso,
    user,
    hasNotificationMutedWords,
    hasMutedThreads,
    moderationListGate,
  } = session;

  const body = await c.req
    .json<{
      all?: unknown;
      ids?: unknown;
      type?: unknown;
      groupKey?: unknown;
      postId?: unknown;
      windowStart?: unknown;
    }>()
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
      moderationListGate,
    },
  );

  // Support group-level mark-as-read via `groupKey` or `{ type, postId, windowStart }`
  let resolvedGroupKey: string | null = null;
  if (body.groupKey !== undefined) {
    if (typeof body.groupKey !== 'string') {
      return c.json({ error: '通知分组参数无效' }, 400);
    }
    resolvedGroupKey = body.groupKey.trim();
  } else if (
    body.type !== undefined &&
    (body.postId !== undefined || body.windowStart !== undefined)
  ) {
    if (
      (body.type === 'like' ||
        body.type === 'repost' ||
        body.type === 'quote') &&
      typeof body.postId === 'string' &&
      body.postId.trim()
    ) {
      resolvedGroupKey = `${body.type}:${body.postId.trim()}`;
    } else if (
      body.type === 'follow' &&
      typeof body.windowStart === 'string' &&
      body.windowStart.trim().length >= 10
    ) {
      resolvedGroupKey = `follow:${body.windowStart.trim().slice(0, 10)}`;
    } else {
      return c.json({ error: '通知分组参数无效' }, 400);
    }
  }

  if (resolvedGroupKey !== null) {
    const parsedGroup = parseNotificationGroupKey(resolvedGroupKey);
    if (!parsedGroup) {
      return c.json({ error: '通知分组参数无效' }, 400);
    }

    const groupWhere = buildGroupWhereClause(parsedGroup);
    const updateStmt = c.env.DB.prepare(
      `UPDATE notifications
       SET is_read = 1
       WHERE recipient_id = ? AND is_read = 0 AND filtered_reason IS NULL AND ${groupWhere.clause}`,
    ).bind(user.id, ...groupWhere.params);

    return executeMarkReadAndRespond(c, {
      userId: user.id,
      updateStmt,
      unreadStmt,
      pushExtra: {
        groupKey: resolvedGroupKey,
        ...(parsedGroup.kind === 'single'
          ? { ids: [parsedGroup.notificationId] }
          : {}),
      },
      backgroundTaskLabel: 'notifications-read-group-push',
    });
  }

  if (body.type !== undefined) {
    if (typeof body.type !== 'string' || !VALID_TYPES.has(body.type)) {
      return c.json({ error: '通知分类参数无效' }, 400);
    }

    const updateStmt =
      body.type === 'all'
        ? c.env.DB.prepare(
            'UPDATE notifications SET is_read = 1 WHERE recipient_id = ? AND is_read = 0 AND filtered_reason IS NULL',
          ).bind(user.id)
        : c.env.DB.prepare(
            'UPDATE notifications SET is_read = 1 WHERE recipient_id = ? AND type = ? AND is_read = 0 AND filtered_reason IS NULL',
          ).bind(user.id, body.type);

    return executeMarkReadAndRespond(c, {
      userId: user.id,
      updateStmt,
      unreadStmt,
      pushExtra:
        body.type === 'all'
          ? { all: true }
          : { category: body.type as NotificationType },
      backgroundTaskLabel: 'notifications-read-by-type-push',
    });
  }

  if (body.all === true) {
    const updateStmt = c.env.DB.prepare(
      'UPDATE notifications SET is_read = 1 WHERE recipient_id = ? AND is_read = 0 AND filtered_reason IS NULL',
    ).bind(user.id);

    return executeMarkReadAndRespond(c, {
      userId: user.id,
      updateStmt,
      unreadStmt,
      pushExtra: { all: true },
      backgroundTaskLabel: 'notifications-read-all-push',
    });
  }

  if (
    !Array.isArray(body.ids) ||
    body.ids.length < 1 ||
    body.ids.length > 100
  ) {
    return c.json(
      { error: '请指定要标记已读的通知 ID、分组、分类或设置 all: true' },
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
     WHERE recipient_id = ? AND is_read = 0 AND filtered_reason IS NULL AND id IN (${placeholders})`,
  ).bind(user.id, ...uniqueIds);

  return executeMarkReadAndRespond(c, {
    userId: user.id,
    updateStmt,
    unreadStmt,
    pushExtra: { ids: uniqueIds },
    backgroundTaskLabel: 'notifications-read-ids-push',
  });
});

notificationRoutes.post('/:id/approve', async (c) => {
  const session = await requireNotificationSession(c);
  if (!session.ok) return session.response;
  const {
    nowIso,
    user,
    hasNotificationMutedWords,
    hasMutedThreads,
    moderationListGate,
  } = session;

  const notificationId = c.req.param('id')?.trim();
  if (!notificationId) {
    return c.json({ error: '通知 ID 无效' }, 400);
  }

  const updateRes = await c.env.DB.prepare(
    `UPDATE notifications
     SET filtered_reason = NULL
     WHERE id = ? AND recipient_id = ? AND filtered_reason IS NOT NULL`,
  )
    .bind(notificationId, user.id)
    .run();

  const changed = Number(updateRes.meta.changes ?? 0);
  if (changed === 0) {
    const existing = await c.env.DB.prepare(
      'SELECT id FROM notifications WHERE id = ? AND recipient_id = ? LIMIT 1',
    )
      .bind(notificationId, user.id)
      .first<{ id: string }>();
    if (!existing) {
      return c.json({ error: '已过滤通知不存在或已处理' }, 404);
    }
  }

  const [notifRes, unreadRes, filteredCountRes] = await c.env.DB.batch([
    buildSerializedNotificationStatement(c.env.DB, notificationId),
    buildNotificationsUnreadByTypeStatement(c.env.DB, user.id, {
      nowIso,
      hasMutedWordRules: hasNotificationMutedWords,
      hasMutedThreads,
      moderationListGate,
    }),
    buildNotificationsFilteredCountStatement(c.env.DB, user.id, {
      nowIso,
      hasMutedWordRules: hasNotificationMutedWords,
      hasMutedThreads,
      moderationListGate,
    }),
  ]);

  const notifRow = notifRes.results?.[0] as NotificationRow | undefined;
  const notification = notifRow ? serializeNotification(notifRow) : null;
  const unreadByType = mapUnreadByTypeRows(
    unreadRes.results as UnreadByTypeRow[] | undefined,
  );
  const unreadCount = sumUnreadByType(unreadByType);
  const filteredCount = Number(
    (filteredCountRes.results?.[0] as { cnt?: number } | undefined)?.cnt ?? 0,
  );

  if (changed > 0 && notification) {
    runInBackground(
      c,
      () =>
        pushUserEvent(c.env, user.id, {
          type: 'notification:new',
          notification,
          unreadCount,
          unreadByType,
        }),
      'notifications-approve-filtered-push',
    );
  }

  return c.json({
    ok: true,
    id: notificationId,
    alreadyApproved: changed === 0,
    notification,
    unreadCount,
    unreadByType,
    filteredCount,
  });
});

notificationRoutes.delete('/filtered/:id', async (c) => {
  const session = await requireNotificationSession(c);
  if (!session.ok) return session.response;
  const {
    nowIso,
    user,
    hasNotificationMutedWords,
    hasMutedThreads,
    moderationListGate,
  } = session;

  const notificationId = c.req.param('id')?.trim();
  if (!notificationId) {
    return c.json({ error: '通知 ID 无效' }, 400);
  }

  const deleteRes = await c.env.DB.prepare(
    `DELETE FROM notifications
     WHERE id = ? AND recipient_id = ? AND filtered_reason IS NOT NULL`,
  )
    .bind(notificationId, user.id)
    .run();

  if (!deleteRes.meta.changes || deleteRes.meta.changes === 0) {
    return c.json({ error: '已过滤通知不存在或已处理' }, 404);
  }

  const filteredCountRes = await buildNotificationsFilteredCountStatement(
    c.env.DB,
    user.id,
    {
      nowIso,
      hasMutedWordRules: hasNotificationMutedWords,
      hasMutedThreads,
      moderationListGate,
    },
  ).first<{ cnt?: number }>();

  return c.json({
    ok: true,
    id: notificationId,
    filteredCount: Number(filteredCountRes?.cnt ?? 0),
  });
});

notificationRoutes.delete('/filtered', async (c) => {
  const user = await getSessionUser(c);
  if (!user) {
    return c.json({ error: '请先登录' }, 401);
  }

  const deleteRes = await c.env.DB.prepare(
    `DELETE FROM notifications
     WHERE recipient_id = ? AND filtered_reason IS NOT NULL`,
  )
    .bind(user.id)
    .run();

  return c.json({
    ok: true,
    deletedCount: Number(deleteRes.meta.changes ?? 0),
    filteredCount: 0,
  });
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
    typeof body.follow !== 'boolean'
  ) {
    return c.json({ error: '通知偏好参数无效' }, 400);
  }

  const hasNewPolicyFields =
    body.forNotFollowing !== undefined ||
    body.forNotFollowers !== undefined ||
    body.forNewAccounts !== undefined ||
    body.forNoAvatar !== undefined;

  let forNotFollowing: NotificationFilterAction;
  let forNotFollowers: NotificationFilterAction;
  let forNewAccounts: NotificationFilterAction;
  let forNoAvatar: NotificationFilterAction;

  if (hasNewPolicyFields) {
    if (
      !isValidNotificationFilterAction(body.forNotFollowing) ||
      !isValidNotificationFilterAction(body.forNotFollowers) ||
      !isValidNotificationFilterAction(body.forNewAccounts) ||
      !isValidNotificationFilterAction(body.forNoAvatar)
    ) {
      return c.json({ error: '通知过滤策略参数无效' }, 400);
    }
    if (
      body.onlyFromFollowing !== undefined &&
      typeof body.onlyFromFollowing !== 'boolean'
    ) {
      return c.json({ error: '通知偏好参数无效' }, 400);
    }
    forNotFollowing = body.forNotFollowing;
    forNotFollowers = body.forNotFollowers;
    forNewAccounts = body.forNewAccounts;
    forNoAvatar = body.forNoAvatar;
  } else {
    if (typeof body.onlyFromFollowing !== 'boolean') {
      return c.json({ error: '通知偏好参数无效' }, 400);
    }
    forNotFollowing = body.onlyFromFollowing ? 'drop' : 'accept';
    forNotFollowers = 'accept';
    forNewAccounts = 'accept';
    forNoAvatar = 'accept';
  }

  if (body.newPost !== undefined && typeof body.newPost !== 'boolean') {
    return c.json({ error: '通知偏好参数无效' }, 400);
  }
  if (body.poll !== undefined && typeof body.poll !== 'boolean') {
    return c.json({ error: '通知偏好参数无效' }, 400);
  }
  if (body.postEdit !== undefined && typeof body.postEdit !== 'boolean') {
    return c.json({ error: '通知偏好参数无效' }, 400);
  }

  let existingPrefs: NotificationPreferences | null = null;
  if (
    typeof body.newPost !== 'boolean' ||
    typeof body.poll !== 'boolean' ||
    typeof body.postEdit !== 'boolean'
  ) {
    existingPrefs = await getNotificationPreferences(c.env.DB, user.id);
  }

  const newPost =
    typeof body.newPost === 'boolean'
      ? body.newPost
      : (existingPrefs?.newPost ?? true);
  const poll =
    typeof body.poll === 'boolean' ? body.poll : (existingPrefs?.poll ?? true);
  const postEdit =
    typeof body.postEdit === 'boolean'
      ? body.postEdit
      : (existingPrefs?.postEdit ?? true);

  const nextPreferences: NotificationPreferences = {
    like: body.like,
    comment: body.comment,
    mention: body.mention,
    repost: body.repost,
    quote: body.quote,
    follow: body.follow,
    newPost,
    poll,
    postEdit,
    onlyFromFollowing: forNotFollowing === 'drop',
    forNotFollowing,
    forNotFollowers,
    forNewAccounts,
    forNoAvatar,
  };

  const preferences = await upsertNotificationPreferences(
    c.env.DB,
    user.id,
    nextPreferences,
  );
  return c.json({ ok: true, preferences });
});

notificationRoutes.get('/push-subscription', async (c) => {
  const user = await getSessionUser(c);
  if (!user) {
    return c.json({ error: '请先登录' }, 401);
  }

  const vapid = getVapidConfig(c.env);
  if (!vapid) {
    return c.json({
      supported: false,
      vapidPublicKey: null,
      subscription: null,
      subscriptionCount: 0,
      defaultAlerts: DEFAULT_PUSH_ALERTS,
    });
  }

  const endpointParam = c.req.query('endpoint')?.trim() ?? '';
  const [countRow, currentRow] = await Promise.all([
    c.env.DB.prepare(
      'SELECT COUNT(*) AS cnt FROM push_subscriptions WHERE user_id = ?',
    )
      .bind(user.id)
      .first<{ cnt?: number }>(),
    endpointParam
      ? c.env.DB.prepare(
          `SELECT id, endpoint, alerts_json, created_at, updated_at
             FROM push_subscriptions
            WHERE user_id = ? AND endpoint = ?
            LIMIT 1`,
        )
          .bind(user.id, endpointParam)
          .first<
            Pick<
              PushSubscriptionRow,
              'id' | 'endpoint' | 'alerts_json' | 'created_at' | 'updated_at'
            >
          >()
      : Promise.resolve(null),
  ]);

  return c.json({
    supported: true,
    vapidPublicKey: vapid.publicKey,
    subscription: currentRow ? serializePushSubscriptionRow(currentRow) : null,
    subscriptionCount: Number(countRow?.cnt ?? 0),
    defaultAlerts: DEFAULT_PUSH_ALERTS,
  });
});

notificationRoutes.post('/push-subscription', async (c) => {
  const user = await getSessionUser(c);
  if (!user) {
    return c.json({ error: '请先登录' }, 401);
  }

  const vapid = getVapidConfig(c.env);
  if (!vapid) {
    return c.json({ error: '服务端尚未启用浏览器离线推送服务' }, 503);
  }

  const body = await c.req.json<Record<string, unknown>>().catch(() => null);
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return c.json({ error: '推送订阅参数无效' }, 400);
  }

  const endpointCheck = validatePushEndpoint(body.endpoint);
  if (!endpointCheck.ok) {
    return c.json({ error: endpointCheck.error }, 400);
  }

  const keysObj =
    body.keys && typeof body.keys === 'object' && !Array.isArray(body.keys)
      ? (body.keys as Record<string, unknown>)
      : null;
  const keysCheck = validatePushKeys(
    keysObj?.p256dh ?? body.p256dh,
    keysObj?.auth ?? body.auth,
  );
  if (!keysCheck.ok) {
    return c.json({ error: keysCheck.error }, 400);
  }

  let alerts = { ...DEFAULT_PUSH_ALERTS };
  if (body.alerts !== undefined) {
    const patchCheck = validatePushAlertsPatch(body.alerts);
    if (!patchCheck.ok) {
      return c.json({ error: patchCheck.error }, 400);
    }
    alerts = normalizePushAlerts(patchCheck.patch, DEFAULT_PUSH_ALERTS);
  }

  const nowIso = new Date().toISOString();
  const userAgent = (c.req.header('user-agent') ?? '').slice(0, 256);

  // Prevent cross-account subscription leakage on shared browsers
  await c.env.DB.prepare(
    'DELETE FROM push_subscriptions WHERE endpoint = ? AND user_id != ?',
  )
    .bind(endpointCheck.normalized, user.id)
    .run();

  const existing = await c.env.DB.prepare(
    `SELECT id, alerts_json, created_at
       FROM push_subscriptions
      WHERE user_id = ? AND endpoint = ?
      LIMIT 1`,
  )
    .bind(user.id, endpointCheck.normalized)
    .first<{ id: string; alerts_json: string; created_at: string }>();

  const finalAlerts =
    existing && body.alerts === undefined
      ? normalizePushAlerts(
          (() => {
            try {
              return JSON.parse(existing.alerts_json);
            } catch {
              return DEFAULT_PUSH_ALERTS;
            }
          })(),
          DEFAULT_PUSH_ALERTS,
        )
      : alerts;

  const id = existing?.id ?? crypto.randomUUID();
  const createdAt = existing?.created_at ?? nowIso;

  await c.env.DB.prepare(
    `INSERT INTO push_subscriptions (
       id, user_id, endpoint, p256dh, auth, alerts_json, user_agent, created_at, updated_at
     )
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(user_id, endpoint) DO UPDATE SET
       p256dh = excluded.p256dh,
       auth = excluded.auth,
       alerts_json = excluded.alerts_json,
       user_agent = excluded.user_agent,
       last_error_at = NULL,
       last_error_status = NULL,
       updated_at = excluded.updated_at`,
  )
    .bind(
      id,
      user.id,
      endpointCheck.normalized,
      keysCheck.p256dh,
      keysCheck.auth,
      JSON.stringify(finalAlerts),
      userAgent,
      createdAt,
      nowIso,
    )
    .run();

  return c.json(
    {
      ok: true,
      subscription: {
        id,
        endpoint: endpointCheck.normalized,
        alerts: finalAlerts,
        createdAt,
        updatedAt: nowIso,
      },
    },
    existing ? 200 : 201,
  );
});

notificationRoutes.put('/push-subscription', async (c) => {
  const user = await getSessionUser(c);
  if (!user) {
    return c.json({ error: '请先登录' }, 401);
  }

  const body = await c.req.json<Record<string, unknown>>().catch(() => null);
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return c.json({ error: '推送订阅更新参数无效' }, 400);
  }

  const endpointCheck = validatePushEndpoint(body.endpoint);
  if (!endpointCheck.ok) {
    return c.json({ error: endpointCheck.error }, 400);
  }

  const patchCheck = validatePushAlertsPatch(body.alerts);
  if (!patchCheck.ok) {
    return c.json({ error: patchCheck.error }, 400);
  }

  const existing = await c.env.DB.prepare(
    `SELECT id, endpoint, alerts_json, created_at, updated_at
       FROM push_subscriptions
      WHERE user_id = ? AND endpoint = ?
      LIMIT 1`,
  )
    .bind(user.id, endpointCheck.normalized)
    .first<
      Pick<
        PushSubscriptionRow,
        'id' | 'endpoint' | 'alerts_json' | 'created_at' | 'updated_at'
      >
    >();

  if (!existing) {
    return c.json({ error: '当前设备的推送订阅不存在，请重新开启' }, 404);
  }

  const currentAlerts = serializePushSubscriptionRow(existing).alerts;
  const nextAlerts = normalizePushAlerts(patchCheck.patch, currentAlerts);
  const nowIso = new Date().toISOString();

  await c.env.DB.prepare(
    `UPDATE push_subscriptions
        SET alerts_json = ?, updated_at = ?
      WHERE id = ? AND user_id = ?`,
  )
    .bind(JSON.stringify(nextAlerts), nowIso, existing.id, user.id)
    .run();

  return c.json({
    ok: true,
    subscription: {
      id: existing.id,
      endpoint: existing.endpoint,
      alerts: nextAlerts,
      createdAt: existing.created_at,
      updatedAt: nowIso,
    },
  });
});

notificationRoutes.delete('/push-subscription', async (c) => {
  const user = await getSessionUser(c);
  if (!user) {
    return c.json({ error: '请先登录' }, 401);
  }

  const body = await c.req.json<Record<string, unknown>>().catch(() => null);
  const rawEndpoint =
    (body && typeof body === 'object' && !Array.isArray(body)
      ? body.endpoint
      : undefined) ?? c.req.query('endpoint');

  const endpointCheck = validatePushEndpoint(rawEndpoint);
  if (!endpointCheck.ok) {
    return c.json({ error: endpointCheck.error }, 400);
  }

  const deleteRes = await c.env.DB.prepare(
    'DELETE FROM push_subscriptions WHERE user_id = ? AND endpoint = ?',
  )
    .bind(user.id, endpointCheck.normalized)
    .run();

  return c.json({
    ok: true,
    deleted: Number(deleteRes.meta.changes ?? 0) > 0,
  });
});
