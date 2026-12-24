import type {
  D1Database,
  D1PreparedStatement,
} from '@cloudflare/workers-types';
import type { Bindings } from '../types';
import { projectProtectedContent } from './content-protection';
import { pushUserEvent } from './realtime';
import {
  buildHasActiveMutedWordsStatement,
  buildHasMutedThreadsStatement,
  buildIsThreadMutedStatement,
  buildNotificationMutedWordsFilter,
  buildNotificationSuppressionStatement,
  buildNotificationThreadMuteFilter,
  buildNotificationVisibilityFilter,
  hasActiveMutedWords,
  shouldSuppressNotificationByMutedWords,
} from './safety';

export type NotificationType =
  | 'comment'
  | 'like'
  | 'follow'
  | 'follow_request'
  | 'mention'
  | 'repost'
  | 'quote';

export interface NotificationPreferences {
  like: boolean;
  comment: boolean;
  mention: boolean;
  repost: boolean;
  quote: boolean;
  follow: boolean;
  onlyFromFollowing: boolean;
}

export const DEFAULT_NOTIFICATION_PREFERENCES: NotificationPreferences = {
  like: true,
  comment: true,
  mention: true,
  repost: true,
  quote: true,
  follow: true,
  onlyFromFollowing: false,
};

interface NotificationPreferencesRow {
  allow_like: number;
  allow_comment: number;
  allow_mention: number;
  allow_repost: number;
  allow_quote: number;
  allow_follow: number;
  only_from_following: number;
}

function rowToNotificationPreferences(
  row?: NotificationPreferencesRow | null,
): NotificationPreferences {
  if (!row) {
    return { ...DEFAULT_NOTIFICATION_PREFERENCES };
  }
  return {
    like: Boolean(row.allow_like),
    comment: Boolean(row.allow_comment),
    mention: Boolean(row.allow_mention),
    repost: Boolean(row.allow_repost),
    quote: Boolean(row.allow_quote),
    follow: Boolean(row.allow_follow),
    onlyFromFollowing: Boolean(row.only_from_following),
  };
}

export function isNotificationAllowedByPreferences(
  prefs: NotificationPreferences,
  type: NotificationType,
  recipientFollowsActor: boolean,
): boolean {
  // Follow requests are essential account approval actions for private accounts
  // and must not be suppressed by general follow preferences or onlyFromFollowing.
  if (type === 'follow_request') {
    return true;
  }
  if (!prefs[type]) {
    return false;
  }
  if (prefs.onlyFromFollowing && !recipientFollowsActor) {
    return false;
  }
  return true;
}

export async function getNotificationPreferences(
  db: D1Database,
  userId: string,
): Promise<NotificationPreferences> {
  const row = await db
    .prepare(
      `SELECT allow_like, allow_comment, allow_mention, allow_repost, allow_quote, allow_follow, only_from_following
       FROM user_notification_preferences
       WHERE user_id = ?
       LIMIT 1`,
    )
    .bind(userId)
    .first<NotificationPreferencesRow>();
  return rowToNotificationPreferences(row);
}

export async function upsertNotificationPreferences(
  db: D1Database,
  userId: string,
  prefs: NotificationPreferences,
  nowIso: string = new Date().toISOString(),
): Promise<NotificationPreferences> {
  await db
    .prepare(
      `INSERT INTO user_notification_preferences (
         user_id,
         allow_like,
         allow_comment,
         allow_mention,
         allow_repost,
         allow_quote,
         allow_follow,
         only_from_following,
         updated_at
       )
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(user_id) DO UPDATE SET
         allow_like = excluded.allow_like,
         allow_comment = excluded.allow_comment,
         allow_mention = excluded.allow_mention,
         allow_repost = excluded.allow_repost,
         allow_quote = excluded.allow_quote,
         allow_follow = excluded.allow_follow,
         only_from_following = excluded.only_from_following,
         updated_at = excluded.updated_at`,
    )
    .bind(
      userId,
      prefs.like ? 1 : 0,
      prefs.comment ? 1 : 0,
      prefs.mention ? 1 : 0,
      prefs.repost ? 1 : 0,
      prefs.quote ? 1 : 0,
      prefs.follow ? 1 : 0,
      prefs.onlyFromFollowing ? 1 : 0,
      nowIso,
    )
    .run();

  return {
    like: prefs.like,
    comment: prefs.comment,
    mention: prefs.mention,
    repost: prefs.repost,
    quote: prefs.quote,
    follow: prefs.follow,
    onlyFromFollowing: prefs.onlyFromFollowing,
  };
}

