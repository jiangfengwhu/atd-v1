import type {
  D1Database,
  D1PreparedStatement,
  D1Result,
} from '@cloudflare/workers-types';
import { type Context, Hono } from 'hono';
import {
  DM_SEARCH_DEFAULT_LIMIT,
  DM_SEARCH_MAX_LIMIT,
  DM_SEARCH_MAX_QUERY_LENGTH,
  type DmConversationBox,
  type DmReadAllBox,
  type DmReplyToSummary,
  type DmRequestStatus,
  isValidDmConversationBox,
  isValidDmReactionEmoji,
  isValidDmReadAllBox,
  isWithinDmRecallWindow,
  normalizeDmRequestStatus,
  parseDmSearchTerms,
  truncateDmReplyPreview,
} from '../../shared/dm';
import { runInBackground } from '../lib/background';
import {
  buildContentPreviewSqlExpr,
  CONTENT_PREVIEW_140_SQL_PREFIX_CHARS,
  projectProtectedContent,
} from '../lib/content-protection';
import {
  buildDmConversationStatePreflightStatements,
  buildDmRequestCountStatement,
  buildDmRequestCountsBatchStatement,
  getDmConversationState,
  getDmRequestCount,
  parseUserCountResultMap,
  prepareDmConversationStateWrites,
} from '../lib/dm-conversation-state';
import {
  buildDmPermissionStatements,
  canShowDmReadReceipts,
  checkDmPermission,
  evaluateDmPermission,
  isValidDmPolicy,
  isValidDmReadReceipts,
  normalizeDmPolicy,
  normalizeDmReadReceipts,
  parseDmPermissionResults,
  shouldEmitDmPeerReadReceipt,
} from '../lib/dm-privacy';
import {
  canViewPostVisibility,
  normalizePostVisibility,
} from '../lib/post-visibility';
import {
  type DmReactionItem,
  pushUserEvent,
  pushUserEventWithResult,
  type SharedPostSummary,
} from '../lib/realtime';
import { getBlockStateBetween } from '../lib/safety';
import {
  escapeSqlLike,
  isValidUploadPath,
  sanitizeDmImages,
} from '../lib/validation';
import {
  buildDmWebPushPayload,
  deliverOfflineWebPushForUser,
  isWebPushConfigured,
} from '../lib/web-push';
import type { AppEnv } from '../types';
import { getSessionUser } from './auth';

const DM_UNREAD_FILTER_CONDITIONS = `direct_messages.is_read = 0
         AND direct_messages.deleted_by_receiver = 0
         AND direct_messages.recalled_at IS NULL
         AND NOT EXISTS (
           SELECT 1 FROM user_blocks ub
           WHERE ub.blocker_id = direct_messages.receiver_id
             AND ub.blocked_id = direct_messages.sender_id
         )
         AND NOT EXISTS (
           SELECT 1 FROM dm_conversation_states dcs
           WHERE dcs.user_id = direct_messages.receiver_id
             AND dcs.peer_id = direct_messages.sender_id
             AND (dcs.request_status IN ('request', 'declined') OR dcs.muted_at IS NOT NULL)
         )`;

const DM_MANUAL_UNREAD_FILTER_CONDITIONS = `dcs.request_status = 'accepted'
         AND dcs.muted_at IS NULL
         AND dcs.marked_unread_at IS NOT NULL
         AND NOT EXISTS (
           SELECT 1 FROM user_blocks ub
           WHERE ub.blocker_id = dcs.user_id
             AND ub.blocked_id = dcs.peer_id
         )
         AND NOT EXISTS (
           SELECT 1 FROM direct_messages dm
           WHERE dm.receiver_id = dcs.user_id
             AND dm.sender_id = dcs.peer_id
             AND dm.is_read = 0
             AND dm.deleted_by_receiver = 0
             AND dm.recalled_at IS NULL
         )`;

export function buildMessagesUnreadCountStatement(
  db: D1Database,
  userId: string,
): D1PreparedStatement {
  return db
    .prepare(
      `SELECT
        (
          SELECT COUNT(*)
          FROM direct_messages
          WHERE direct_messages.receiver_id = ?
            AND ${DM_UNREAD_FILTER_CONDITIONS}
        ) + (
          SELECT COUNT(*)
          FROM dm_conversation_states dcs
          WHERE dcs.user_id = ?
            AND ${DM_MANUAL_UNREAD_FILTER_CONDITIONS}
        ) AS cnt`,
    )
    .bind(userId, userId);
}

export function buildMessagesUnreadCountsBatchStatement(
  db: D1Database,
  userIds: readonly string[],
): D1PreparedStatement {
  const uniqueUserIds = Array.from(new Set(userIds.filter(Boolean)));
  if (uniqueUserIds.length === 0) {
    return db.prepare("SELECT '' AS user_id, 0 AS cnt WHERE 0");
  }
  const placeholders = uniqueUserIds.map(() => '?').join(', ');
  return db
    .prepare(
      `SELECT user_id, SUM(cnt) AS cnt
       FROM (
         SELECT direct_messages.receiver_id AS user_id, COUNT(*) AS cnt
         FROM direct_messages
         WHERE direct_messages.receiver_id IN (${placeholders})
           AND ${DM_UNREAD_FILTER_CONDITIONS}
         GROUP BY direct_messages.receiver_id
         UNION ALL
         SELECT dcs.user_id AS user_id, COUNT(*) AS cnt
         FROM dm_conversation_states dcs
         WHERE dcs.user_id IN (${placeholders})
           AND ${DM_MANUAL_UNREAD_FILTER_CONDITIONS}
         GROUP BY dcs.user_id
       )
       GROUP BY user_id`,
    )
    .bind(...uniqueUserIds, ...uniqueUserIds);
}

export async function getMessagesUnreadCount(
  db: D1Database,
  userId: string,
): Promise<number> {
  const row = await buildMessagesUnreadCountStatement(db, userId).first<{
    cnt: number;
  }>();
  return Number(row?.cnt ?? 0);
}

interface PeerRow {
  id: string;
  nickname: string;
  avatar_seed: string;
  avatar_url: string;
  bio: string;
  dm_policy?: string | null;
  dm_read_receipts?: number | null;
  is_official?: number;
  official_badge?: string;
  is_bot?: number;
}

interface ShareRecipientRow {
  id: string;
  nickname: string;
  avatar_seed: string;
  avatar_url: string;
  bio: string;
  dm_policy: string | null;
  is_official: number;
  official_badge: string;
  is_bot?: number;
  is_following: number;
  is_follower: number;
  last_dm_at: string | null;
  is_blocked: number;
}

const UNICODE_PREFIX_UPPER_SUFFIX = '\u{10FFFF}';

function buildDmConversationsQuery(box: DmConversationBox): string {
  const isRequests = box === 'requests';
  const totalUnreadSelect = isRequests
    ? '0 AS total_unread'
    : `SUM(
    CASE
      WHEN dcs.muted_at IS NULL THEN
        CASE
          WHEN ca.unread_count > 0 THEN ca.unread_count
          WHEN dcs.marked_unread_at IS NOT NULL THEN 1
          ELSE 0
        END
      ELSE 0
    END
  ) OVER () AS total_unread`;
  const requestStatusSelect = isRequests
    ? 'dcs.request_status AS request_status'
    : "COALESCE(dcs.request_status, 'accepted') AS request_status";
  const stateJoin = isRequests
    ? "INNER JOIN dm_conversation_states dcs ON dcs.user_id = ?1 AND dcs.peer_id = u.id AND dcs.request_status = 'request'"
    : 'LEFT JOIN dm_conversation_states dcs ON dcs.user_id = ?1 AND dcs.peer_id = u.id';
  const boxWhereClause = isRequests
    ? ''
    : "\n  AND (dcs.request_status IS NULL OR dcs.request_status = 'accepted')";

  return `WITH per_direction AS (
  SELECT
    conversation_key,
    MAX(created_at || '|' || id) AS max_sort_key,
    0 AS unread_count
  FROM direct_messages
  WHERE sender_id = ? AND deleted_by_sender = 0
  GROUP BY conversation_key
  UNION ALL
  SELECT
    conversation_key,
    MAX(created_at || '|' || id) AS max_sort_key,
    SUM(CASE WHEN is_read = 0 AND recalled_at IS NULL THEN 1 ELSE 0 END) AS unread_count
  FROM direct_messages
  WHERE receiver_id = ? AND deleted_by_receiver = 0
  GROUP BY conversation_key
),
conv_agg AS (
  SELECT
    conversation_key,
    SUBSTR(MAX(max_sort_key), INSTR(MAX(max_sort_key), '|') + 1) AS last_message_id,
    SUM(unread_count) AS unread_count
  FROM per_direction
  GROUP BY conversation_key
)
SELECT
  dm.id,
  dm.sender_id,
  dm.content,
  dm.images_json,
  dm.recalled_at,
  dmps.post_id AS shared_post_id,
  dm.created_at,
  ca.unread_count,
  ${totalUnreadSelect},
  COUNT(*) OVER () AS total_conversations,
  ${requestStatusSelect},
  CASE WHEN dcs.muted_at IS NOT NULL THEN 1 ELSE 0 END AS is_muted,
  dcs.marked_unread_at AS marked_unread_at,
  u.id AS peer_id,
  u.nickname AS peer_nickname,
  u.avatar_seed AS peer_avatar_seed,
  COALESCE(up.avatar_url, '') AS peer_avatar_url,
  COALESCE(up.bio, '') AS peer_bio,
  COALESCE(u.is_bot, 0) AS peer_is_bot
FROM conv_agg ca
INNER JOIN direct_messages dm ON dm.id = ca.last_message_id
LEFT JOIN direct_message_post_shares dmps ON dmps.message_id = dm.id
INNER JOIN users u ON u.id = CASE WHEN dm.sender_id = ? THEN dm.receiver_id ELSE dm.sender_id END
LEFT JOIN user_profiles up ON up.user_id = u.id
${stateJoin}
WHERE NOT EXISTS (
  SELECT 1 FROM user_blocks ub
  WHERE ub.blocker_id = ?1 AND ub.blocked_id = u.id
)${boxWhereClause}
ORDER BY dm.created_at DESC, dm.id DESC
LIMIT ? OFFSET ?`;
}

function buildDmUnreadConversationsQuery(box: DmConversationBox): string {
  const isRequests = box === 'requests';
  const requestStatusSelect = isRequests
    ? 'dcs.request_status AS request_status'
    : "COALESCE(dcs.request_status, 'accepted') AS request_status";
  const stateJoin = isRequests
    ? "INNER JOIN dm_conversation_states dcs ON dcs.user_id = ?1 AND dcs.peer_id = up.peer_id AND dcs.request_status = 'request'"
    : 'LEFT JOIN dm_conversation_states dcs ON dcs.user_id = ?1 AND dcs.peer_id = up.peer_id';
  const boxWhereClause = isRequests
    ? ''
    : "\n    AND (dcs.request_status IS NULL OR dcs.request_status = 'accepted')";

  return `WITH unread_peer_sources AS (
  SELECT
    sender_id AS peer_id,
    COUNT(*) AS unread_count
  FROM direct_messages
  WHERE receiver_id = ?1
    AND is_read = 0
    AND deleted_by_receiver = 0
    AND recalled_at IS NULL
  GROUP BY sender_id
  UNION ALL
  SELECT
    peer_id,
    0 AS unread_count
  FROM dm_conversation_states
  WHERE user_id = ?1
    AND marked_unread_at IS NOT NULL
),
unread_peers AS (
  SELECT
    peer_id,
    SUM(unread_count) AS unread_count
  FROM unread_peer_sources
  GROUP BY peer_id
),
candidate_conversations AS MATERIALIZED (
  SELECT
    up.peer_id,
    up.unread_count,
    ${requestStatusSelect},
    CASE WHEN dcs.muted_at IS NOT NULL THEN 1 ELSE 0 END AS is_muted,
    dcs.marked_unread_at AS marked_unread_at,
    (
      SELECT dm_last.id
      FROM direct_messages dm_last
      WHERE dm_last.conversation_key = CASE
        WHEN ?1 < up.peer_id THEN ?1 || ':' || up.peer_id
        ELSE up.peer_id || ':' || ?1
      END
        AND (
          (dm_last.sender_id = ?1 AND dm_last.deleted_by_sender = 0)
          OR (dm_last.receiver_id = ?1 AND dm_last.deleted_by_receiver = 0)
        )
      ORDER BY dm_last.created_at DESC, dm_last.id DESC
      LIMIT 1
    ) AS last_message_id
  FROM unread_peers up
  ${stateJoin}
  WHERE NOT EXISTS (
    SELECT 1 FROM user_blocks ub
    WHERE ub.blocker_id = ?1 AND ub.blocked_id = up.peer_id
  )${boxWhereClause}
)
SELECT
  dm.id,
  dm.sender_id,
  dm.content,
  dm.images_json,
  dm.recalled_at,
  dmps.post_id AS shared_post_id,
  dm.created_at,
  cc.unread_count,
  0 AS total_unread,
  COUNT(*) OVER () AS total_conversations,
  cc.request_status,
  cc.is_muted,
  cc.marked_unread_at,
  u.id AS peer_id,
  u.nickname AS peer_nickname,
  u.avatar_seed AS peer_avatar_seed,
  COALESCE(uprof.avatar_url, '') AS peer_avatar_url,
  COALESCE(uprof.bio, '') AS peer_bio,
  COALESCE(u.is_bot, 0) AS peer_is_bot
FROM candidate_conversations cc
INNER JOIN direct_messages dm ON dm.id = cc.last_message_id
LEFT JOIN direct_message_post_shares dmps ON dmps.message_id = dm.id
INNER JOIN users u ON u.id = cc.peer_id
LEFT JOIN user_profiles uprof ON uprof.user_id = u.id
ORDER BY dm.created_at DESC, dm.id DESC
LIMIT ?2 OFFSET ?3`;
}

export const DM_CONVERSATIONS_QUERY = buildDmConversationsQuery('inbox');

export const DM_UNREAD_CONVERSATIONS_QUERY =
  buildDmUnreadConversationsQuery('inbox');

export const DM_REQUEST_CONVERSATIONS_QUERY =
  buildDmConversationsQuery('requests');