export interface UnreadByType {
  comment: number;
  like: number;
  follow: number;
  follow_request: number;
  mention: number;
  repost: number;
  quote: number;
}

/**
 * SQL projection for posts.content in notification queries.
 * Strips leading ASCII whitespace (space, tab, LF, CR) and reads a 240-char prefix
 * so makeContentPreview(..., 80) has sufficient context without loading up to 5,000 chars.
 */
export const NOTIFICATION_POST_CONTENT_PREVIEW_SQL =
  "SUBSTR(LTRIM(p.content, ' ' || CHAR(9) || CHAR(10) || CHAR(13)), 1, 240) AS post_content";

export const FOLLOW_REQUEST_APPROVED_PREVIEW = '通过了你的关注申请';
export const GROUPED_NOTIFICATION_INLINE_ACTORS_LIMIT = 5;
export const GROUPED_NOTIFICATION_IDS_LIMIT = 20;

/**
 * SQL expression computing the grouping key for a notification row aliased as `n`:
 * - like / repost / quote with a post_id -> `<type>:<post_id>`
 * - normal follow (excluding follow-request-approved notices) -> `follow:<YYYY-MM-DD>` (UTC day bucket)
 * - comment / mention / follow_request / approved follow -> `single:<id>`
 */
export const NOTIFICATION_GROUP_KEY_SQL = `CASE
  WHEN n.type IN ('like', 'repost', 'quote') AND n.post_id IS NOT NULL
    THEN n.type || ':' || n.post_id
  WHEN n.type = 'follow' AND n.content_preview != '${FOLLOW_REQUEST_APPROVED_PREVIEW}'
    THEN 'follow:' || SUBSTR(n.created_at, 1, 10)
  ELSE 'single:' || n.id
END`;

export type ParsedNotificationGroupKey =
  | {
      kind: 'post';
      type: 'like' | 'repost' | 'quote';
      postId: string;
    }
  | {
      kind: 'follow_window';
      type: 'follow';
      day: string;
      windowStart: string;
      windowEnd: string;
    }
  | {
      kind: 'single';
      notificationId: string;
    };

const UTC_DAY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

function computeUtcDayBounds(
  day: string,
): { windowStart: string; windowEnd: string } | null {
  const match = UTC_DAY_RE.exec(day);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const date = Number(match[3]);
  const start = new Date(Date.UTC(year, month - 1, date, 0, 0, 0, 0));
  if (
    Number.isNaN(start.getTime()) ||
    start.getUTCFullYear() !== year ||
    start.getUTCMonth() !== month - 1 ||
    start.getUTCDate() !== date
  ) {
    return null;
  }
  const end = new Date(Date.UTC(year, month - 1, date + 1, 0, 0, 0, 0));
  return {
    windowStart: start.toISOString(),
    windowEnd: end.toISOString(),
  };
}

export function buildNotificationGroupKey(params: {
  id: string;
  type: NotificationType;
  postId?: string | null;
  contentPreview?: string | null;
  createdAt: string;
}): string {
  if (
    (params.type === 'like' ||
      params.type === 'repost' ||
      params.type === 'quote') &&
    params.postId
  ) {
    return `${params.type}:${params.postId}`;
  }
  if (
    params.type === 'follow' &&
    params.contentPreview !== FOLLOW_REQUEST_APPROVED_PREVIEW
  ) {
    const day = params.createdAt.slice(0, 10);
    if (computeUtcDayBounds(day)) {
      return `follow:${day}`;
    }
  }
  return `single:${params.id}`;
}

export function parseNotificationGroupKey(
  rawGroupKey: string,
): ParsedNotificationGroupKey | null {
  if (typeof rawGroupKey !== 'string') return null;
  const trimmed = rawGroupKey.trim();
  const sepIndex = trimmed.indexOf(':');
  if (sepIndex <= 0 || sepIndex >= trimmed.length - 1) return null;
  const prefix = trimmed.slice(0, sepIndex);
  const value = trimmed.slice(sepIndex + 1);
  if (!value) return null;

  if (prefix === 'like' || prefix === 'repost' || prefix === 'quote') {
    return { kind: 'post', type: prefix, postId: value };
  }
  if (prefix === 'follow') {
    const bounds = computeUtcDayBounds(value);
    if (!bounds) return null;
    return {
      kind: 'follow_window',
      type: 'follow',
      day: value,
      windowStart: bounds.windowStart,
      windowEnd: bounds.windowEnd,
    };
  }
  if (prefix === 'single') {
    return { kind: 'single', notificationId: value };
  }
  return null;
}

export interface NotificationActorSummary {
  id: string;
  nickname: string;
  avatarSeed: string;
  avatarUrl: string;
  bio?: string;
}

export interface NotificationRow {
  id: string;
  recipient_id: string;
  actor_id: string;
  type: NotificationType;
  post_id: string | null;
  comment_id: string | null;
  content_preview: string;
  is_read: number;
  created_at: string;
  actor_nickname: string;
  actor_avatar_seed: string;
  actor_avatar_url: string | null;
  actor_bio?: string | null;
  follow_request_pending?: number | null;
  follow_request_approved?: number | null;
  joined_post_id: string | null;
  /** Truncated prefix of posts.content, used only to generate post.contentPreview. */
  post_content: string | null;
  post_image_url: string | null;
  post_content_warning?: string | null;
  post_is_sensitive?: number | boolean | null;
  post_thread_root_id?: string | null;
  post_thread_count?: number | null;
  is_thread_muted?: number | boolean | null;
}

export interface GroupedNotificationRow extends NotificationRow {
  group_key: string;
  actor_count: number;
  notification_count: number;
  actors_json: string | null;
  notification_ids_json: string | null;
}

export function serializeNotification(row: NotificationRow) {
  const postContent = row.post_content ?? '';
  const projection = row.joined_post_id
    ? projectProtectedContent({
        content: postContent,
        imageUrl: row.post_image_url,
        contentWarning: row.post_content_warning,
        isSensitive: row.post_is_sensitive,
        maxLength: 80,
      })
    : null;
  const isPostDerivedPreview =
    row.type === 'like' ||
    row.type === 'repost' ||
    row.type === 'quote' ||
    (row.type === 'mention' && !row.comment_id);
  const contentPreview =
    projection?.hasContentWarning && isPostDerivedPreview
      ? projection.warningNotice
      : row.content_preview;

  const followRequestStatus =
    row.type === 'follow_request'
      ? row.follow_request_pending
        ? ('pending' as const)
        : row.follow_request_approved
          ? ('approved' as const)
          : ('resolved' as const)
      : undefined;

  const groupKey = buildNotificationGroupKey({
    id: row.id,
    type: row.type,
    postId: row.post_id,
    contentPreview: row.content_preview,
    createdAt: row.created_at,
  });

  return {
    id: row.id,
    groupKey,
    type: row.type,
    isRead: Boolean(row.is_read),
    contentPreview,
    createdAt: row.created_at,
    ...(followRequestStatus ? { followRequestStatus } : {}),
    actor: {
      id: row.actor_id,
      nickname: row.actor_nickname,
      avatarSeed: row.actor_avatar_seed,
      avatarUrl: row.actor_avatar_url ?? '',
      ...(typeof row.actor_bio === 'string' && row.actor_bio
        ? { bio: row.actor_bio }
        : {}),
    },
    post:
      row.joined_post_id && projection
        ? {
            id: row.joined_post_id,
            contentPreview: projection.summaryText,
            imageUrl: projection.imageUrl,
            ...(projection.hasContentWarning
              ? { contentWarning: projection.contentWarning }
              : {}),
            ...(projection.isSensitive ? { isSensitive: true } : {}),
            ...(row.post_thread_root_id
              ? { threadRootId: row.post_thread_root_id }
              : {}),
            ...(row.post_thread_count !== undefined &&
            row.post_thread_count !== null &&
            Number(row.post_thread_count) > 1
              ? { threadCount: Number(row.post_thread_count) }
              : {}),
          }
        : null,
    isThreadMuted: Boolean(row.is_thread_muted),
    commentId: row.comment_id ?? null,
  };
}