export const DM_UNREAD_REQUEST_CONVERSATIONS_QUERY =
  buildDmUnreadConversationsQuery('requests');

function buildDmSearchConversationsQuery(
  box: DmConversationBox | null,
  nicknameLikeClause: string,
  boxClause: string,
): string {
  const isRequests = box === 'requests';
  const requestStatusSelect = isRequests
    ? 'dcs.request_status AS request_status'
    : "COALESCE(dcs.request_status, 'accepted') AS request_status";
  const peerSourceClause = isRequests
    ? `FROM dm_conversation_states dcs
       INNER JOIN users u ON u.id = dcs.peer_id
       WHERE dcs.user_id = ?1
         AND dcs.request_status = 'request'`
    : `FROM users u
       LEFT JOIN dm_conversation_states dcs ON dcs.user_id = ?1 AND dcs.peer_id = u.id
       WHERE u.id != ?1`;
  const extraBoxClause = isRequests ? '' : `\n         AND ${boxClause}`;

  return `WITH candidate_peers AS (
       SELECT
         u.id AS peer_id,
         u.nickname AS peer_nickname,
         u.avatar_seed AS peer_avatar_seed,
         COALESCE(u.is_bot, 0) AS peer_is_bot,
         ${requestStatusSelect},
         CASE WHEN dcs.muted_at IS NOT NULL THEN 1 ELSE 0 END AS is_muted,
         dcs.marked_unread_at AS marked_unread_at,
         (
           SELECT dm_last.id
           FROM direct_messages dm_last
           WHERE dm_last.conversation_key = CASE WHEN ?1 < u.id THEN ?1 || ':' || u.id ELSE u.id || ':' || ?1 END
             AND ((dm_last.sender_id = ?1 AND dm_last.deleted_by_sender = 0)
                  OR (dm_last.receiver_id = ?1 AND dm_last.deleted_by_receiver = 0))
           ORDER BY dm_last.created_at DESC, dm_last.id DESC
           LIMIT 1
         ) AS last_message_id
       ${peerSourceClause}
         AND ${nicknameLikeClause}
         AND NOT EXISTS (
           SELECT 1 FROM user_blocks ub
           WHERE ub.blocker_id = ?1 AND ub.blocked_id = u.id
         )${extraBoxClause}
     )
     SELECT
       dm.id,
       dm.sender_id,
       dm.content,
       dm.images_json,
       dm.recalled_at,
       dmps.post_id AS shared_post_id,
       dm.created_at,
       (
         SELECT COUNT(*)
         FROM direct_messages dm_u
         WHERE dm_u.receiver_id = ?1
           AND dm_u.is_read = 0
           AND dm_u.sender_id = cp.peer_id
           AND dm_u.deleted_by_receiver = 0
           AND dm_u.recalled_at IS NULL
       ) AS unread_count,
       0 AS total_unread,
       0 AS total_conversations,
       cp.request_status,
       cp.is_muted,
       cp.marked_unread_at,
       cp.peer_id,
       cp.peer_nickname,
       cp.peer_avatar_seed,
       COALESCE(up.avatar_url, '') AS peer_avatar_url,
       COALESCE(up.bio, '') AS peer_bio,
       cp.peer_is_bot
     FROM candidate_peers cp
     INNER JOIN direct_messages dm ON dm.id = cp.last_message_id
     LEFT JOIN direct_message_post_shares dmps ON dmps.message_id = dm.id
     LEFT JOIN user_profiles up ON up.user_id = cp.peer_id
     ORDER BY dm.created_at DESC, dm.id DESC
     LIMIT 20`;
}

interface DmConversationRow {
  id: string;
  sender_id: string;
  content: string;
  images_json: string | null;
  recalled_at: string | null;
  shared_post_id: string | null;
  created_at: string;
  unread_count: number;
  total_unread: number;
  total_conversations: number;
  request_status: string | null;
  is_muted: number;
  marked_unread_at?: string | null;
  peer_id: string;
  peer_nickname: string;
  peer_avatar_seed: string;
  peer_avatar_url: string;
  peer_bio: string;
  peer_is_bot?: number;
}

interface DmThreadRow {
  id: string;
  conversation_key: string;
  sender_id: string;
  receiver_id: string;
  content: string;
  images_json: string | null;
  reply_to_message_id: string | null;
  recalled_at: string | null;
  is_read: number;
  created_at: string;
  reply_target_id: string | null;
  reply_target_sender_id: string | null;
  reply_target_receiver_id: string | null;
  reply_target_content: string | null;
  reply_target_images_json: string | null;
  reply_target_recalled_at: string | null;
  reply_target_deleted_by_sender: number | null;
  reply_target_deleted_by_receiver: number | null;
  reply_target_sender_nickname: string | null;
  reply_target_shared_post_id: string | null;
  shared_post_id: string | null;
  post_exists_id: string | null;
  post_content: string | null;
  post_image_url: string | null;
  post_visibility: string | null;
  post_content_warning: string | null;
  post_self_labels_json?: string | null;
  post_is_sensitive: number | null;
  post_created_at: string | null;
  post_author_id: string | null;
  post_author_nickname: string | null;
  post_author_avatar_seed: string | null;
  post_author_avatar_url: string | null;
  post_author_is_official: number | null;
  post_author_official_badge: string | null;
  post_author_is_bot?: number | null;
  post_author_blocked: number | null;
  post_viewer_follows_author: number | null;
  post_viewer_is_mentioned: number | null;
}

function parseDmImagesJson(raw: string | null | undefined): string[] {
  if (!raw || raw === '[]') return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is string =>
        typeof item === 'string' && isValidUploadPath(item),
    );
  } catch {
    return [];
  }
}

interface DmReplyTargetFields {
  reply_to_message_id: string | null;
  reply_target_id: string | null;
  reply_target_sender_id: string | null;
  reply_target_receiver_id: string | null;
  reply_target_content: string | null;
  reply_target_images_json: string | null;
  reply_target_recalled_at: string | null;
  reply_target_deleted_by_sender: number | null;
  reply_target_deleted_by_receiver: number | null;
  reply_target_sender_nickname: string | null;
  reply_target_shared_post_id: string | null;
}

function serializeDmReplyTo(
  row: DmReplyTargetFields,
  viewerId: string,
): DmReplyToSummary | null {
  const replyToId = row.reply_to_message_id;
  if (!replyToId) return null;

  if (!row.reply_target_id) {
    return {
      id: replyToId,
      senderId: null,
      senderNickname: null,
      contentPreview: '',
      imagesCount: 0,
      hasSharedPost: false,
      status: 'unavailable',
    };
  }

  if (row.reply_target_recalled_at) {
    return {
      id: row.reply_target_id,
      senderId: null,
      senderNickname: null,
      contentPreview: '',
      imagesCount: 0,
      hasSharedPost: false,
      status: 'recalled',
    };
  }

  const deletedForViewer =
    (row.reply_target_sender_id === viewerId &&
      Boolean(row.reply_target_deleted_by_sender)) ||
    (row.reply_target_receiver_id === viewerId &&
      Boolean(row.reply_target_deleted_by_receiver));

  if (deletedForViewer) {
    return {
      id: row.reply_target_id,
      senderId: null,
      senderNickname: null,
      contentPreview: '',
      imagesCount: 0,
      hasSharedPost: false,
      status: 'unavailable',
    };
  }

  return {
    id: row.reply_target_id,
    senderId: row.reply_target_sender_id ?? null,
    senderNickname: row.reply_target_sender_nickname ?? '用户',
    contentPreview: truncateDmReplyPreview(row.reply_target_content ?? ''),
    imagesCount: parseDmImagesJson(row.reply_target_images_json).length,
    hasSharedPost: Boolean(row.reply_target_shared_post_id),
    status: 'available',
  };
}

function serializeDmConversationRow(row: DmConversationRow) {
  const isRecalled = Boolean(row.recalled_at);
  const imagesCount = isRecalled
    ? 0
    : parseDmImagesJson(row.images_json).length;
  const markedUnreadAt = row.marked_unread_at ?? null;
  return {
    peer: {
      id: row.peer_id,
      nickname: row.peer_nickname,
      avatarSeed: row.peer_avatar_seed,
      avatarUrl: row.peer_avatar_url ?? '',
      bio: row.peer_bio ?? '',
      ...(row.peer_is_bot ? { isBot: true } : {}),
    },
    lastMessage: {
      id: row.id,
      senderId: row.sender_id,
      content: isRecalled ? '' : row.content,
      imagesCount,
      sharedPostId: isRecalled ? null : (row.shared_post_id ?? null),
      recalledAt: row.recalled_at ?? null,
      createdAt: row.created_at,
    },
    unreadCount: Number(row.unread_count ?? 0),
    requestStatus: normalizeDmRequestStatus(row.request_status),
    muted: Boolean(row.is_muted),
    markedUnread: Boolean(markedUnreadAt),
    markedUnreadAt,
  };
}

function aggregateReactionsForUser(
  rows: ReadonlyArray<{ emoji: string; user_id: string }>,
  viewerUserId: string,
): DmReactionItem[] {
  const byEmoji = new Map<string, { count: number; reactedByMe: boolean }>();
  for (const row of rows) {
    const existing = byEmoji.get(row.emoji);
    if (existing) {
      existing.count += 1;
      if (row.user_id === viewerUserId) {
        existing.reactedByMe = true;
      }
    } else {
      byEmoji.set(row.emoji, {
        count: 1,
        reactedByMe: row.user_id === viewerUserId,
      });
    }
  }
  return Array.from(byEmoji.entries()).map(([emoji, info]) => ({
    emoji,
    count: info.count,
    reactedByMe: info.reactedByMe,
  }));
}

export function buildConversationKey(userA: string, userB: string): string {
  return userA < userB ? `${userA}:${userB}` : `${userB}:${userA}`;
}

function serializeSharedPost(
  row: DmThreadRow,
  viewerUserId: string,
): SharedPostSummary | null {
  if (!row.shared_post_id) return null;

  const unavailableSummary: SharedPostSummary = {
    id: row.shared_post_id,
    unavailable: true,
    contentPreview: '',
    imageUrl: '',
    author: null,
    createdAt: null,
  };

  if (!row.post_exists_id || !row.post_author_id) {
    return unavailableSummary;
  }

  if (row.post_author_blocked) {
    return unavailableSummary;
  }

  const visibility = normalizePostVisibility(row.post_visibility);
  const canView = canViewPostVisibility({
    visibility,
    postAuthorId: row.post_author_id,
    viewerId: viewerUserId,
    viewerFollowsAuthor: Boolean(row.post_viewer_follows_author),
    viewerIsMentioned: Boolean(row.post_viewer_is_mentioned),
  });
  if (!canView) {
    return unavailableSummary;
  }

  const projection = projectProtectedContent({
    content: row.post_content ?? '',
    imageUrl: row.post_image_url,
    contentWarning: row.post_content_warning,
    selfLabels: row.post_self_labels_json,
    isSensitive: row.post_is_sensitive,
    maxLength: 140,
  });

  const isOfficial = Boolean(row.post_author_is_official);
  return {
    id: row.shared_post_id,
    unavailable: false,
    contentPreview: projection.summaryText,
    imageUrl: projection.imageUrl,
    ...(projection.hasContentWarning
      ? { contentWarning: projection.contentWarning }
      : {}),
    ...(projection.hasSelfLabels ? { selfLabels: projection.selfLabels } : {}),
    ...(projection.isSensitive ? { isSensitive: true } : {}),
    author: {
      id: row.post_author_id,
      nickname: row.post_author_nickname ?? '',
      avatarSeed: row.post_author_avatar_seed ?? '',
      avatarUrl: row.post_author_avatar_url ?? '',
      isOfficial,
      ...(isOfficial
        ? { officialBadge: row.post_author_official_badge || '官方' }
        : {}),
      ...(row.post_author_is_bot ? { isBot: true } : {}),
    },
    createdAt: row.post_created_at ?? null,
  };
}

const SHARE_RECIPIENTS_DM_PEERS_CTE = `dm_peers AS (
    SELECT peer_id, MAX(created_at) AS last_dm_at
    FROM (
      SELECT receiver_id AS peer_id, created_at
      FROM direct_messages
      WHERE sender_id = ?
      UNION ALL
      SELECT sender_id AS peer_id, created_at
      FROM direct_messages
      WHERE receiver_id = ?
    )
    GROUP BY peer_id
  )`;

const SHARE_RECIPIENTS_SELECT_COLUMNS = `SELECT
    u.id,
    u.nickname,
    u.avatar_seed,
    COALESCE(up.avatar_url, '') AS avatar_url,
    COALESCE(up.bio, '') AS bio,
    COALESCE(up.dm_policy, 'everyone') AS dm_policy,
    CASE WHEN oa.user_id IS NOT NULL THEN 1 ELSE 0 END AS is_official,
    COALESCE(oa.badge_label, '') AS official_badge,
    COALESCE(u.is_bot, 0) AS is_bot,
    CASE WHEN uf_out.following_id IS NOT NULL THEN 1 ELSE 0 END AS is_following,
    CASE WHEN uf_in.follower_id IS NOT NULL THEN 1 ELSE 0 END AS is_follower,
    dp.last_dm_at AS last_dm_at,
    CASE WHEN ub_out.blocked_id IS NOT NULL OR ub_in.blocker_id IS NOT NULL THEN 1 ELSE 0 END AS is_blocked`;

const SHARE_RECIPIENTS_COMMON_JOINS = `LEFT JOIN dm_peers dp ON dp.peer_id = u.id
  LEFT JOIN user_profiles up ON up.user_id = u.id
  LEFT JOIN official_accounts oa ON oa.user_id = u.id
  LEFT JOIN user_follows uf_out ON uf_out.follower_id = ? AND uf_out.following_id = u.id
  LEFT JOIN user_follows uf_in ON uf_in.follower_id = u.id AND uf_in.following_id = ?
  LEFT JOIN user_blocks ub_out ON ub_out.blocker_id = ?1 AND ub_out.blocked_id = u.id
  LEFT JOIN user_blocks ub_in ON ub_in.blocker_id = u.id AND ub_in.blocked_id = ?1`;

const SHARE_RECIPIENTS_ORDER_AND_LIMIT = `ORDER BY
    CASE WHEN dp.last_dm_at IS NOT NULL THEN 1 ELSE 0 END DESC,
    CASE WHEN uf_out.following_id IS NOT NULL AND uf_in.follower_id IS NOT NULL THEN 1 ELSE 0 END DESC,
    is_following DESC,
    is_follower DESC,
    dp.last_dm_at DESC,
    u.created_at DESC
  LIMIT ?`;

function buildShareRecipientsQuery(options: {
  extraCteSql?: string;
  fromClause: string;
  whereClause: string;
}): string {
  const cteSql = options.extraCteSql
    ? `WITH ${SHARE_RECIPIENTS_DM_PEERS_CTE},\n  ${options.extraCteSql}`
    : `WITH ${SHARE_RECIPIENTS_DM_PEERS_CTE}`;

  return `${cteSql}
  ${SHARE_RECIPIENTS_SELECT_COLUMNS}
  ${options.fromClause}
  ${SHARE_RECIPIENTS_COMMON_JOINS}
  ${options.whereClause}
  ${SHARE_RECIPIENTS_ORDER_AND_LIMIT}`;
}

export const SHARE_RECIPIENTS_QUERIES = {
  defaultCandidates: buildShareRecipientsQuery({
    extraCteSql: `candidates AS (
    SELECT peer_id AS user_id FROM dm_peers
    UNION
    SELECT following_id AS user_id FROM user_follows WHERE follower_id = ?
    UNION
    SELECT follower_id AS user_id FROM user_follows WHERE following_id = ?
    UNION
    SELECT id AS user_id FROM (
      SELECT id FROM users ORDER BY created_at DESC, id LIMIT ?
    )
  )`,
    fromClause: `FROM candidates c
  INNER JOIN users u ON u.id = c.user_id`,
    whereClause: 'WHERE u.id != ?',
  }),
  searchByNicknamePrefix: buildShareRecipientsQuery({
    fromClause: 'FROM users u',
    whereClause: `WHERE u.nickname_lower >= ?
    AND u.nickname_lower < ?
    AND u.id != ?`,
  }),
  searchByNicknameInfix: buildShareRecipientsQuery({
    fromClause: 'FROM users u',
    whereClause: `WHERE u.id != ?
    AND u.nickname_lower LIKE ? ESCAPE '\\'
    AND (u.nickname_lower < ? OR u.nickname_lower >= ?)`,
  }),
} as const;

export const messageRoutes = new Hono<AppEnv>();

messageRoutes.get('/privacy', async (c) => {
  const user = await getSessionUser(c);
  if (!user) {
    return c.json({ error: '请先登录' }, 401);
  }

  const row = await c.env.DB.prepare(
    'SELECT dm_policy, dm_read_receipts FROM user_profiles WHERE user_id = ? LIMIT 1',
  )
    .bind(user.id)
    .first<{ dm_policy?: string | null; dm_read_receipts?: number | null }>();

  return c.json({
    dmPolicy: normalizeDmPolicy(row?.dm_policy),
    dmReadReceipts: normalizeDmReadReceipts(row?.dm_read_receipts),
  });
});

messageRoutes.put('/privacy', async (c) => {
  const user = await getSessionUser(c);
  if (!user) {
    return c.json({ error: '请先登录' }, 401);
  }

  const body = await c.req
    .json<{ dmPolicy?: unknown; dmReadReceipts?: unknown }>()
    .catch(() => null);
  if (!body || typeof body !== 'object') {
    return c.json(
      { error: '私信接收权限参数无效，仅支持 everyone、following 或 none' },
      400,
    );
  }

  const hasPolicy = body.dmPolicy !== undefined;
  const hasReadReceipts = body.dmReadReceipts !== undefined;
  if (!hasPolicy && !hasReadReceipts) {
    return c.json(
      { error: '私信接收权限参数无效，仅支持 everyone、following 或 none' },
      400,
    );
  }
  if (hasPolicy && !isValidDmPolicy(body.dmPolicy)) {
    return c.json(
      { error: '私信接收权限参数无效，仅支持 everyone、following 或 none' },
      400,
    );
  }
  if (hasReadReceipts && !isValidDmReadReceipts(body.dmReadReceipts)) {
    return c.json({ error: '已读回执开关参数无效，仅支持布尔值' }, 400);
  }

  const nowIso = new Date().toISOString();
  const upsertStmt =
    hasPolicy && hasReadReceipts
      ? c.env.DB.prepare(
          `INSERT INTO user_profiles (user_id, avatar_url, bio, dm_policy, dm_read_receipts, updated_at)
           VALUES (?, '', '', ?, ?, ?)
           ON CONFLICT(user_id) DO UPDATE SET
             dm_policy = excluded.dm_policy,
             dm_read_receipts = excluded.dm_read_receipts,
             updated_at = excluded.updated_at`,
        ).bind(user.id, body.dmPolicy, body.dmReadReceipts ? 1 : 0, nowIso)
      : hasPolicy
        ? c.env.DB.prepare(
            `INSERT INTO user_profiles (user_id, avatar_url, bio, dm_policy, dm_read_receipts, updated_at)
             VALUES (?, '', '', ?, 1, ?)
             ON CONFLICT(user_id) DO UPDATE SET
               dm_policy = excluded.dm_policy,
               updated_at = excluded.updated_at`,
          ).bind(user.id, body.dmPolicy, nowIso)
        : c.env.DB.prepare(
            `INSERT INTO user_profiles (user_id, avatar_url, bio, dm_policy, dm_read_receipts, updated_at)
             VALUES (?, '', '', 'everyone', ?, ?)
             ON CONFLICT(user_id) DO UPDATE SET
               dm_read_receipts = excluded.dm_read_receipts,
               updated_at = excluded.updated_at`,
          ).bind(user.id, body.dmReadReceipts ? 1 : 0, nowIso);

  const [, selectRes] = await c.env.DB.batch([
    upsertStmt,
    c.env.DB.prepare(
      'SELECT dm_policy, dm_read_receipts FROM user_profiles WHERE user_id = ? LIMIT 1',
    ).bind(user.id),
  ]);

  const savedRow = selectRes?.results?.[0] as
    | { dm_policy?: string | null; dm_read_receipts?: number | null }
    | undefined;

  return c.json({
    ok: true,
    dmPolicy: normalizeDmPolicy(
      savedRow?.dm_policy ?? (hasPolicy ? body.dmPolicy : undefined),
    ),
    dmReadReceipts: normalizeDmReadReceipts(
      savedRow?.dm_read_receipts ??
        (hasReadReceipts ? body.dmReadReceipts : undefined),
    ),
  });
});

messageRoutes.get('/share-recipients', async (c) => {
  const user = await getSessionUser(c);
  if (!user) {
    return c.json({ error: '请先登录' }, 401);
  }

  const q = (c.req.query('q') || '').trim().slice(0, 30);
  const limitRaw = c.req.query('limit');
  const limit = limitRaw !== undefined ? Number(limitRaw) : 15;

  if (limitRaw === '' || !Number.isInteger(limit) || limit < 1 || limit > 30) {
    return c.json({ error: 'limit 参数需为 1 到 30 的整数' }, 400);
  }

  let recipientRows: ShareRecipientRow[];
  if (q) {
    const qLower = q.toLowerCase();
    const prefixUpper = `${qLower}${UNICODE_PREFIX_UPPER_SUFFIX}`;
    const prefixRes = await c.env.DB.prepare(
      SHARE_RECIPIENTS_QUERIES.searchByNicknamePrefix,
    )
      .bind(
        user.id,
        user.id,
        user.id,
        user.id,
        qLower,
        prefixUpper,
        user.id,
        limit,
      )
      .all<ShareRecipientRow>();
    recipientRows = prefixRes.results ?? [];

    if (recipientRows.length < limit) {
      const remaining = limit - recipientRows.length;
      const likePattern = `%${escapeSqlLike(qLower)}%`;
      const infixRes = await c.env.DB.prepare(
        SHARE_RECIPIENTS_QUERIES.searchByNicknameInfix,
      )
        .bind(
          user.id,
          user.id,
          user.id,
          user.id,
          user.id,
          likePattern,
          qLower,
          prefixUpper,
          remaining,
        )
        .all<ShareRecipientRow>();
      recipientRows = [...recipientRows, ...(infixRes.results ?? [])];
    }
  } else {
    const defaultRes = await c.env.DB.prepare(
      SHARE_RECIPIENTS_QUERIES.defaultCandidates,
    )
      .bind(
        user.id,
        user.id,
        user.id,
        user.id,
        limit + 1,
        user.id,
        user.id,
        user.id,
        limit,
      )
      .all<ShareRecipientRow>();
    recipientRows = defaultRes.results ?? [];
  }

  return c.json({
    recipients: recipientRows.map((r) => {
      const isOfficial = Boolean(r.is_official);
      const isFollowing = Boolean(r.is_following);
      const isFollower = Boolean(r.is_follower);
      const permission = evaluateDmPermission({
        dmPolicy: normalizeDmPolicy(r.dm_policy),
        recipientFollowsSender: isFollower,
        isBlocked: Boolean(r.is_blocked),
      });
      return {
        id: r.id,
        nickname: r.nickname,
        avatarSeed: r.avatar_seed,
        avatarUrl: r.avatar_url ?? '',
        bio: r.bio ?? '',
        isOfficial,
        ...(isOfficial ? { officialBadge: r.official_badge || '官方' } : {}),
        ...(r.is_bot ? { isBot: true } : {}),
        isFollowing,
        isFollower,
        isMutualFollow: isFollowing && isFollower,
        hasConversation: Boolean(r.last_dm_at),
        canMessage: permission.canMessage,
        dmBlockedReason: permission.reason,
      };
    }),
  });
});

function parseDmPaginationParams(
  c: Context<AppEnv>,
  defaultLimit = 50,
  maxLimit = 100,
):
  | { ok: true; limit: number; offset: number }
  | { ok: false; response: Response } {
  const limitRaw = c.req.query('limit');
  const offsetRaw = c.req.query('offset');
  const limit = limitRaw !== undefined ? Number(limitRaw) : defaultLimit;
  const offset = offsetRaw !== undefined ? Number(offsetRaw) : 0;

  if (
    limitRaw === '' ||
    offsetRaw === '' ||
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > maxLimit ||
    !Number.isInteger(offset) ||
    offset < 0
  ) {
    return { ok: false, response: c.json({ error: '分页参数无效' }, 400) };
  }

  return { ok: true, limit, offset };
}

function buildDmVisibleToUserClause(alias?: string): string {
  const prefix = alias ? `${alias}.` : '';
  return `((${prefix}sender_id = ? AND ${prefix}deleted_by_sender = 0) OR (${prefix}receiver_id = ? AND ${prefix}deleted_by_receiver = 0))`;
}

function parseDmUnreadFilterParams(
  c: Context<AppEnv>,
): { ok: true; unreadOnly: boolean } | { ok: false; response: Response } {
  const unreadOnlyRaw = c.req.query('unreadOnly');
  const readStateRaw = c.req.query('readState');

  let parsedUnreadOnly: boolean | null = null;
  if (unreadOnlyRaw !== undefined && unreadOnlyRaw !== '') {
    if (unreadOnlyRaw === '1' || unreadOnlyRaw === 'true') {
      parsedUnreadOnly = true;
    } else if (unreadOnlyRaw === '0' || unreadOnlyRaw === 'false') {
      parsedUnreadOnly = false;
    } else {
      return {
        ok: false,
        response: c.json(
          { error: 'unreadOnly 参数无效，仅支持 1/0 或 true/false' },
          400,
        ),
      };
    }
  }

  let parsedReadState: boolean | null = null;
  if (readStateRaw !== undefined && readStateRaw !== '') {
    if (readStateRaw === 'unread') {
      parsedReadState = true;
    } else if (readStateRaw === 'all') {
      parsedReadState = false;
    } else {
      return {
        ok: false,
        response: c.json(
          { error: 'readState 参数无效，仅支持 unread 或 all' },
          400,
        ),
      };
    }
  }

  if (
    parsedUnreadOnly !== null &&
    parsedReadState !== null &&
    parsedUnreadOnly !== parsedReadState
  ) {
    return {
      ok: false,
      response: c.json({ error: 'unreadOnly 与 readState 参数冲突' }, 400),
    };
  }

  return {
    ok: true,
    unreadOnly: parsedUnreadOnly ?? parsedReadState ?? false,
  };
}

messageRoutes.get('/conversations', async (c) => {
  const user = await getSessionUser(c);
  if (!user) {
    return c.json({ error: '请先登录' }, 401);
  }

  const boxRaw = c.req.query('box');
  let box: DmConversationBox = 'inbox';
  if (boxRaw !== undefined && boxRaw !== '') {
    if (!isValidDmConversationBox(boxRaw)) {
      return c.json({ error: 'box 参数无效，仅支持 inbox 或 requests' }, 400);
    }
    box = boxRaw;
  }

  const unreadFilter = parseDmUnreadFilterParams(c);
  if (!unreadFilter.ok) {
    return unreadFilter.response;
  }
  const { unreadOnly } = unreadFilter;

  const pagination = parseDmPaginationParams(c);
  if (!pagination.ok) {
    return pagination.response;
  }
  const { limit, offset } = pagination;

  const querySql =
    box === 'requests'
      ? unreadOnly
        ? DM_UNREAD_REQUEST_CONVERSATIONS_QUERY
        : DM_REQUEST_CONVERSATIONS_QUERY
      : unreadOnly
        ? DM_UNREAD_CONVERSATIONS_QUERY
        : DM_CONVERSATIONS_QUERY;
  const needsFallbackUnread = box === 'requests' || unreadOnly || offset > 0;
  const conversationsStmt = unreadOnly
    ? c.env.DB.prepare(querySql).bind(user.id, limit, offset)
    : c.env.DB.prepare(querySql).bind(user.id, user.id, user.id, limit, offset);
  const batchStatements: D1PreparedStatement[] = [
    conversationsStmt,
    buildDmRequestCountStatement(c.env.DB, user.id),
  ];
  if (needsFallbackUnread) {
    batchStatements.push(buildMessagesUnreadCountStatement(c.env.DB, user.id));
  }

  const batchResults = await c.env.DB.batch(batchStatements);
  const rows =
    (batchResults[0]?.results as DmConversationRow[] | undefined) ?? [];
  const requestCountRow =
    (batchResults[1]?.results?.[0] as { cnt?: number } | undefined) ?? null;
  const requestCount = Number(requestCountRow?.cnt ?? 0);

  const totalConversations =
    rows.length > 0 ? Number(rows[0].total_conversations ?? rows.length) : 0;
  const hasMore = rows.length > 0 && offset + rows.length < totalConversations;
  const fallbackUnreadRow = needsFallbackUnread
    ? ((batchResults[2]?.results?.[0] as { cnt?: number } | undefined) ?? null)
    : null;
  const totalUnread =
    box === 'requests' || unreadOnly
      ? Number(fallbackUnreadRow?.cnt ?? 0)
      : rows.length > 0
        ? Number(rows[0].total_unread ?? 0)
        : offset > 0
          ? Number(fallbackUnreadRow?.cnt ?? 0)
          : 0;

  const conversations = rows.map(serializeDmConversationRow);

  return c.json({
    conversations,
    totalUnread,
    requestCount,
    hasMore,
    box,
    unreadOnly,
  });
});