interface RawGroupedActorJson {
  id: string;
  nickname: string;
  avatarSeed: string;
  avatarUrl?: string;
  bio?: string;
  rn?: number;
}

interface RawGroupedNotifIdJson {
  id: string;
  rn?: number;
}

export function serializeGroupedNotification(row: GroupedNotificationRow) {
  const base = serializeNotification(row);
  let actors: NotificationActorSummary[] = [base.actor];
  if (row.actors_json) {
    try {
      const parsed = JSON.parse(row.actors_json) as RawGroupedActorJson[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        const sorted = [...parsed].sort((a, b) => (a.rn ?? 0) - (b.rn ?? 0));
        const seen = new Set<string>();
        const deduped: NotificationActorSummary[] = [];
        for (const item of sorted) {
          if (!item?.id || seen.has(item.id)) continue;
          seen.add(item.id);
          deduped.push({
            id: item.id,
            nickname: item.nickname,
            avatarSeed: item.avatarSeed,
            avatarUrl: item.avatarUrl ?? '',
            ...(typeof item.bio === 'string' && item.bio
              ? { bio: item.bio }
              : {}),
          });
        }
        if (deduped.length > 0) {
          actors = deduped;
        }
      }
    } catch {
      actors = [base.actor];
    }
  }

  let notificationIds: string[] = [row.id];
  if (row.notification_ids_json) {
    try {
      const parsed = JSON.parse(row.notification_ids_json) as Array<
        string | RawGroupedNotifIdJson
      >;
      if (Array.isArray(parsed) && parsed.length > 0) {
        const normalized = parsed
          .map((item, idx) =>
            typeof item === 'string'
              ? { id: item, rn: idx }
              : { id: item.id, rn: item.rn ?? idx },
          )
          .filter((item) => Boolean(item.id))
          .sort((a, b) => a.rn - b.rn)
          .map((item) => item.id);
        if (normalized.length > 0) {
          notificationIds = Array.from(new Set(normalized));
        }
      }
    } catch {
      notificationIds = [row.id];
    }
  }

  const actorCount = Math.max(Number(row.actor_count ?? 1), actors.length);
  const notificationCount = Math.max(
    Number(row.notification_count ?? 1),
    notificationIds.length,
  );

  return {
    ...base,
    groupKey: row.group_key || base.groupKey,
    latestCreatedAt: row.created_at,
    actorCount,
    notificationCount,
    actors,
    notificationIds,
    hasMoreActors: actorCount > actors.length,
  };
}

export interface UnreadByTypeRow {
  type: NotificationType;
  cnt: number;
}

export interface UnreadByTypeQueryOptions {
  nowIso?: string;
  hasMutedWordRules?: boolean;
  hasMutedThreads?: boolean;
}

export function mapUnreadByTypeRows(
  rows?: ReadonlyArray<UnreadByTypeRow> | null,
): UnreadByType {
  const summary: UnreadByType = {
    comment: 0,
    like: 0,
    follow: 0,
    follow_request: 0,
    mention: 0,
    repost: 0,
    quote: 0,
  };
  for (const row of rows ?? []) {
    if (
      row.type === 'comment' ||
      row.type === 'like' ||
      row.type === 'follow' ||
      row.type === 'follow_request' ||
      row.type === 'mention' ||
      row.type === 'repost' ||
      row.type === 'quote'
    ) {
      summary[row.type] = Number(row.cnt ?? 0);
    }
  }
  return summary;
}