interface DmSearchMessageRow {
  id: string;
  sender_id: string;
  receiver_id: string;
  content: string;
  images_json: string | null;
  created_at: string;
  shared_post_id: string | null;
  request_status: string | null;
  is_muted: number;
  peer_id: string;
  peer_nickname: string;
  peer_avatar_seed: string;
  peer_avatar_url: string;
  peer_bio: string;
  peer_is_bot?: number;
}

function parseDmSearchCursor(
  raw: string,
): { createdAt: string; id: string } | null {
  const sep = raw.indexOf('|');
  if (sep <= 0 || sep === raw.length - 1) return null;
  const createdAt = raw.slice(0, sep);
  const id = raw.slice(sep + 1);
  if (!createdAt || !id || id.includes('|')) return null;
  return { createdAt, id };
}

function buildDmBoxFilterClause(
  box: DmConversationBox | null,
  alias = 'dcs',
): string {
  if (box === 'requests') {
    return `${alias}.request_status = 'request'`;
  }
  if (box === 'inbox') {
    return `(${alias}.request_status IS NULL OR ${alias}.request_status = 'accepted')`;
  }
  return `(${alias}.request_status IS NULL OR ${alias}.request_status != 'declined')`;
}

const DM_THREAD_SELECT_FROM = `SELECT dm.id, dm.conversation_key, dm.sender_id, dm.receiver_id, dm.content,
              dm.images_json, dm.reply_to_message_id, dm.recalled_at, dm.is_read, dm.created_at,
              rdm.id AS reply_target_id,
              rdm.sender_id AS reply_target_sender_id,
              rdm.receiver_id AS reply_target_receiver_id,
              rdm.content AS reply_target_content,
              rdm.images_json AS reply_target_images_json,
              rdm.recalled_at AS reply_target_recalled_at,
              rdm.deleted_by_sender AS reply_target_deleted_by_sender,
              rdm.deleted_by_receiver AS reply_target_deleted_by_receiver,
              ru.nickname AS reply_target_sender_nickname,
              rdmps.post_id AS reply_target_shared_post_id,
              dmps.post_id AS shared_post_id,
              p.id AS post_exists_id,
              ${buildContentPreviewSqlExpr('p.content', 'post_content', CONTENT_PREVIEW_140_SQL_PREFIX_CHARS)},
              p.image_url AS post_image_url,
              p.visibility AS post_visibility,
              p.content_warning AS post_content_warning,
              COALESCE(p.self_labels_json, '[]') AS post_self_labels_json,
              p.is_sensitive AS post_is_sensitive,
              p.created_at AS post_created_at,
              pu.id AS post_author_id,
              pu.nickname AS post_author_nickname,
              pu.avatar_seed AS post_author_avatar_seed,
              COALESCE(pup.avatar_url, '') AS post_author_avatar_url,
              CASE WHEN poa.user_id IS NOT NULL THEN 1 ELSE 0 END AS post_author_is_official,
              COALESCE(poa.badge_label, '') AS post_author_official_badge,
              COALESCE(pu.is_bot, 0) AS post_author_is_bot,
              CASE
                WHEN p.id IS NOT NULL AND p.author_id != ? AND (
                  EXISTS (
                    SELECT 1 FROM user_blocks ub
                    WHERE ub.blocker_id = ? AND ub.blocked_id = p.author_id
                  )
                  OR EXISTS (
                    SELECT 1 FROM user_blocks ub
                    WHERE ub.blocker_id = p.author_id AND ub.blocked_id = ?
                  )
                ) THEN 1
                ELSE 0
              END AS post_author_blocked,
              CASE
                WHEN p.id IS NOT NULL AND p.visibility = 'followers' AND p.author_id != ? AND EXISTS (
                  SELECT 1 FROM user_follows uf
                  WHERE uf.follower_id = ? AND uf.following_id = p.author_id
                ) THEN 1
                ELSE 0
              END AS post_viewer_follows_author,
              CASE
                WHEN p.id IS NOT NULL AND p.visibility = 'followers' AND p.author_id != ? AND EXISTS (
                  SELECT 1 FROM post_mentions pm
                  WHERE pm.post_id = p.id AND pm.mentioned_user_id = ?
                ) THEN 1
                ELSE 0
              END AS post_viewer_is_mentioned
       FROM direct_messages dm
       LEFT JOIN direct_messages rdm
         ON rdm.id = dm.reply_to_message_id
        AND rdm.conversation_key = dm.conversation_key
       LEFT JOIN users ru ON ru.id = rdm.sender_id
       LEFT JOIN direct_message_post_shares rdmps ON rdmps.message_id = rdm.id
       LEFT JOIN direct_message_post_shares dmps ON dmps.message_id = dm.id
       LEFT JOIN posts p ON p.id = dmps.post_id
       LEFT JOIN users pu ON pu.id = p.author_id
       LEFT JOIN user_profiles pup ON pup.user_id = pu.id
       LEFT JOIN official_accounts poa ON poa.user_id = pu.id`;

export function canUseDmFts5Search(terms: readonly string[]): boolean {
  return (
    terms.length > 0 && terms.every((term) => Array.from(term).length >= 3)
  );
}

export function buildDmFts5MatchQuery(terms: readonly string[]): string {
  return terms.map((term) => `"${term.replaceAll('"', '""')}"`).join(' AND ');
}

function buildDmSearchSelectColumns(msgAlias: string): string {
  return `SELECT
             ${msgAlias}.id,
             ${msgAlias}.sender_id,
             ${msgAlias}.receiver_id,
             ${msgAlias}.content,
             ${msgAlias}.images_json,
             ${msgAlias}.created_at,
             dmps.post_id AS shared_post_id,
             COALESCE(dcs.request_status, 'accepted') AS request_status,
             CASE WHEN dcs.muted_at IS NOT NULL THEN 1 ELSE 0 END AS is_muted,
             u.id AS peer_id,
             u.nickname AS peer_nickname,
             u.avatar_seed AS peer_avatar_seed,
             COALESCE(up.avatar_url, '') AS peer_avatar_url,
             COALESCE(up.bio, '') AS peer_bio,
             COALESCE(u.is_bot, 0) AS peer_is_bot`;
}

function buildDmSearchMessagesStatement(
  db: D1Database,
  params: {
    userId: string;
    peerId: string;
    useFts5: boolean;
    ftsMatchQuery: string;
    likePatterns: readonly string[];
    contentLikeClause: string;
    boxClause: string;
    cursor: { createdAt: string; id: string } | null;
    limit: number;
  },
): D1PreparedStatement {
  const {
    userId,
    peerId,
    useFts5,
    ftsMatchQuery,
    likePatterns,
    contentLikeClause,
    boxClause,
    cursor,
    limit,
  } = params;
  const cursorClause = cursor ? ' AND (dm.created_at, dm.id) < (?, ?)' : '';
  const cursorBinds = cursor ? [cursor.createdAt, cursor.id] : [];

  if (!peerId && !useFts5) {
    return db
      .prepare(
        `WITH visible_messages AS (
           SELECT
             dm.id,
             dm.sender_id,
             dm.receiver_id,
             dm.content,
             dm.images_json,
             dm.created_at,
             dm.receiver_id AS peer_id
           FROM direct_messages dm
           WHERE dm.sender_id = ?
             AND dm.deleted_by_sender = 0
             AND dm.recalled_at IS NULL
             AND ${contentLikeClause}
             ${cursorClause}
           UNION ALL
           SELECT
             dm.id,
             dm.sender_id,
             dm.receiver_id,
             dm.content,
             dm.images_json,
             dm.created_at,
             dm.sender_id AS peer_id
           FROM direct_messages dm
           WHERE dm.receiver_id = ?
             AND dm.deleted_by_receiver = 0
             AND dm.recalled_at IS NULL
             AND ${contentLikeClause}
             ${cursorClause}
         )
         ${buildDmSearchSelectColumns('vm')}
         FROM visible_messages vm
         LEFT JOIN direct_message_post_shares dmps ON dmps.message_id = vm.id
         INNER JOIN users u ON u.id = vm.peer_id
         LEFT JOIN user_profiles up ON up.user_id = u.id
         LEFT JOIN dm_conversation_states dcs ON dcs.user_id = ? AND dcs.peer_id = u.id
         WHERE NOT EXISTS (
           SELECT 1 FROM user_blocks ub
           WHERE ub.blocker_id = ? AND ub.blocked_id = u.id
         )
           AND ${boxClause}
         ORDER BY vm.created_at DESC, vm.id DESC
         LIMIT ?`,
      )
      .bind(
        userId,
        ...likePatterns,
        ...cursorBinds,
        userId,
        ...likePatterns,
        ...cursorBinds,
        userId,
        userId,
        limit + 1,
      );
  }

  const fromClause = useFts5
    ? `FROM direct_messages_fts
       INNER JOIN direct_messages dm ON dm.rowid = direct_messages_fts.rowid`
    : 'FROM direct_messages dm';
  const peerJoinClause = peerId
    ? 'INNER JOIN users u ON u.id = ?'
    : 'INNER JOIN users u ON u.id = CASE WHEN dm.sender_id = ? THEN dm.receiver_id ELSE dm.sender_id END';

  const whereClauses: string[] = [];
  const binds: unknown[] = [peerId || userId, userId];

  if (useFts5) {
    whereClauses.push('direct_messages_fts MATCH ?');
    binds.push(ftsMatchQuery);
  }
  if (peerId) {
    whereClauses.push('dm.conversation_key = ?');
    binds.push(buildConversationKey(userId, peerId));
  }

  whereClauses.push(
    buildDmVisibleToUserClause('dm'),
    'dm.recalled_at IS NULL',
    `NOT EXISTS (
      SELECT 1 FROM user_blocks ub
      WHERE ub.blocker_id = ? AND ub.blocked_id = u.id
    )`,
    boxClause,
  );
  binds.push(userId, userId, userId);

  if (!useFts5) {
    whereClauses.push(contentLikeClause);
    binds.push(...likePatterns);
  }
  if (cursor) {
    whereClauses.push('(dm.created_at, dm.id) < (?, ?)');
    binds.push(cursor.createdAt, cursor.id);
  }
  binds.push(limit + 1);

  return db
    .prepare(
      `${buildDmSearchSelectColumns('dm')}
       ${fromClause}
       LEFT JOIN direct_message_post_shares dmps ON dmps.message_id = dm.id
       ${peerJoinClause}
       LEFT JOIN user_profiles up ON up.user_id = u.id
       LEFT JOIN dm_conversation_states dcs ON dcs.user_id = ? AND dcs.peer_id = u.id
       WHERE ${whereClauses.join('\n         AND ')}
       ORDER BY dm.created_at DESC, dm.id DESC
       LIMIT ?`,
    )
    .bind(...binds);
}