export function buildNotificationsUnreadByTypeQuery(
  userId: string,
  options?: UnreadByTypeQueryOptions,
): { sql: string; params: string[] } {
  const nowIso = options?.nowIso ?? new Date().toISOString();
  const hasMutedWordRules = options?.hasMutedWordRules ?? false;
  const hasMutedThreads = options?.hasMutedThreads ?? false;
  const safety = buildNotificationVisibilityFilter(
    'n.actor_id',
    userId,
    nowIso,
  );
  const clauses = [...safety.clauses];
  const params = [userId, ...safety.params];
  if (hasMutedThreads) {
    const threadMute = buildNotificationThreadMuteFilter('n', 'p', userId);
    clauses.push(...threadMute.clauses);
    params.push(...threadMute.params);
  }
  if (hasMutedWordRules) {
    const mutedWords = buildNotificationMutedWordsFilter(
      'n',
      'p',
      userId,
      nowIso,
    );
    clauses.push(...mutedWords.clauses);
    params.push(...mutedWords.params);
  }
  const needsPostsJoin = hasMutedWordRules || hasMutedThreads;
  const fromSql = needsPostsJoin
    ? 'FROM notifications n LEFT JOIN posts p ON p.id = n.post_id'
    : 'FROM notifications n';
  const sql = `SELECT n.type, COUNT(*) AS cnt
       ${fromSql}
       WHERE n.recipient_id = ? AND n.is_read = 0
         AND ${clauses.join(' AND ')}
       GROUP BY n.type`;
  return { sql, params };
}

export function buildNotificationsUnreadByTypeStatement(
  db: D1Database,
  userId: string,
  options?: UnreadByTypeQueryOptions,
): D1PreparedStatement {
  const { sql, params } = buildNotificationsUnreadByTypeQuery(userId, options);
  return db.prepare(sql).bind(...params);
}

export async function getNotificationsUnreadByType(
  db: D1Database,
  userId: string,
  options?: UnreadByTypeQueryOptions,
): Promise<UnreadByType> {
  const nowIso = options?.nowIso ?? new Date().toISOString();
  const hasExplicitMutedWords = typeof options?.hasMutedWordRules === 'boolean';
  const hasExplicitMutedThreads = typeof options?.hasMutedThreads === 'boolean';

  let hasMutedWordRules: boolean;
  let hasMutedThreads: boolean;

  if (hasExplicitMutedWords && hasExplicitMutedThreads) {
    hasMutedWordRules = options.hasMutedWordRules as boolean;
    hasMutedThreads = options.hasMutedThreads as boolean;
  } else if (!hasExplicitMutedWords && !hasExplicitMutedThreads) {
    const flags = await db
      .prepare(
        `SELECT
           EXISTS (
             SELECT 1
             FROM user_muted_words
             WHERE user_id = ?
               AND mute_notifications = 1
               AND (expires_at IS NULL OR expires_at > ?)
           ) AS has_muted_words,
           EXISTS (
             SELECT 1
             FROM user_muted_threads
             WHERE user_id = ?
           ) AS has_muted_threads`,
      )
      .bind(userId, nowIso, userId)
      .first<{ has_muted_words?: number; has_muted_threads?: number }>();
    hasMutedWordRules = Boolean(flags?.has_muted_words);
    hasMutedThreads = Boolean(flags?.has_muted_threads);
  } else if (hasExplicitMutedWords) {
    hasMutedWordRules = options.hasMutedWordRules as boolean;
    // Safe fallback without adding an extra D1 round-trip when caller omits hasMutedThreads.
    hasMutedThreads = true;
  } else {
    hasMutedWordRules = await hasActiveMutedWords(db, userId, {
      nowIso,
      onlyMuteNotifications: true,
    });
    hasMutedThreads = options.hasMutedThreads as boolean;
  }

  const rows = await buildNotificationsUnreadByTypeStatement(db, userId, {
    nowIso,
    hasMutedWordRules,
    hasMutedThreads,
  }).all<UnreadByTypeRow>();

  return mapUnreadByTypeRows(rows.results);
}