messageRoutes.get('/search', async (c) => {
  const user = await getSessionUser(c);
  if (!user) {
    return c.json({ error: '请先登录' }, 401);
  }

  const rawQuery = (c.req.query('q') ?? '').trim();
  if (!rawQuery) {
    return c.json({ error: '请输入搜索关键词' }, 400);
  }
  if (rawQuery.length > DM_SEARCH_MAX_QUERY_LENGTH) {
    return c.json(
      { error: `搜索关键词不能超过 ${DM_SEARCH_MAX_QUERY_LENGTH} 个字符` },
      400,
    );
  }

  const terms = parseDmSearchTerms(rawQuery);
  if (terms.length === 0) {
    return c.json({ error: '请输入搜索关键词' }, 400);
  }

  const peerIdRaw = c.req.query('peerId');
  const peerId = peerIdRaw !== undefined ? peerIdRaw.trim() : '';
  if (peerIdRaw !== undefined && !peerId) {
    return c.json({ error: 'peerId 参数无效' }, 400);
  }
  if (peerId && peerId === user.id) {
    return c.json({ error: '不能搜索与自己的私信会话' }, 400);
  }

  const boxRaw = c.req.query('box');
  let box: DmConversationBox | null = null;
  if (boxRaw !== undefined && boxRaw !== '') {
    if (!isValidDmConversationBox(boxRaw)) {
      return c.json({ error: 'box 参数无效，仅支持 inbox 或 requests' }, 400);
    }
    box = boxRaw;
  } else if (!peerId) {
    box = 'inbox';
  }

  const limitRaw = c.req.query('limit');
  const limit =
    limitRaw !== undefined ? Number(limitRaw) : DM_SEARCH_DEFAULT_LIMIT;
  if (
    limitRaw === '' ||
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > DM_SEARCH_MAX_LIMIT
  ) {
    return c.json(
      { error: `limit 参数需为 1 到 ${DM_SEARCH_MAX_LIMIT} 的整数` },
      400,
    );
  }

  const cursorRaw = c.req.query('cursor');
  let cursor: { createdAt: string; id: string } | null = null;
  if (cursorRaw !== undefined && cursorRaw !== '') {
    cursor = parseDmSearchCursor(cursorRaw);
    if (!cursor) {
      return c.json({ error: 'cursor 参数无效' }, 400);
    }
  }

  const useFts5 = canUseDmFts5Search(terms);
  const ftsMatchQuery = useFts5 ? buildDmFts5MatchQuery(terms) : '';
  const likePatterns = terms.map(
    (term) => `%${escapeSqlLike(term.toLowerCase())}%`,
  );
  const contentLikeClause = likePatterns
    .map(() => "LOWER(dm.content) LIKE ? ESCAPE '\\'")
    .join(' AND ');
  const boxClause = buildDmBoxFilterClause(box, 'dcs');

  const messagesStmt = buildDmSearchMessagesStatement(c.env.DB, {
    userId: user.id,
    peerId,
    useFts5,
    ftsMatchQuery,
    likePatterns,
    contentLikeClause,
    boxClause,
    cursor,
    limit,
  });

  let messageRows: DmSearchMessageRow[] = [];
  let conversationRows: DmConversationRow[] = [];

  if (!peerId && !cursor) {
    const nicknameLikeClause = likePatterns
      .map(() => "u.nickname_lower LIKE ? ESCAPE '\\'")
      .join(' AND ');
    const conversationsStmt = c.env.DB.prepare(
      buildDmSearchConversationsQuery(box, nicknameLikeClause, boxClause),
    ).bind(user.id, ...likePatterns);

    const [msgRes, convRes] = await c.env.DB.batch([
      messagesStmt,
      conversationsStmt,
    ]);
    messageRows = (msgRes?.results as DmSearchMessageRow[] | undefined) ?? [];
    conversationRows =
      (convRes?.results as DmConversationRow[] | undefined) ?? [];
  } else {
    const msgRes = await messagesStmt.all<DmSearchMessageRow>();
    messageRows = msgRes.results ?? [];
  }

  const hasMore = messageRows.length > limit;
  const pageRows = hasMore ? messageRows.slice(0, limit) : messageRows;
  const lastRow = pageRows[pageRows.length - 1];
  const nextCursor =
    hasMore && lastRow ? `${lastRow.created_at}|${lastRow.id}` : null;

  const conversations = conversationRows.map(serializeDmConversationRow);

  const messages = pageRows.map((row) => ({
    id: row.id,
    peer: {
      id: row.peer_id,
      nickname: row.peer_nickname,
      avatarSeed: row.peer_avatar_seed,
      avatarUrl: row.peer_avatar_url ?? '',
      bio: row.peer_bio ?? '',
      ...(row.peer_is_bot ? { isBot: true } : {}),
    },
    senderId: row.sender_id,
    receiverId: row.receiver_id,
    content: row.content,
    imagesCount: parseDmImagesJson(row.images_json).length,
    sharedPostId: row.shared_post_id ?? null,
    createdAt: row.created_at,
    requestStatus: normalizeDmRequestStatus(row.request_status),
    muted: Boolean(row.is_muted),
  }));

  return c.json({
    query: rawQuery,
    terms,
    box,
    peerId: peerId || null,
    conversations,
    messages,
    hasMore,
    nextCursor,
  });
});

interface DmThreadReactionRow {
  message_id: string;
  emoji: string;
  user_id: string;
}

interface DmThreadSliceSpec {
  convKey: string;
  userId: string;
  anchor?: { createdAt: string; id: string; op: '<' | '<=' | '>' };
  order: 'ASC' | 'DESC';
  limit: number;
  offset?: number;
}

const DM_VISIBLE_TO_USER_DM_CLAUSE = buildDmVisibleToUserClause('dm');
const DM_VISIBLE_TO_USER_UNQUALIFIED_CLAUSE = buildDmVisibleToUserClause();

function buildDmThreadSliceClause(
  spec: DmThreadSliceSpec,
  limitOverride?: number,
): { clauseSql: string; binds: unknown[] } {
  const effectiveLimit = limitOverride ?? spec.limit;
  const binds: unknown[] = [spec.convKey, spec.userId, spec.userId];
  let anchorSql = '';
  if (spec.anchor) {
    const timeOp = spec.anchor.op === '>' ? '>' : '<';
    anchorSql = `\n             AND (dm.created_at ${timeOp} ? OR (dm.created_at = ? AND dm.id ${spec.anchor.op} ?))`;
    binds.push(spec.anchor.createdAt, spec.anchor.createdAt, spec.anchor.id);
  }
  binds.push(effectiveLimit);
  let offsetSql = '';
  if (spec.offset !== undefined) {
    offsetSql = ' OFFSET ?';
    binds.push(spec.offset);
  }
  const clauseSql = `WHERE dm.conversation_key = ?
             AND ${DM_VISIBLE_TO_USER_DM_CLAUSE}${anchorSql}
           ORDER BY dm.created_at ${spec.order}, dm.id ${spec.order}
           LIMIT ?${offsetSql}`;
  return { clauseSql, binds };
}

function buildDmThreadMessagesStatement(
  db: D1Database,
  viewerThreadBinds: readonly string[],
  spec: DmThreadSliceSpec,
  probeExtra = false,
): D1PreparedStatement {
  const { clauseSql, binds } = buildDmThreadSliceClause(
    spec,
    probeExtra ? spec.limit + 1 : spec.limit,
  );
  return db
    .prepare(`${DM_THREAD_SELECT_FROM}\n           ${clauseSql}`)
    .bind(...viewerThreadBinds, ...binds);
}

function buildDmThreadReactionsStatement(
  db: D1Database,
  slices: readonly DmThreadSliceSpec[],
): D1PreparedStatement {
  const binds: unknown[] = [];
  const subqueries = slices.map((slice) => {
    const { clauseSql, binds: sliceBinds } = buildDmThreadSliceClause(slice);
    binds.push(...sliceBinds);
    return `SELECT dm.id
             FROM direct_messages dm
             ${clauseSql}`;
  });
  const inClause =
    subqueries.length === 1
      ? subqueries[0]
      : subqueries
          .map((subquery) => `SELECT id FROM (\n${subquery}\n             )`)
          .join('\n             UNION ALL\n             ');
  return db
    .prepare(
      `SELECT r.message_id, r.emoji, r.user_id
       FROM direct_message_reactions r
       WHERE r.message_id IN (
         ${inClause}
       )
       ORDER BY r.created_at ASC`,
    )
    .bind(...binds);
}

function unpackDmThreadMetaResults(metaResults: readonly D1Result<unknown>[]) {
  const [
    peerRes,
    blockedByMeRes,
    hasBlockedMeRes,
    peerFollowsMeRes,
    convStateRes,
    countRes,
  ] = metaResults;
  const peer = (peerRes?.results?.[0] as PeerRow | undefined) ?? null;
  const blockState = {
    isBlockedByMe: Boolean(
      (blockedByMeRes?.results?.[0] as { ok: number } | undefined)?.ok,
    ),
    hasBlockedMe: Boolean(
      (hasBlockedMeRes?.results?.[0] as { ok: number } | undefined)?.ok,
    ),
  };
  const peerFollowsMe = Boolean(
    (peerFollowsMeRes?.results?.[0] as { ok: number } | undefined)?.ok,
  );
  const convStateRow =
    (convStateRes?.results?.[0] as
      | { request_status?: string | null; muted_at?: string | null }
      | undefined) ?? null;
  const countRow =
    (countRes?.results?.[0] as { total: number } | undefined) ?? null;
  const total = Number(countRow?.total ?? 0);
  return { peer, blockState, peerFollowsMe, convStateRow, total };
}

messageRoutes.get('/with/:peerId', async (c) => {
  const user = await getSessionUser(c);
  if (!user) {
    return c.json({ error: '请先登录' }, 401);
  }

  const peerId = c.req.param('peerId');
  if (peerId === user.id) {
    return c.json({ error: '不能与自己建立私信会话' }, 400);
  }

  const pagination = parseDmPaginationParams(c);
  if (!pagination.ok) {
    return pagination.response;
  }
  const { limit, offset } = pagination;

  const aroundMessageIdRaw = c.req.query('aroundMessageId');
  const beforeMessageIdRaw = c.req.query('beforeMessageId');
  const afterMessageIdRaw = c.req.query('afterMessageId');

  const aroundMessageId =
    aroundMessageIdRaw !== undefined ? aroundMessageIdRaw.trim() : undefined;
  const beforeMessageId =
    beforeMessageIdRaw !== undefined ? beforeMessageIdRaw.trim() : undefined;
  const afterMessageId =
    afterMessageIdRaw !== undefined ? afterMessageIdRaw.trim() : undefined;

  if (
    (aroundMessageIdRaw !== undefined && !aroundMessageId) ||
    (beforeMessageIdRaw !== undefined && !beforeMessageId) ||
    (afterMessageIdRaw !== undefined && !afterMessageId)
  ) {
    return c.json({ error: '定位消息参数无效' }, 400);
  }

  const anchorModesCount = [
    aroundMessageId,
    beforeMessageId,
    afterMessageId,
  ].filter(Boolean).length;
  if (anchorModesCount > 1) {
    return c.json(
      {
        error:
          'aroundMessageId、beforeMessageId 与 afterMessageId 不能同时传入',
      },
      400,
    );
  }

  const convKey = buildConversationKey(user.id, peerId);
  const viewerThreadBinds = [
    user.id,
    user.id,
    user.id,
    user.id,
    user.id,
    user.id,
    user.id,
  ];

  const metaStatements: D1PreparedStatement[] = [
    c.env.DB.prepare(
      `SELECT u.id, u.nickname, u.avatar_seed,
              COALESCE(up.avatar_url, '') AS avatar_url,
              COALESCE(up.bio, '') AS bio,
              COALESCE(up.dm_policy, 'everyone') AS dm_policy,
              COALESCE(up.dm_read_receipts, 1) AS dm_read_receipts,
              CASE WHEN oa.user_id IS NOT NULL THEN 1 ELSE 0 END AS is_official,
              COALESCE(oa.badge_label, '') AS official_badge,
              COALESCE(u.is_bot, 0) AS is_bot
       FROM users u
       LEFT JOIN user_profiles up ON up.user_id = u.id
       LEFT JOIN official_accounts oa ON oa.user_id = u.id
       WHERE u.id = ?
       LIMIT 1`,
    ).bind(peerId),
    c.env.DB.prepare(
      'SELECT 1 AS ok FROM user_blocks WHERE blocker_id = ? AND blocked_id = ? LIMIT 1',
    ).bind(user.id, peerId),
    c.env.DB.prepare(
      'SELECT 1 AS ok FROM user_blocks WHERE blocker_id = ? AND blocked_id = ? LIMIT 1',
    ).bind(peerId, user.id),
    c.env.DB.prepare(
      'SELECT 1 AS ok FROM user_follows WHERE follower_id = ? AND following_id = ? LIMIT 1',
    ).bind(peerId, user.id),
    c.env.DB.prepare(
      'SELECT request_status, muted_at FROM dm_conversation_states WHERE user_id = ? AND peer_id = ? LIMIT 1',
    ).bind(user.id, peerId),
    c.env.DB.prepare(
      `SELECT COUNT(*) AS total
       FROM direct_messages
       WHERE conversation_key = ?
         AND ${DM_VISIBLE_TO_USER_UNQUALIFIED_CLAUSE}`,
    ).bind(convKey, user.id, user.id),
  ];

  let meta: ReturnType<typeof unpackDmThreadMetaResults>;
  let chronologicalRows: DmThreadRow[] = [];
  let fetchedReactionRows: DmThreadReactionRow[] = [];
  let hasOlder = false;
  let hasNewer = false;

  const targetAnchorId = aroundMessageId ?? beforeMessageId ?? afterMessageId;

  if (targetAnchorId) {
    const preflightBatch = await c.env.DB.batch([
      ...metaStatements,
      c.env.DB.prepare(
        `SELECT id, created_at
         FROM direct_messages
         WHERE id = ?
           AND conversation_key = ?
           AND ${DM_VISIBLE_TO_USER_UNQUALIFIED_CLAUSE}
         LIMIT 1`,
      ).bind(targetAnchorId, convKey, user.id, user.id),
    ]);

    meta = unpackDmThreadMetaResults(preflightBatch);
    if (!meta.peer) {
      return c.json({ error: '用户不存在' }, 404);
    }

    const anchorRow =
      (preflightBatch[6]?.results?.[0] as
        | { id: string; created_at: string }
        | undefined) ?? null;
    if (!anchorRow) {
      return c.json({ error: '消息不存在或已被删除' }, 404);
    }

    if (aroundMessageId) {
      const beforeLimit = Math.floor((limit - 1) / 2);
      const afterLimit = limit - 1 - beforeLimit;
      const olderPlusAnchorLimit = beforeLimit + 1;

      const olderSlice: DmThreadSliceSpec = {
        convKey,
        userId: user.id,
        anchor: { createdAt: anchorRow.created_at, id: anchorRow.id, op: '<=' },
        order: 'DESC',
        limit: olderPlusAnchorLimit,
      };
      const newerSlice: DmThreadSliceSpec = {
        convKey,
        userId: user.id,
        anchor: { createdAt: anchorRow.created_at, id: anchorRow.id, op: '>' },
        order: 'ASC',
        limit: afterLimit,
      };

      const [olderAndAnchorRes, newerRes, reactRes] = await c.env.DB.batch([
        buildDmThreadMessagesStatement(
          c.env.DB,
          viewerThreadBinds,
          olderSlice,
          true,
        ),
        buildDmThreadMessagesStatement(
          c.env.DB,
          viewerThreadBinds,
          newerSlice,
          true,
        ),
        buildDmThreadReactionsStatement(c.env.DB, [olderSlice, newerSlice]),
      ]);

      const rawOlderAndAnchor =
        (olderAndAnchorRes?.results as DmThreadRow[] | undefined) ?? [];
      hasOlder = rawOlderAndAnchor.length > olderPlusAnchorLimit;
      const olderAndAnchorPage = hasOlder
        ? rawOlderAndAnchor.slice(0, olderPlusAnchorLimit)
        : rawOlderAndAnchor;

      const rawNewer = (newerRes?.results as DmThreadRow[] | undefined) ?? [];
      hasNewer = rawNewer.length > afterLimit;
      const newerPage = hasNewer ? rawNewer.slice(0, afterLimit) : rawNewer;

      chronologicalRows = [...olderAndAnchorPage.reverse(), ...newerPage];
      fetchedReactionRows =
        (reactRes?.results as DmThreadReactionRow[] | undefined) ?? [];
    } else {
      const isBefore = Boolean(beforeMessageId);
      const slice: DmThreadSliceSpec = {
        convKey,
        userId: user.id,
        anchor: {
          createdAt: anchorRow.created_at,
          id: anchorRow.id,
          op: isBefore ? '<' : '>',
        },
        order: isBefore ? 'DESC' : 'ASC',
        limit,
      };

      const [rowsRes, reactRes] = await c.env.DB.batch([
        buildDmThreadMessagesStatement(
          c.env.DB,
          viewerThreadBinds,
          slice,
          true,
        ),
        buildDmThreadReactionsStatement(c.env.DB, [slice]),
      ]);

      const rawRows = (rowsRes?.results as DmThreadRow[] | undefined) ?? [];
      const hasMoreInDirection = rawRows.length > limit;
      const pageRows = hasMoreInDirection ? rawRows.slice(0, limit) : rawRows;
      if (isBefore) {
        hasOlder = hasMoreInDirection;
        chronologicalRows = [...pageRows].reverse();
        hasNewer = true;
      } else {
        hasNewer = hasMoreInDirection;
        chronologicalRows = pageRows;
        hasOlder = true;
      }
      fetchedReactionRows =
        (reactRes?.results as DmThreadReactionRow[] | undefined) ?? [];
    }
  } else {
    const offsetSlice: DmThreadSliceSpec = {
      convKey,
      userId: user.id,
      order: 'DESC',
      limit,
      offset,
    };
    const defaultBatch = await c.env.DB.batch([
      ...metaStatements,
      buildDmThreadMessagesStatement(c.env.DB, viewerThreadBinds, offsetSlice),
      buildDmThreadReactionsStatement(c.env.DB, [offsetSlice]),
    ]);

    meta = unpackDmThreadMetaResults(defaultBatch);
    const fetchedRows =
      (defaultBatch[6]?.results as DmThreadRow[] | undefined) ?? [];
    chronologicalRows = [...fetchedRows].reverse();
    hasOlder = offset + fetchedRows.length < meta.total;
    hasNewer = offset > 0;
    fetchedReactionRows =
      (defaultBatch[7]?.results as DmThreadReactionRow[] | undefined) ?? [];
  }

  const { peer, blockState, peerFollowsMe, convStateRow, total } = meta;
  if (!peer) {
    return c.json({ error: '用户不存在' }, 404);
  }

  const hasMore = hasOlder;

  const reactionsByMessageId = new Map<
    string,
    Array<{ emoji: string; user_id: string }>
  >();
  for (const r of fetchedReactionRows) {
    const list = reactionsByMessageId.get(r.message_id);
    if (list) {
      list.push(r);
    } else {
      reactionsByMessageId.set(r.message_id, [r]);
    }
  }

  const peerIsOfficial = Boolean(peer.is_official);
  const requestStatus: DmRequestStatus = normalizeDmRequestStatus(
    convStateRow?.request_status,
  );
  const muted = Boolean(convStateRow?.muted_at);
  const dmPermission = evaluateDmPermission({
    dmPolicy: normalizeDmPolicy(peer.dm_policy),
    recipientFollowsSender: peerFollowsMe,
    isBlocked: blockState.isBlockedByMe || blockState.hasBlockedMe,
  });
  const readReceiptsEnabled = canShowDmReadReceipts({
    viewerReadReceipts: user.dmReadReceipts !== false,
    peerReadReceipts: normalizeDmReadReceipts(peer.dm_read_receipts),
  });
  return c.json({
    peer: {
      id: peer.id,
      nickname: peer.nickname,
      avatarSeed: peer.avatar_seed,
      avatarUrl: peer.avatar_url ?? '',
      bio: peer.bio ?? '',
      isOfficial: peerIsOfficial,
      ...(peerIsOfficial
        ? { officialBadge: peer.official_badge || '官方' }
        : {}),
      ...(peer.is_bot ? { isBot: true } : {}),
    },
    blockState,
    canMessage: dmPermission.canMessage,
    dmBlockedReason: dmPermission.reason,
    peerDmPolicy: dmPermission.dmPolicy,
    readReceiptsEnabled,
    requestStatus,
    muted,
    messages: chronologicalRows.map((m) => {
      const isRecalled = Boolean(m.recalled_at);
      const isOwnMessage = m.sender_id === user.id;
      return {
        id: m.id,
        senderId: m.sender_id,
        receiverId: m.receiver_id,
        content: isRecalled ? '' : m.content,
        images: isRecalled ? [] : parseDmImagesJson(m.images_json),
        sharedPost: isRecalled ? null : serializeSharedPost(m, user.id),
        replyToMessageId: isRecalled ? null : (m.reply_to_message_id ?? null),
        replyTo: isRecalled ? null : serializeDmReplyTo(m, user.id),
        recalledAt: m.recalled_at ?? null,
        reactions: isRecalled
          ? []
          : aggregateReactionsForUser(
              reactionsByMessageId.get(m.id) ?? [],
              user.id,
            ),
        isRead: isOwnMessage
          ? readReceiptsEnabled
            ? Boolean(m.is_read)
            : false
          : Boolean(m.is_read),
        createdAt: m.created_at,
      };
    }),
    total,
    hasMore,
    hasOlder,
    hasNewer,
    anchorMessageId: aroundMessageId ?? null,
  });
});

messageRoutes.post('/with/:peerId/read', async (c) => {
  const user = await getSessionUser(c);
  if (!user) {
    return c.json({ error: '请先登录' }, 401);
  }

  const peerId = c.req.param('peerId');
  if (peerId === user.id) {
    return c.json({ error: '不能与自己建立私信会话' }, 400);
  }

  const peerRow = await c.env.DB.prepare(
    `SELECT u.id, dcs.request_status,
            COALESCE(up.dm_read_receipts, 1) AS peer_dm_read_receipts
     FROM users u
     LEFT JOIN dm_conversation_states dcs ON dcs.user_id = ? AND dcs.peer_id = u.id
     LEFT JOIN user_profiles up ON up.user_id = u.id
     WHERE u.id = ?
     LIMIT 1`,
  )
    .bind(user.id, peerId)
    .first<{
      id: string;
      request_status?: string | null;
      peer_dm_read_receipts?: number | null;
    }>();
  if (!peerRow) {
    return c.json({ error: '用户不存在' }, 404);
  }

  const requestStatus = normalizeDmRequestStatus(peerRow.request_status);
  if (requestStatus !== 'accepted') {
    const totalUnread = await getMessagesUnreadCount(c.env.DB, user.id);
    return c.json({ ok: true, totalUnread });
  }

  const convKey = buildConversationKey(user.id, peerId);
  const readAt = new Date().toISOString();
  const [readRes, , unreadRes] = await c.env.DB.batch([
    c.env.DB.prepare(
      'UPDATE direct_messages SET is_read = 1 WHERE conversation_key = ? AND receiver_id = ? AND is_read = 0 AND deleted_by_receiver = 0',
    ).bind(convKey, user.id),
    c.env.DB.prepare(
      `UPDATE dm_conversation_states
       SET marked_unread_at = NULL, updated_at = ?
       WHERE user_id = ? AND peer_id = ? AND marked_unread_at IS NOT NULL`,
    ).bind(readAt, user.id, peerId),
    buildMessagesUnreadCountStatement(c.env.DB, user.id),
  ]);

  const unreadRow =
    (unreadRes?.results?.[0] as { cnt?: number } | undefined) ?? null;
  const totalUnread = Number(unreadRow?.cnt ?? 0);
  const hasNewlyRead = Boolean(
    readRes?.meta?.changes && readRes.meta.changes > 0,
  );
  const canEmitPeerRead =
    hasNewlyRead &&
    shouldEmitDmPeerReadReceipt({
      readerReadReceipts: user.dmReadReceipts !== false,
      peerReadReceipts: normalizeDmReadReceipts(peerRow.peer_dm_read_receipts),
    });
  runInBackground(
    c,
    async () => {
      const tasks: Array<Promise<void>> = [
        pushUserEvent(c.env, user.id, {
          type: 'dm:read',
          peerId,
          totalUnread,
        }),
      ];
      if (canEmitPeerRead) {
        tasks.push(
          pushUserEvent(c.env, peerId, {
            type: 'dm:peer_read',
            peerId: user.id,
            readAt,
          }),
        );
      }
      await Promise.all(tasks);
    },
    'dm-mark-read-push',
  );

  return c.json({ ok: true, totalUnread });
});

messageRoutes.post('/with/:peerId/unread', async (c) => {
  const user = await getSessionUser(c);
  if (!user) {
    return c.json({ error: '请先登录' }, 401);
  }

  const peerId = c.req.param('peerId');
  if (peerId === user.id) {
    return c.json({ error: '不能与自己建立私信会话' }, 400);
  }

  const peerRow = await c.env.DB.prepare(
    `SELECT u.id, dcs.request_status
     FROM users u
     LEFT JOIN dm_conversation_states dcs ON dcs.user_id = ? AND dcs.peer_id = u.id
     WHERE u.id = ?
     LIMIT 1`,
  )
    .bind(user.id, peerId)
    .first<{ id: string; request_status?: string | null }>();
  if (!peerRow) {
    return c.json({ error: '用户不存在' }, 404);
  }

  const requestStatus = normalizeDmRequestStatus(peerRow.request_status);
  if (requestStatus !== 'accepted') {
    return c.json({ error: '仅可将已接受的私信会话标为未读' }, 409);
  }

  const markedUnreadAt = new Date().toISOString();
  const [, unreadRes] = await c.env.DB.batch([
    c.env.DB.prepare(
      `INSERT INTO dm_conversation_states (user_id, peer_id, request_status, muted_at, marked_unread_at, updated_at)
       VALUES (?, ?, 'accepted', NULL, ?, ?)
       ON CONFLICT(user_id, peer_id) DO UPDATE SET
         marked_unread_at = excluded.marked_unread_at,
         updated_at = excluded.updated_at`,
    ).bind(user.id, peerId, markedUnreadAt, markedUnreadAt),
    buildMessagesUnreadCountStatement(c.env.DB, user.id),
  ]);

  const unreadRow =
    (unreadRes?.results?.[0] as { cnt?: number } | undefined) ?? null;
  const totalUnread = Number(unreadRow?.cnt ?? 0);

  runInBackground(
    c,
    async () => {
      await pushUserEvent(c.env, user.id, {
        type: 'dm:unread',
        peerId,
        markedUnreadAt,
        totalUnread,
      });
    },
    'dm-mark-unread-push',
  );

  return c.json({
    ok: true,
    peerId,
    markedUnread: true,
    markedUnreadAt,
    totalUnread,
  });
});

messageRoutes.post('/read-all', async (c) => {
  const user = await getSessionUser(c);
  if (!user) {
    return c.json({ error: '请先登录' }, 401);
  }

  const body = await c.req.json<{ box?: unknown }>().catch(() => null);
  let box: DmReadAllBox = 'inbox';
  if (body?.box !== undefined && body?.box !== null && body?.box !== '') {
    if (!isValidDmReadAllBox(body.box)) {
      return c.json(
        { error: 'box 参数无效，仅支持 inbox、requests 或 all' },
        400,
      );
    }
    box = body.box;
  }

  const nowIso = new Date().toISOString();
  const messageBoxClause =
    box === 'requests'
      ? `AND EXISTS (
           SELECT 1 FROM dm_conversation_states dcs
           WHERE dcs.user_id = direct_messages.receiver_id
             AND dcs.peer_id = direct_messages.sender_id
             AND dcs.request_status = 'request'
         )`
      : box === 'all'
        ? `AND NOT EXISTS (
             SELECT 1 FROM dm_conversation_states dcs
             WHERE dcs.user_id = direct_messages.receiver_id
               AND dcs.peer_id = direct_messages.sender_id
               AND dcs.request_status = 'declined'
           )`
        : `AND NOT EXISTS (
             SELECT 1 FROM dm_conversation_states dcs
             WHERE dcs.user_id = direct_messages.receiver_id
               AND dcs.peer_id = direct_messages.sender_id
               AND dcs.request_status IN ('request', 'declined')
           )`;

  const stateBoxClause =
    box === 'requests'
      ? "AND request_status = 'request'"
      : box === 'all'
        ? "AND request_status != 'declined'"
        : "AND request_status = 'accepted'";

  const [msgRes, stateRes, unreadRes] = await c.env.DB.batch([
    c.env.DB.prepare(
      `UPDATE direct_messages
       SET is_read = 1
       WHERE receiver_id = ?
         AND is_read = 0
         AND deleted_by_receiver = 0
         AND recalled_at IS NULL
         AND NOT EXISTS (
           SELECT 1 FROM user_blocks ub
           WHERE ub.blocker_id = direct_messages.receiver_id
             AND ub.blocked_id = direct_messages.sender_id
         )
         ${messageBoxClause}`,
    ).bind(user.id),
    c.env.DB.prepare(
      `UPDATE dm_conversation_states
       SET marked_unread_at = NULL, updated_at = ?
       WHERE user_id = ?
         AND marked_unread_at IS NOT NULL
         AND NOT EXISTS (
           SELECT 1 FROM user_blocks ub
           WHERE ub.blocker_id = dm_conversation_states.user_id
             AND ub.blocked_id = dm_conversation_states.peer_id
         )
         ${stateBoxClause}`,
    ).bind(nowIso, user.id),
    buildMessagesUnreadCountStatement(c.env.DB, user.id),
  ]);

  const updatedCount =
    Number(msgRes?.meta?.changes ?? 0) + Number(stateRes?.meta?.changes ?? 0);
  const unreadRow =
    (unreadRes?.results?.[0] as { cnt?: number } | undefined) ?? null;
  const totalUnread = Number(unreadRow?.cnt ?? 0);

  runInBackground(
    c,
    async () => {
      await pushUserEvent(c.env, user.id, {
        type: 'dm:read_all',
        box,
        totalUnread,
      });
    },
    'dm-read-all-push',
  );

  return c.json({
    ok: true,
    box,
    updatedCount,
    totalUnread,
  });
});