export function sumUnreadByType(unreadByType: UnreadByType): number {
  return (
    unreadByType.comment +
    unreadByType.like +
    unreadByType.follow +
    unreadByType.follow_request +
    unreadByType.mention +
    unreadByType.repost +
    unreadByType.quote
  );
}

export function buildSerializedNotificationStatement(
  db: D1Database,
  notificationId: string,
): D1PreparedStatement {
  return db
    .prepare(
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
              0 AS is_thread_muted
       FROM notifications n
       JOIN users u ON u.id = n.actor_id
       LEFT JOIN user_profiles up ON up.user_id = u.id
       LEFT JOIN posts p ON p.id = n.post_id
       LEFT JOIN follow_requests fr ON n.type = 'follow_request' AND fr.target_id = n.recipient_id AND fr.requester_id = n.actor_id
       LEFT JOIN user_follows uf_req ON n.type = 'follow_request' AND uf_req.following_id = n.recipient_id AND uf_req.follower_id = n.actor_id
       WHERE n.id = ?
       LIMIT 1`,
    )
    .bind(notificationId);
}

export async function fetchSerializedNotification(
  db: D1Database,
  notificationId: string,
) {
  const row = await buildSerializedNotificationStatement(
    db,
    notificationId,
  ).first<NotificationRow>();
  return row ? serializeNotification(row) : null;
}

/**
 * Create or deduplicate an unread notification and push it via WebSocket.
 */
export async function createOrUpdateNotification(
  env: Pick<Bindings, 'DB' | 'USER_REALTIME'>,
  params: {
    recipientId: string;
    actorId: string;
    type: NotificationType;
    postId?: string | null;
    commentId?: string | null;
    contentPreview?: string;
  },
): Promise<void> {
  const { recipientId, actorId, type } = params;
  if (!recipientId || !actorId || recipientId === actorId) {
    return;
  }

  const postId = params.postId ?? null;
  const commentId = params.commentId ?? null;
  const contentPreview = (params.contentPreview ?? '').slice(0, 160);
  const nowIso = new Date().toISOString();

  const precheckStatements: D1PreparedStatement[] = [
    buildNotificationSuppressionStatement(env.DB, recipientId, actorId, nowIso),
    env.DB.prepare(
      `SELECT allow_like, allow_comment, allow_mention, allow_repost, allow_quote, allow_follow, only_from_following
         FROM user_notification_preferences
         WHERE user_id = ?
         LIMIT 1`,
    ).bind(recipientId),
    env.DB.prepare(
      'SELECT 1 AS ok FROM user_follows WHERE follower_id = ? AND following_id = ? LIMIT 1',
    ).bind(recipientId, actorId),
    buildHasActiveMutedWordsStatement(env.DB, recipientId, {
      nowIso,
      onlyMuteNotifications: true,
    }),
    buildHasMutedThreadsStatement(env.DB, recipientId),
  ];

  let threadMutedIndex: number | null = null;
  if (type !== 'follow' && type !== 'follow_request' && postId) {
    threadMutedIndex = precheckStatements.length;
    precheckStatements.push(
      buildIsThreadMutedStatement(env.DB, recipientId, postId, { type }),
    );
  }

  let existingUnreadIndex: number | null = null;
  if ((type === 'like' || type === 'repost') && postId) {
    existingUnreadIndex = precheckStatements.length;
    precheckStatements.push(
      env.DB.prepare(
        `SELECT id FROM notifications
           WHERE recipient_id = ? AND actor_id = ? AND type = ? AND post_id = ? AND is_read = 0
           LIMIT 1`,
      ).bind(recipientId, actorId, type, postId),
    );
  } else if (type === 'follow' || type === 'follow_request') {
    existingUnreadIndex = precheckStatements.length;
    precheckStatements.push(
      env.DB.prepare(
        `SELECT id FROM notifications
           WHERE recipient_id = ? AND actor_id = ? AND type = ? AND is_read = 0
           LIMIT 1`,
      ).bind(recipientId, actorId, type),
    );
  }

  const precheckResults = await env.DB.batch(precheckStatements);

  const suppressedByBlockOrMute = Boolean(
    (precheckResults[0]?.results?.[0] as { ok?: number } | undefined)?.ok,
  );
  if (suppressedByBlockOrMute) {
    return;
  }

  const prefRow = precheckResults[1]?.results?.[0] as
    | NotificationPreferencesRow
    | undefined;
  const followRow = precheckResults[2]?.results?.[0] as
    | { ok?: number }
    | undefined;
  const prefs = rowToNotificationPreferences(prefRow);
  const recipientFollowsActor = Boolean(followRow?.ok);

  if (!isNotificationAllowedByPreferences(prefs, type, recipientFollowsActor)) {
    return;
  }

  const isThreadMuted =
    threadMutedIndex !== null &&
    Boolean(
      (
        precheckResults[threadMutedIndex]?.results?.[0] as
          | { ok?: number }
          | undefined
      )?.ok,
    );
  if (isThreadMuted) {
    return;
  }

  const hasMutedWordRules = Boolean(
    (precheckResults[3]?.results?.[0] as { ok?: number } | undefined)?.ok,
  );
  const hasMutedThreads = Boolean(
    (precheckResults[4]?.results?.[0] as { ok?: number } | undefined)?.ok,
  );

  const existingUnreadRow =
    existingUnreadIndex !== null
      ? (precheckResults[existingUnreadIndex]?.results?.[0] as
          | { id?: string }
          | undefined)
      : undefined;

  let notificationId: string;
  if (existingUnreadRow?.id) {
    notificationId = existingUnreadRow.id;
    await env.DB.prepare(
      'UPDATE notifications SET content_preview = ?, created_at = ? WHERE id = ?',
    )
      .bind(contentPreview, nowIso, notificationId)
      .run();
  } else {
    notificationId = crypto.randomUUID();
    await env.DB.prepare(
      `INSERT INTO notifications (id, recipient_id, actor_id, type, post_id, comment_id, content_preview, is_read, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)`,
    )
      .bind(
        notificationId,
        recipientId,
        actorId,
        type,
        postId,
        commentId,
        contentPreview,
        nowIso,
      )
      .run();
  }

  if (
    hasMutedWordRules &&
    (await shouldSuppressNotificationByMutedWords(env.DB, {
      recipientId,
      actorId,
      recipientFollowsActor,
      postId,
      contentPreview,
      nowIso,
      hasMutedWordRules: true,
    }))
  ) {
    return;
  }

  const [notifRes, unreadRes] = await env.DB.batch([
    buildSerializedNotificationStatement(env.DB, notificationId),
    buildNotificationsUnreadByTypeStatement(env.DB, recipientId, {
      nowIso,
      hasMutedWordRules,
      hasMutedThreads,
    }),
  ]);

  const notifRow = notifRes.results?.[0] as NotificationRow | undefined;
  const notification = notifRow ? serializeNotification(notifRow) : null;
  const unreadByType = mapUnreadByTypeRows(
    unreadRes.results as UnreadByTypeRow[] | undefined,
  );

  if (notification) {
    await pushUserEvent(env, recipientId, {
      type: 'notification:new',
      notification,
      unreadCount: sumUnreadByType(unreadByType),
      unreadByType,
    });
  }
}

export async function clearUnreadLikeNotification(
  env: Pick<Bindings, 'DB' | 'USER_REALTIME'>,
  params: { recipientId: string; actorId: string; postId: string },
): Promise<void> {
  if (params.recipientId === params.actorId) return;
  const res = await env.DB.prepare(
    `DELETE FROM notifications
     WHERE recipient_id = ? AND actor_id = ? AND type = 'like' AND post_id = ? AND is_read = 0`,
  )
    .bind(params.recipientId, params.actorId, params.postId)
    .run();

  if (res.meta.changes && res.meta.changes > 0) {
    const unreadByType = await getNotificationsUnreadByType(
      env.DB,
      params.recipientId,
    );
    await pushUserEvent(env, params.recipientId, {
      type: 'notification:read',
      unreadCount: sumUnreadByType(unreadByType),
      unreadByType,
    });
  }
}

export async function clearUnreadRepostNotification(
  env: Pick<Bindings, 'DB' | 'USER_REALTIME'>,
  params: { recipientId: string; actorId: string; postId: string },
): Promise<void> {
  if (params.recipientId === params.actorId) return;
  const res = await env.DB.prepare(
    `DELETE FROM notifications
     WHERE recipient_id = ? AND actor_id = ? AND type = 'repost' AND post_id = ? AND is_read = 0`,
  )
    .bind(params.recipientId, params.actorId, params.postId)
    .run();

  if (res.meta.changes && res.meta.changes > 0) {
    const unreadByType = await getNotificationsUnreadByType(
      env.DB,
      params.recipientId,
    );
    await pushUserEvent(env, params.recipientId, {
      type: 'notification:read',
      unreadCount: sumUnreadByType(unreadByType),
      unreadByType,
    });
  }
}

export async function clearUnreadFollowNotification(
  env: Pick<Bindings, 'DB' | 'USER_REALTIME'>,
  params: { recipientId: string; actorId: string },
): Promise<void> {
  if (params.recipientId === params.actorId) return;
  const res = await env.DB.prepare(
    `DELETE FROM notifications
     WHERE recipient_id = ? AND actor_id = ? AND type = 'follow' AND is_read = 0`,
  )
    .bind(params.recipientId, params.actorId)
    .run();

  if (res.meta.changes && res.meta.changes > 0) {
    const unreadByType = await getNotificationsUnreadByType(
      env.DB,
      params.recipientId,
    );
    await pushUserEvent(env, params.recipientId, {
      type: 'notification:read',
      unreadCount: sumUnreadByType(unreadByType),
      unreadByType,
    });
  }
}

export async function clearUnreadFollowRequestNotification(
  env: Pick<Bindings, 'DB' | 'USER_REALTIME'>,
  params: { recipientId: string; actorId: string },
): Promise<void> {
  if (params.recipientId === params.actorId) return;
  const res = await env.DB.prepare(
    `DELETE FROM notifications
     WHERE recipient_id = ? AND actor_id = ? AND type = 'follow_request' AND is_read = 0`,
  )
    .bind(params.recipientId, params.actorId)
    .run();

  if (res.meta.changes && res.meta.changes > 0) {
    const unreadByType = await getNotificationsUnreadByType(
      env.DB,
      params.recipientId,
    );
    await pushUserEvent(env, params.recipientId, {
      type: 'notification:read',
      unreadCount: sumUnreadByType(unreadByType),
      unreadByType,
    });
  }
}

export async function getUnreadNotificationRecipientsForPost(
  db: D1Database,
  postId: string,
): Promise<string[]> {
  const rows = await db
    .prepare(
      'SELECT DISTINCT recipient_id FROM notifications WHERE post_id = ? AND is_read = 0',
    )
    .bind(postId)
    .all<{ recipient_id: string }>();
  return (rows.results ?? []).map((r) => r.recipient_id);
}

export async function pushNotificationReadSyncForUsers(
  env: Pick<Bindings, 'DB' | 'USER_REALTIME'>,
  userIds: string[],
): Promise<void> {
  await Promise.all(
    userIds.map(async (uid) => {
      const unreadByType = await getNotificationsUnreadByType(env.DB, uid);
      await pushUserEvent(env, uid, {
        type: 'notification:read',
        unreadCount: sumUnreadByType(unreadByType),
        unreadByType,
      });
    }),
  );
}