type DmConversationStateSnapshot = Awaited<
  ReturnType<typeof getDmConversationState>
>;

interface DmPeerStateMutationOptions {
  pushTaskName: string;
  applyMutation: (params: {
    c: Context<AppEnv>;
    db: D1Database;
    userId: string;
    peerId: string;
    nowIso: string;
  }) => Promise<Response | undefined> | Promise<void>;
  resolveOutcome: (state: DmConversationStateSnapshot) => {
    requestStatus: DmRequestStatus;
    muted: boolean;
    mutedAt?: string | null;
    clearedAt?: string | null;
    left?: boolean;
  };
}

async function handleDmPeerStateMutation(
  c: Context<AppEnv>,
  options: DmPeerStateMutationOptions,
) {
  const user = await getSessionUser(c);
  if (!user) {
    return c.json({ error: '请先登录' }, 401);
  }

  const peerId = c.req.param('peerId') ?? '';
  if (peerId === user.id) {
    return c.json({ error: '不能对自己执行此操作' }, 400);
  }

  const peer = await c.env.DB.prepare(
    'SELECT id FROM users WHERE id = ? LIMIT 1',
  )
    .bind(peerId)
    .first<{ id: string }>();
  if (!peer) {
    return c.json({ error: '用户不存在' }, 404);
  }

  const nowIso = new Date().toISOString();
  const earlyResponse = await options.applyMutation({
    c,
    db: c.env.DB,
    userId: user.id,
    peerId,
    nowIso,
  });
  if (earlyResponse) {
    return earlyResponse;
  }

  const [state, totalUnread, requestCount] = await Promise.all([
    getDmConversationState(c.env.DB, user.id, peerId),
    getMessagesUnreadCount(c.env.DB, user.id),
    getDmRequestCount(c.env.DB, user.id),
  ]);
  const outcome = options.resolveOutcome(state);

  runInBackground(
    c,
    async () => {
      await pushUserEvent(c.env, user.id, {
        type: 'dm:state_updated',
        peerId,
        requestStatus: outcome.requestStatus,
        muted: outcome.muted,
        ...(outcome.left ? { left: true } : {}),
        totalUnread,
        requestCount,
      });
    },
    options.pushTaskName,
  );

  return c.json({
    ok: true,
    peerId,
    requestStatus: outcome.requestStatus,
    muted: outcome.muted,
    ...('mutedAt' in outcome ? { mutedAt: outcome.mutedAt } : {}),
    ...('clearedAt' in outcome ? { clearedAt: outcome.clearedAt } : {}),
    ...(outcome.left ? { left: true } : {}),
    totalUnread,
    requestCount,
  });
}

messageRoutes.post('/with/:peerId/accept', (c) =>
  handleDmPeerStateMutation(c, {
    pushTaskName: 'dm-request-accept-push',
    applyMutation: async ({ db, userId, peerId, nowIso }) => {
      await db
        .prepare(
          `INSERT INTO dm_conversation_states (user_id, peer_id, request_status, muted_at, updated_at)
           VALUES (?, ?, 'accepted', NULL, ?)
           ON CONFLICT(user_id, peer_id) DO UPDATE SET
             request_status = 'accepted',
             updated_at = excluded.updated_at`,
        )
        .bind(userId, peerId, nowIso)
        .run();
    },
    resolveOutcome: (state) => ({
      requestStatus: 'accepted',
      muted: state.muted,
    }),
  }),
);

messageRoutes.post('/with/:peerId/decline', (c) =>
  handleDmPeerStateMutation(c, {
    pushTaskName: 'dm-request-decline-push',
    applyMutation: async ({ db, userId, peerId, nowIso }) => {
      const convKey = buildConversationKey(userId, peerId);
      await db.batch([
        db
          .prepare(
            `INSERT INTO dm_conversation_states (user_id, peer_id, request_status, muted_at, marked_unread_at, updated_at)
             VALUES (?, ?, 'declined', NULL, NULL, ?)
             ON CONFLICT(user_id, peer_id) DO UPDATE SET
               request_status = 'declined',
               marked_unread_at = NULL,
               updated_at = excluded.updated_at`,
          )
          .bind(userId, peerId, nowIso),
        db
          .prepare(
            `UPDATE direct_messages
             SET is_read = 1
             WHERE conversation_key = ? AND receiver_id = ? AND is_read = 0 AND deleted_by_receiver = 0`,
          )
          .bind(convKey, userId),
      ]);
    },
    resolveOutcome: (state) => ({
      requestStatus: 'declined',
      muted: state.muted,
    }),
  }),
);

messageRoutes.post('/with/:peerId/restore-request', (c) =>
  handleDmPeerStateMutation(c, {
    pushTaskName: 'dm-request-restore-push',
    applyMutation: async ({ c: ctx, db, userId, peerId, nowIso }) => {
      const currentState = await getDmConversationState(db, userId, peerId);
      if (!currentState.exists || currentState.requestStatus !== 'declined') {
        return ctx.json({ error: '仅可恢复已拒绝的私信请求' }, 409);
      }

      const updateRes = await db
        .prepare(
          `UPDATE dm_conversation_states
           SET request_status = 'request',
               updated_at = ?
           WHERE user_id = ? AND peer_id = ? AND request_status = 'declined'`,
        )
        .bind(nowIso, userId, peerId)
        .run();

      if (Number(updateRes.meta?.changes ?? 0) === 0) {
        return ctx.json({ error: '仅可恢复已拒绝的私信请求' }, 409);
      }
    },
    resolveOutcome: (state) => ({
      requestStatus: 'request',
      muted: state.muted,
    }),
  }),
);

messageRoutes.put('/with/:peerId/mute', (c) =>
  handleDmPeerStateMutation(c, {
    pushTaskName: 'dm-mute-push',
    applyMutation: async ({ db, userId, peerId, nowIso }) => {
      await db
        .prepare(
          `INSERT INTO dm_conversation_states (user_id, peer_id, request_status, muted_at, updated_at)
           VALUES (?, ?, 'accepted', ?, ?)
           ON CONFLICT(user_id, peer_id) DO UPDATE SET
             muted_at = excluded.muted_at,
             updated_at = excluded.updated_at`,
        )
        .bind(userId, peerId, nowIso, nowIso)
        .run();
    },
    resolveOutcome: (state) => ({
      requestStatus: state.requestStatus,
      muted: true,
      mutedAt: state.mutedAt,
    }),
  }),
);

messageRoutes.delete('/with/:peerId/mute', (c) =>
  handleDmPeerStateMutation(c, {
    pushTaskName: 'dm-unmute-push',
    applyMutation: async ({ db, userId, peerId, nowIso }) => {
      await db
        .prepare(
          `INSERT INTO dm_conversation_states (user_id, peer_id, request_status, muted_at, updated_at)
           VALUES (?, ?, 'accepted', NULL, ?)
           ON CONFLICT(user_id, peer_id) DO UPDATE SET
             muted_at = NULL,
             updated_at = excluded.updated_at`,
        )
        .bind(userId, peerId, nowIso)
        .run();
    },
    resolveOutcome: (state) => ({
      requestStatus: state.requestStatus,
      muted: false,
      mutedAt: null,
    }),
  }),
);

messageRoutes.delete('/with/:peerId', (c) =>
  handleDmPeerStateMutation(c, {
    pushTaskName: 'dm-leave-conversation-push',
    applyMutation: async ({ db, userId, peerId, nowIso }) => {
      const convKey = buildConversationKey(userId, peerId);
      await db.batch([
        db
          .prepare(
            `UPDATE direct_messages
             SET deleted_by_sender = 1
             WHERE sender_id = ?
               AND conversation_key = ?
               AND deleted_by_sender = 0`,
          )
          .bind(userId, convKey),
        db
          .prepare(
            `UPDATE direct_messages
             SET deleted_by_receiver = 1,
                 is_read = 1
             WHERE receiver_id = ?
               AND conversation_key = ?
               AND deleted_by_receiver = 0`,
          )
          .bind(userId, convKey),
        db
          .prepare(
            `INSERT INTO dm_conversation_states (user_id, peer_id, request_status, muted_at, cleared_at, marked_unread_at, updated_at)
             VALUES (?, ?, 'accepted', NULL, ?, NULL, ?)
             ON CONFLICT(user_id, peer_id) DO UPDATE SET
               cleared_at = excluded.cleared_at,
               marked_unread_at = NULL,
               updated_at = excluded.updated_at`,
          )
          .bind(userId, peerId, nowIso, nowIso),
      ]);
    },
    resolveOutcome: (state) => ({
      requestStatus: state.requestStatus,
      muted: state.muted,
      clearedAt: state.clearedAt,
      left: true,
    }),
  }),
);

messageRoutes.post('/with/:peerId', async (c) => {
  const user = await getSessionUser(c);
  if (!user) {
    return c.json({ error: '请先登录后再发送私信' }, 401);
  }

  const peerId = c.req.param('peerId');
  if (peerId === user.id) {
    return c.json({ error: '不能给自己发送私信' }, 400);
  }

  const body = await c.req
    .json<{ content?: unknown; images?: unknown; replyToMessageId?: unknown }>()
    .catch(() => null);
  const rawReplyToMessageId = body?.replyToMessageId;
  const candidateReplyToId =
    typeof rawReplyToMessageId === 'string' ? rawReplyToMessageId.trim() : '';

  const statePreflight = buildDmConversationStatePreflightStatements(c.env.DB, {
    senderId: user.id,
    recipientIds: [peerId],
    includeProfilesAndFollows: false,
  });

  const preflightStatements: D1PreparedStatement[] = [
    c.env.DB.prepare('SELECT id FROM users WHERE id = ? LIMIT 1').bind(peerId),
    ...buildDmPermissionStatements(c.env.DB, user.id, peerId),
    ...statePreflight.statements,
  ];
  const replyLookupIndex = candidateReplyToId ? preflightStatements.length : -1;
  if (candidateReplyToId) {
    preflightStatements.push(
      c.env.DB.prepare(
        `SELECT dm.id, dm.conversation_key, dm.sender_id, dm.receiver_id,
                dm.content, dm.images_json, dm.recalled_at,
                dm.deleted_by_sender, dm.deleted_by_receiver,
                u.nickname AS sender_nickname,
                dmps.post_id AS shared_post_id
         FROM direct_messages dm
         LEFT JOIN users u ON u.id = dm.sender_id
         LEFT JOIN direct_message_post_shares dmps ON dmps.message_id = dm.id
         WHERE dm.id = ?
         LIMIT 1`,
      ).bind(candidateReplyToId),
    );
  }

  const preflightResults = await c.env.DB.batch(preflightStatements);

  const peer = preflightResults[0]?.results?.[0] as { id: string } | undefined;
  if (!peer) {
    return c.json({ error: '接收用户不存在' }, 404);
  }

  const permissionPreflight = parseDmPermissionResults(
    preflightResults.slice(1, 4),
  );
  if (!permissionPreflight.permission.canMessage) {
    return c.json(
      {
        error:
          permissionPreflight.permission.reason ??
          '由于隐私或安全限制，暂时无法向该用户发送私信',
      },
      403,
    );
  }

  const content = typeof body?.content === 'string' ? body.content.trim() : '';
  if (content.length > 2000) {
    return c.json({ error: '私信内容长度不能超过 2000 个字符' }, 400);
  }

  const imagesResult = sanitizeDmImages(body?.images);
  if (!imagesResult.ok) {
    return c.json({ error: imagesResult.error }, 400);
  }
  const images = imagesResult.images;

  if (content.length === 0 && images.length === 0) {
    return c.json({ error: '请输入私信内容或选择至少一张图片' }, 400);
  }

  if (
    rawReplyToMessageId !== undefined &&
    rawReplyToMessageId !== null &&
    rawReplyToMessageId !== '' &&
    !candidateReplyToId
  ) {
    return c.json({ error: '引用消息参数无效' }, 400);
  }

  const convKey = buildConversationKey(user.id, peerId);
  let validatedReplyToMessageId: string | null = null;
  let replyToForSender: DmReplyToSummary | null = null;
  let replyToForReceiver: DmReplyToSummary | null = null;

  if (candidateReplyToId && replyLookupIndex >= 0) {
    const replyTargetRow = preflightResults[replyLookupIndex]?.results?.[0] as
      | {
          id: string;
          conversation_key: string;
          sender_id: string;
          receiver_id: string;
          content: string;
          images_json: string | null;
          recalled_at: string | null;
          deleted_by_sender: number;
          deleted_by_receiver: number;
          sender_nickname: string | null;
          shared_post_id: string | null;
        }
      | undefined;

    if (!replyTargetRow || replyTargetRow.conversation_key !== convKey) {
      return c.json({ error: '只能引用当前会话中的有效消息' }, 400);
    }

    const deletedForSender =
      (replyTargetRow.sender_id === user.id &&
        Boolean(replyTargetRow.deleted_by_sender)) ||
      (replyTargetRow.receiver_id === user.id &&
        Boolean(replyTargetRow.deleted_by_receiver));
    if (deletedForSender) {
      return c.json({ error: '原消息已删除，无法引用回复' }, 400);
    }

    if (replyTargetRow.recalled_at) {
      return c.json({ error: '原消息已撤回，无法引用回复' }, 400);
    }

    validatedReplyToMessageId = replyTargetRow.id;
    const replyFields: DmReplyTargetFields = {
      reply_to_message_id: replyTargetRow.id,
      reply_target_id: replyTargetRow.id,
      reply_target_sender_id: replyTargetRow.sender_id,
      reply_target_receiver_id: replyTargetRow.receiver_id,
      reply_target_content: replyTargetRow.content,
      reply_target_images_json: replyTargetRow.images_json,
      reply_target_recalled_at: replyTargetRow.recalled_at,
      reply_target_deleted_by_sender: replyTargetRow.deleted_by_sender,
      reply_target_deleted_by_receiver: replyTargetRow.deleted_by_receiver,
      reply_target_sender_nickname: replyTargetRow.sender_nickname,
      reply_target_shared_post_id: replyTargetRow.shared_post_id,
    };
    replyToForSender = serializeDmReplyTo(replyFields, user.id);
    replyToForReceiver = serializeDmReplyTo(replyFields, peerId);
  }

  const msgId = crypto.randomUUID();
  const nowIso = new Date().toISOString();

  const statePreflightEndIndex = 4 + statePreflight.statements.length;
  const { writeStatements: stateWriteStatements, outcome: stateOutcome } =
    prepareDmConversationStateWrites(c.env.DB, {
      senderId: user.id,
      uniqueRecipientIds: statePreflight.uniqueRecipientIds,
      nowIso,
      preflightResults: preflightResults.slice(4, statePreflightEndIndex),
      policyMap: new Map([[peerId, permissionPreflight.dmPolicy]]),
      followsSenderSet: permissionPreflight.recipientFollowsSender
        ? new Set([peerId])
        : new Set(),
    });
  const receiverState = stateOutcome.recipients.get(peerId) ?? {
    requestStatus: 'accepted' as DmRequestStatus,
    isMuted: false,
  };

  await c.env.DB.batch([
    ...stateWriteStatements,
    c.env.DB.prepare(
      `INSERT INTO direct_messages (id, conversation_key, sender_id, receiver_id, content, images_json, reply_to_message_id, is_read, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)`,
    ).bind(
      msgId,
      convKey,
      user.id,
      peerId,
      content,
      JSON.stringify(images),
      validatedReplyToMessageId,
      nowIso,
    ),
  ]);

  const messagePayload = {
    id: msgId,
    conversationKey: convKey,
    senderId: user.id,
    receiverId: peerId,
    content,
    images,
    sharedPost: null,
    replyToMessageId: validatedReplyToMessageId,
    replyTo: replyToForSender,
    recalledAt: null,
    reactions: [] as DmReactionItem[],
    isRead: false,
    createdAt: nowIso,
  };
  const receiverMessagePayload =
    replyToForReceiver === replyToForSender
      ? messagePayload
      : { ...messagePayload, replyTo: replyToForReceiver };

  const senderPayload = {
    id: user.id,
    nickname: user.nickname,
    avatarSeed: user.avatarSeed,
    avatarUrl: user.avatarUrl,
    bio: user.bio,
  };

  runInBackground(
    c,
    async () => {
      const countUserIds = [peerId, user.id];
      const [unreadCountsRes, requestCountsRes] = await c.env.DB.batch([
        buildMessagesUnreadCountsBatchStatement(c.env.DB, countUserIds),
        buildDmRequestCountsBatchStatement(c.env.DB, countUserIds),
      ]);
      const unreadMap = parseUserCountResultMap(unreadCountsRes);
      const requestCountMap = parseUserCountResultMap(requestCountsRes);
      const receiverUnread = unreadMap.get(peerId) ?? 0;
      const senderUnread = unreadMap.get(user.id) ?? 0;
      const receiverRequestCount = requestCountMap.get(peerId) ?? 0;
      const senderRequestCount = requestCountMap.get(user.id) ?? 0;

      const shouldNotifyReceiver = receiverState.requestStatus !== 'declined';
      const [receiverPushRes] = await Promise.all([
        shouldNotifyReceiver
          ? pushUserEventWithResult(c.env, peerId, {
              type: 'dm:new',
              message: receiverMessagePayload,
              sender: senderPayload,
              receiverId: peerId,
              totalUnread: receiverUnread,
              requestStatus: receiverState.requestStatus,
              isMuted: receiverState.isMuted,
              requestCount: receiverRequestCount,
            })
          : Promise.resolve({ ok: false as const, delivered: 0 }),
        pushUserEvent(c.env, user.id, {
          type: 'dm:new',
          message: messagePayload,
          sender: senderPayload,
          receiverId: peerId,
          totalUnread: senderUnread,
          requestStatus: 'accepted',
          isMuted: stateOutcome.senderMuted,
          requestCount: senderRequestCount,
        }),
      ]);

      if (
        receiverState.requestStatus === 'accepted' &&
        !receiverState.isMuted &&
        receiverPushRes.ok &&
        receiverPushRes.delivered === 0 &&
        isWebPushConfigured(c.env)
      ) {
        await deliverOfflineWebPushForUser(c.env, {
          userId: peerId,
          alertKey: 'dm',
          payload: buildDmWebPushPayload({
            sender: senderPayload,
            message: messagePayload,
          }),
        });
      }
    },
    'dm-send-realtime-push',
  );

  return c.json(
    {
      ok: true,
      message: messagePayload,
    },
    201,
  );
});

type ReactionTargetMessageResult =
  | { ok: true; peerId: string }
  | { ok: false; status: 400 | 404; error: string };

async function loadReactionTargetMessage(
  db: D1Database,
  messageId: string,
  userId: string,
): Promise<ReactionTargetMessageResult> {
  const msg = await db
    .prepare(
      `SELECT id, sender_id, receiver_id, recalled_at, deleted_by_sender, deleted_by_receiver
       FROM direct_messages
       WHERE id = ?
       LIMIT 1`,
    )
    .bind(messageId)
    .first<{
      id: string;
      sender_id: string;
      receiver_id: string;
      recalled_at: string | null;
      deleted_by_sender: number;
      deleted_by_receiver: number;
    }>();

  if (!msg || (msg.sender_id !== userId && msg.receiver_id !== userId)) {
    return { ok: false, status: 404, error: '私信消息不存在或无权操作' };
  }

  const isDeletedForMe =
    (msg.sender_id === userId && Boolean(msg.deleted_by_sender)) ||
    (msg.receiver_id === userId && Boolean(msg.deleted_by_receiver));
  if (isDeletedForMe) {
    return { ok: false, status: 404, error: '私信消息不存在或无权操作' };
  }

  if (msg.recalled_at) {
    return { ok: false, status: 400, error: '已撤回的消息不支持表情回应' };
  }

  return {
    ok: true,
    peerId: msg.sender_id === userId ? msg.receiver_id : msg.sender_id,
  };
}

async function reloadAndBroadcastDmReactions(
  c: Context<AppEnv>,
  params: {
    messageId: string;
    userId: string;
    peerId: string;
    backgroundTaskName: string;
  },
) {
  const { messageId, userId, peerId, backgroundTaskName } = params;
  const reactionRows = await c.env.DB.prepare(
    `SELECT emoji, user_id
     FROM direct_message_reactions
     WHERE message_id = ?
     ORDER BY created_at ASC`,
  )
    .bind(messageId)
    .all<{ emoji: string; user_id: string }>();

  const rowsList = reactionRows.results ?? [];
  const reactionsForUser = aggregateReactionsForUser(rowsList, userId);
  const reactionsForPeer = aggregateReactionsForUser(rowsList, peerId);

  runInBackground(
    c,
    async () => {
      await Promise.all([
        pushUserEvent(c.env, userId, {
          type: 'dm:reaction',
          peerId,
          messageId,
          reactions: reactionsForUser,
        }),
        pushUserEvent(c.env, peerId, {
          type: 'dm:reaction',
          peerId: userId,
          messageId,
          reactions: reactionsForPeer,
        }),
      ]);
    },
    backgroundTaskName,
  );

  return c.json({
    ok: true,
    messageId,
    reactions: reactionsForUser,
  });
}

messageRoutes.put('/:messageId/reactions', async (c) => {
  const user = await getSessionUser(c);
  if (!user) {
    return c.json({ error: '请先登录' }, 401);
  }

  const messageId = c.req.param('messageId');
  const body = await c.req.json<{ emoji?: unknown }>().catch(() => null);
  if (!body || !isValidDmReactionEmoji(body.emoji)) {
    return c.json({ error: '不支持的表情回应类型' }, 400);
  }
  const emoji = body.emoji;

  const target = await loadReactionTargetMessage(c.env.DB, messageId, user.id);
  if (!target.ok) {
    return c.json({ error: target.error }, target.status);
  }
  const { peerId } = target;

  const convState = await getDmConversationState(c.env.DB, user.id, peerId);
  if (convState.requestStatus !== 'accepted') {
    return c.json({ error: '请先接受私信请求后再添加表情回应' }, 403);
  }

  const permission = await checkDmPermission(c.env.DB, user.id, peerId);
  if (!permission.canMessage) {
    return c.json(
      {
        error: permission.reason ?? '由于隐私或安全限制，暂时无法添加表情回应',
      },
      403,
    );
  }

  const nowIso = new Date().toISOString();
  await c.env.DB.prepare(
    `INSERT OR IGNORE INTO direct_message_reactions (message_id, user_id, emoji, created_at)
     VALUES (?, ?, ?, ?)`,
  )
    .bind(messageId, user.id, emoji, nowIso)
    .run();

  return reloadAndBroadcastDmReactions(c, {
    messageId,
    userId: user.id,
    peerId,
    backgroundTaskName: 'dm-reaction-add-push',
  });
});

messageRoutes.delete('/:messageId/reactions', async (c) => {
  const user = await getSessionUser(c);
  if (!user) {
    return c.json({ error: '请先登录' }, 401);
  }

  const messageId = c.req.param('messageId');
  const queryEmoji = c.req.query('emoji');
  const body = await c.req.json<{ emoji?: unknown }>().catch(() => null);
  const rawEmoji = queryEmoji ?? body?.emoji;
  if (!isValidDmReactionEmoji(rawEmoji)) {
    return c.json({ error: '不支持的表情回应类型' }, 400);
  }
  const emoji = rawEmoji;

  const target = await loadReactionTargetMessage(c.env.DB, messageId, user.id);
  if (!target.ok) {
    return c.json({ error: target.error }, target.status);
  }
  const { peerId } = target;

  const convState = await getDmConversationState(c.env.DB, user.id, peerId);
  if (convState.requestStatus !== 'accepted') {
    return c.json({ error: '请先接受私信请求后再修改表情回应' }, 403);
  }

  const blockState = await getBlockStateBetween(c.env.DB, user.id, peerId);
  if (blockState.isBlockedByMe || blockState.hasBlockedMe) {
    return c.json({ error: '由于安全限制，暂时无法修改表情回应' }, 403);
  }

  await c.env.DB.prepare(
    `DELETE FROM direct_message_reactions
     WHERE message_id = ? AND user_id = ? AND emoji = ?`,
  )
    .bind(messageId, user.id, emoji)
    .run();

  return reloadAndBroadcastDmReactions(c, {
    messageId,
    userId: user.id,
    peerId,
    backgroundTaskName: 'dm-reaction-remove-push',
  });
});

messageRoutes.post('/:messageId/recall', async (c) => {
  const user = await getSessionUser(c);
  if (!user) {
    return c.json({ error: '请先登录' }, 401);
  }

  const messageId = c.req.param('messageId');
  const msg = await c.env.DB.prepare(
    `SELECT id, sender_id, receiver_id, recalled_at, deleted_by_sender, created_at
     FROM direct_messages
     WHERE id = ?
     LIMIT 1`,
  )
    .bind(messageId)
    .first<{
      id: string;
      sender_id: string;
      receiver_id: string;
      recalled_at: string | null;
      deleted_by_sender: number;
      created_at: string;
    }>();

  if (!msg || (msg.sender_id !== user.id && msg.receiver_id !== user.id)) {
    return c.json({ error: '私信消息不存在或无权操作' }, 404);
  }

  if (msg.sender_id !== user.id) {
    return c.json({ error: '只能撤回自己发送的消息' }, 403);
  }

  if (msg.deleted_by_sender) {
    return c.json({ error: '私信消息不存在' }, 404);
  }

  if (msg.recalled_at) {
    return c.json({ error: '该消息已撤回' }, 400);
  }

  if (!isWithinDmRecallWindow(msg.created_at)) {
    return c.json({ error: '发送超过 2 分钟的消息无法撤回' }, 400);
  }

  const recalledAt = new Date().toISOString();
  await c.env.DB.batch([
    c.env.DB.prepare(
      `UPDATE direct_messages
       SET content = '', images_json = '[]', recalled_at = ?, is_read = 1
       WHERE id = ? AND sender_id = ? AND recalled_at IS NULL`,
    ).bind(recalledAt, messageId, user.id),
    c.env.DB.prepare(
      'DELETE FROM direct_message_reactions WHERE message_id = ?',
    ).bind(messageId),
    c.env.DB.prepare(
      'DELETE FROM direct_message_post_shares WHERE message_id = ?',
    ).bind(messageId),
  ]);

  const peerId = msg.receiver_id;
  runInBackground(
    c,
    async () => {
      const [senderUnread, receiverUnread] = await Promise.all([
        getMessagesUnreadCount(c.env.DB, user.id),
        getMessagesUnreadCount(c.env.DB, peerId),
      ]);
      await Promise.all([
        pushUserEvent(c.env, user.id, {
          type: 'dm:recalled',
          peerId,
          messageId,
          recalledAt,
          totalUnread: senderUnread,
        }),
        pushUserEvent(c.env, peerId, {
          type: 'dm:recalled',
          peerId: user.id,
          messageId,
          recalledAt,
          totalUnread: receiverUnread,
        }),
      ]);
    },
    'dm-recall-push',
  );

  return c.json({
    ok: true,
    messageId,
    recalledAt,
  });
});

messageRoutes.delete('/:messageId', async (c) => {
  const user = await getSessionUser(c);
  if (!user) {
    return c.json({ error: '请先登录' }, 401);
  }

  const messageId = c.req.param('messageId');
  const msg = await c.env.DB.prepare(
    `SELECT id, sender_id, receiver_id
     FROM direct_messages
     WHERE id = ?
     LIMIT 1`,
  )
    .bind(messageId)
    .first<{
      id: string;
      sender_id: string;
      receiver_id: string;
    }>();

  if (!msg || (msg.sender_id !== user.id && msg.receiver_id !== user.id)) {
    return c.json({ error: '私信消息不存在或无权操作' }, 404);
  }

  if (msg.sender_id === user.id) {
    await c.env.DB.prepare(
      'UPDATE direct_messages SET deleted_by_sender = 1 WHERE id = ?',
    )
      .bind(messageId)
      .run();
  } else {
    await c.env.DB.prepare(
      'UPDATE direct_messages SET deleted_by_receiver = 1, is_read = 1 WHERE id = ?',
    )
      .bind(messageId)
      .run();
  }

  const totalUnread = await getMessagesUnreadCount(c.env.DB, user.id);

  return c.json({
    ok: true,
    messageId,
    totalUnread,
  });
});
