import type {
  D1Database,
  D1PreparedStatement,
} from '@cloudflare/workers-types';
import { Hono } from 'hono';
import {
  isValidDmReactionEmoji,
  isWithinDmRecallWindow,
} from '../../shared/dm';
import { runInBackground } from '../lib/background';
import { projectProtectedContent } from '../lib/content-protection';
import {
  checkDmPermission,
  evaluateDmPermission,
  isValidDmPolicy,
  normalizeDmPolicy,
} from '../lib/dm-privacy';
import {
  canViewPostVisibility,
  normalizePostVisibility,
} from '../lib/post-visibility';
import {
  type DmReactionItem,
  pushUserEvent,
  type SharedPostSummary,
} from '../lib/realtime';
import { getBlockStateBetween } from '../lib/safety';
import {
  escapeSqlLike,
  isValidUploadPath,
  sanitizeDmImages,
} from '../lib/validation';
import type { AppEnv } from '../types';
import { getSessionUser } from './auth';

export function buildMessagesUnreadCountStatement(
  db: D1Database,
  userId: string,
): D1PreparedStatement {
  return db
    .prepare(
      `SELECT COUNT(*) AS cnt
       FROM direct_messages
       WHERE receiver_id = ? AND is_read = 0
         AND deleted_by_receiver = 0
         AND recalled_at IS NULL
         AND NOT EXISTS (
           SELECT 1 FROM user_blocks ub
           WHERE ub.blocker_id = ? AND ub.blocked_id = direct_messages.sender_id
         )`,
    )
    .bind(userId, userId);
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
  is_official?: number;
  official_badge?: string;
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
  is_following: number;
  is_follower: number;
  last_dm_at: string | null;
  is_blocked: number;
}

const UNICODE_PREFIX_UPPER_SUFFIX = '\u{10FFFF}';

export const DM_CONVERSATIONS_QUERY = `WITH per_direction AS (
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
  SUM(ca.unread_count) OVER () AS total_unread,
  COUNT(*) OVER () AS total_conversations,
  u.id AS peer_id,
  u.nickname AS peer_nickname,
  u.avatar_seed AS peer_avatar_seed,
  COALESCE(up.avatar_url, '') AS peer_avatar_url,
  COALESCE(up.bio, '') AS peer_bio
FROM conv_agg ca
INNER JOIN direct_messages dm ON dm.id = ca.last_message_id
LEFT JOIN direct_message_post_shares dmps ON dmps.message_id = dm.id
INNER JOIN users u ON u.id = CASE WHEN dm.sender_id = ? THEN dm.receiver_id ELSE dm.sender_id END
LEFT JOIN user_profiles up ON up.user_id = u.id
WHERE NOT EXISTS (
  SELECT 1 FROM user_blocks ub
  WHERE ub.blocker_id = ?1 AND ub.blocked_id = u.id
)
ORDER BY dm.created_at DESC, dm.id DESC
LIMIT ? OFFSET ?`;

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
  peer_id: string;
  peer_nickname: string;
  peer_avatar_seed: string;
  peer_avatar_url: string;
  peer_bio: string;
}

interface DmThreadRow {
  id: string;
  conversation_key: string;
  sender_id: string;
  receiver_id: string;
  content: string;
  images_json: string | null;
  recalled_at: string | null;
  is_read: number;
  created_at: string;
  shared_post_id: string | null;
  post_exists_id: string | null;
  post_content: string | null;
  post_image_url: string | null;
  post_visibility: string | null;
  post_content_warning: string | null;
  post_is_sensitive: number | null;
  post_created_at: string | null;
  post_author_id: string | null;
  post_author_nickname: string | null;
  post_author_avatar_seed: string | null;
  post_author_avatar_url: string | null;
  post_author_is_official: number | null;
  post_author_official_badge: string | null;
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
    },
    createdAt: row.post_created_at ?? null,
  };
}

export const SHARE_RECIPIENTS_QUERIES = {
  defaultCandidates: `WITH dm_peers AS (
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
  ),
  candidates AS (
    SELECT peer_id AS user_id FROM dm_peers
    UNION
    SELECT following_id AS user_id FROM user_follows WHERE follower_id = ?
    UNION
    SELECT follower_id AS user_id FROM user_follows WHERE following_id = ?
    UNION
    SELECT id AS user_id FROM (
      SELECT id FROM users ORDER BY created_at DESC, id LIMIT ?
    )
  )
  SELECT
    u.id,
    u.nickname,
    u.avatar_seed,
    COALESCE(up.avatar_url, '') AS avatar_url,
    COALESCE(up.bio, '') AS bio,
    COALESCE(up.dm_policy, 'everyone') AS dm_policy,
    CASE WHEN oa.user_id IS NOT NULL THEN 1 ELSE 0 END AS is_official,
    COALESCE(oa.badge_label, '') AS official_badge,
    CASE WHEN uf_out.following_id IS NOT NULL THEN 1 ELSE 0 END AS is_following,
    CASE WHEN uf_in.follower_id IS NOT NULL THEN 1 ELSE 0 END AS is_follower,
    dp.last_dm_at AS last_dm_at,
    CASE WHEN ub_out.blocked_id IS NOT NULL OR ub_in.blocker_id IS NOT NULL THEN 1 ELSE 0 END AS is_blocked
  FROM candidates c
  INNER JOIN users u ON u.id = c.user_id
  LEFT JOIN dm_peers dp ON dp.peer_id = u.id
  LEFT JOIN user_profiles up ON up.user_id = u.id
  LEFT JOIN official_accounts oa ON oa.user_id = u.id
  LEFT JOIN user_follows uf_out ON uf_out.follower_id = ? AND uf_out.following_id = u.id
  LEFT JOIN user_follows uf_in ON uf_in.follower_id = u.id AND uf_in.following_id = ?
  LEFT JOIN user_blocks ub_out ON ub_out.blocker_id = ?1 AND ub_out.blocked_id = u.id
  LEFT JOIN user_blocks ub_in ON ub_in.blocker_id = u.id AND ub_in.blocked_id = ?1
  WHERE u.id != ?
  ORDER BY
    CASE WHEN dp.last_dm_at IS NOT NULL THEN 1 ELSE 0 END DESC,
    CASE WHEN uf_out.following_id IS NOT NULL AND uf_in.follower_id IS NOT NULL THEN 1 ELSE 0 END DESC,
    is_following DESC,
    is_follower DESC,
    dp.last_dm_at DESC,
    u.created_at DESC
  LIMIT ?`,
  searchByNicknamePrefix: `WITH dm_peers AS (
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
  )
  SELECT
    u.id,
    u.nickname,
    u.avatar_seed,
    COALESCE(up.avatar_url, '') AS avatar_url,
    COALESCE(up.bio, '') AS bio,
    COALESCE(up.dm_policy, 'everyone') AS dm_policy,
    CASE WHEN oa.user_id IS NOT NULL THEN 1 ELSE 0 END AS is_official,
    COALESCE(oa.badge_label, '') AS official_badge,
    CASE WHEN uf_out.following_id IS NOT NULL THEN 1 ELSE 0 END AS is_following,
    CASE WHEN uf_in.follower_id IS NOT NULL THEN 1 ELSE 0 END AS is_follower,
    dp.last_dm_at AS last_dm_at,
    CASE WHEN ub_out.blocked_id IS NOT NULL OR ub_in.blocker_id IS NOT NULL THEN 1 ELSE 0 END AS is_blocked
  FROM users u
  LEFT JOIN dm_peers dp ON dp.peer_id = u.id
  LEFT JOIN user_profiles up ON up.user_id = u.id
  LEFT JOIN official_accounts oa ON oa.user_id = u.id
  LEFT JOIN user_follows uf_out ON uf_out.follower_id = ? AND uf_out.following_id = u.id
  LEFT JOIN user_follows uf_in ON uf_in.follower_id = u.id AND uf_in.following_id = ?
  LEFT JOIN user_blocks ub_out ON ub_out.blocker_id = ?1 AND ub_out.blocked_id = u.id
  LEFT JOIN user_blocks ub_in ON ub_in.blocker_id = u.id AND ub_in.blocked_id = ?1
  WHERE u.nickname_lower >= ?
    AND u.nickname_lower < ?
    AND u.id != ?
  ORDER BY
    CASE WHEN dp.last_dm_at IS NOT NULL THEN 1 ELSE 0 END DESC,
    CASE WHEN uf_out.following_id IS NOT NULL AND uf_in.follower_id IS NOT NULL THEN 1 ELSE 0 END DESC,
    is_following DESC,
    is_follower DESC,
    dp.last_dm_at DESC,
    u.created_at DESC
  LIMIT ?`,
  searchByNicknameInfix: `WITH dm_peers AS (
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
  )
  SELECT
    u.id,
    u.nickname,
    u.avatar_seed,
    COALESCE(up.avatar_url, '') AS avatar_url,
    COALESCE(up.bio, '') AS bio,
    COALESCE(up.dm_policy, 'everyone') AS dm_policy,
    CASE WHEN oa.user_id IS NOT NULL THEN 1 ELSE 0 END AS is_official,
    COALESCE(oa.badge_label, '') AS official_badge,
    CASE WHEN uf_out.following_id IS NOT NULL THEN 1 ELSE 0 END AS is_following,
    CASE WHEN uf_in.follower_id IS NOT NULL THEN 1 ELSE 0 END AS is_follower,
    dp.last_dm_at AS last_dm_at,
    CASE WHEN ub_out.blocked_id IS NOT NULL OR ub_in.blocker_id IS NOT NULL THEN 1 ELSE 0 END AS is_blocked
  FROM users u
  LEFT JOIN dm_peers dp ON dp.peer_id = u.id
  LEFT JOIN user_profiles up ON up.user_id = u.id
  LEFT JOIN official_accounts oa ON oa.user_id = u.id
  LEFT JOIN user_follows uf_out ON uf_out.follower_id = ? AND uf_out.following_id = u.id
  LEFT JOIN user_follows uf_in ON uf_in.follower_id = u.id AND uf_in.following_id = ?
  LEFT JOIN user_blocks ub_out ON ub_out.blocker_id = ?1 AND ub_out.blocked_id = u.id
  LEFT JOIN user_blocks ub_in ON ub_in.blocker_id = u.id AND ub_in.blocked_id = ?1
  WHERE u.id != ?
    AND u.nickname_lower LIKE ? ESCAPE '\\'
    AND (u.nickname_lower < ? OR u.nickname_lower >= ?)
  ORDER BY
    CASE WHEN dp.last_dm_at IS NOT NULL THEN 1 ELSE 0 END DESC,
    CASE WHEN uf_out.following_id IS NOT NULL AND uf_in.follower_id IS NOT NULL THEN 1 ELSE 0 END DESC,
    is_following DESC,
    is_follower DESC,
    dp.last_dm_at DESC,
    u.created_at DESC
  LIMIT ?`,
} as const;

export const messageRoutes = new Hono<AppEnv>();

messageRoutes.get('/privacy', async (c) => {
  const user = await getSessionUser(c);
  if (!user) {
    return c.json({ error: '请先登录' }, 401);
  }

  const row = await c.env.DB.prepare(
    'SELECT dm_policy FROM user_profiles WHERE user_id = ? LIMIT 1',
  )
    .bind(user.id)
    .first<{ dm_policy?: string | null }>();

  return c.json({
    dmPolicy: normalizeDmPolicy(row?.dm_policy),
  });
});

messageRoutes.put('/privacy', async (c) => {
  const user = await getSessionUser(c);
  if (!user) {
    return c.json({ error: '请先登录' }, 401);
  }

  const body = await c.req.json<{ dmPolicy?: unknown }>().catch(() => null);
  if (!body || typeof body !== 'object' || !isValidDmPolicy(body.dmPolicy)) {
    return c.json(
      { error: '私信接收权限参数无效，仅支持 everyone、following 或 none' },
      400,
    );
  }

  const nextPolicy = body.dmPolicy;
  const nowIso = new Date().toISOString();

  await c.env.DB.prepare(
    `INSERT INTO user_profiles (user_id, avatar_url, bio, dm_policy, updated_at)
     VALUES (?, '', '', ?, ?)
     ON CONFLICT(user_id) DO UPDATE SET
       dm_policy = excluded.dm_policy,
       updated_at = excluded.updated_at`,
  )
    .bind(user.id, nextPolicy, nowIso)
    .run();

  return c.json({
    ok: true,
    dmPolicy: nextPolicy,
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

messageRoutes.get('/conversations', async (c) => {
  const user = await getSessionUser(c);
  if (!user) {
    return c.json({ error: '请先登录' }, 401);
  }

  const limitRaw = c.req.query('limit');
  const offsetRaw = c.req.query('offset');
  const limit = limitRaw !== undefined ? Number(limitRaw) : 50;
  const offset = offsetRaw !== undefined ? Number(offsetRaw) : 0;

  if (
    limitRaw === '' ||
    offsetRaw === '' ||
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > 100 ||
    !Number.isInteger(offset) ||
    offset < 0
  ) {
    return c.json({ error: '分页参数无效' }, 400);
  }

  const convRows = await c.env.DB.prepare(DM_CONVERSATIONS_QUERY)
    .bind(user.id, user.id, user.id, limit, offset)
    .all<DmConversationRow>();

  const rows = convRows.results ?? [];
  const totalConversations =
    rows.length > 0 ? Number(rows[0].total_conversations ?? rows.length) : 0;
  const hasMore = rows.length > 0 && offset + rows.length < totalConversations;
  const totalUnread =
    rows.length > 0
      ? Number(rows[0].total_unread ?? 0)
      : offset > 0
        ? await getMessagesUnreadCount(c.env.DB, user.id)
        : 0;

  const conversations = rows.map((row) => {
    const isRecalled = Boolean(row.recalled_at);
    const imagesCount = isRecalled
      ? 0
      : parseDmImagesJson(row.images_json).length;
    return {
      peer: {
        id: row.peer_id,
        nickname: row.peer_nickname,
        avatarSeed: row.peer_avatar_seed,
        avatarUrl: row.peer_avatar_url ?? '',
        bio: row.peer_bio ?? '',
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
    };
  });

  return c.json({
    conversations,
    totalUnread,
    hasMore,
  });
});

messageRoutes.get('/with/:peerId', async (c) => {
  const user = await getSessionUser(c);
  if (!user) {
    return c.json({ error: '请先登录' }, 401);
  }

  const peerId = c.req.param('peerId');
  if (peerId === user.id) {
    return c.json({ error: '不能与自己建立私信会话' }, 400);
  }

  const limitRaw = c.req.query('limit');
  const offsetRaw = c.req.query('offset');
  const limit = limitRaw !== undefined ? Number(limitRaw) : 50;
  const offset = offsetRaw !== undefined ? Number(offsetRaw) : 0;

  if (
    limitRaw === '' ||
    offsetRaw === '' ||
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > 100 ||
    !Number.isInteger(offset) ||
    offset < 0
  ) {
    return c.json({ error: '分页参数无效' }, 400);
  }

  const convKey = buildConversationKey(user.id, peerId);

  const [
    peerRes,
    blockedByMeRes,
    hasBlockedMeRes,
    peerFollowsMeRes,
    readRes,
    countRes,
    rowsRes,
    reactionsRes,
  ] = await c.env.DB.batch([
    c.env.DB.prepare(
      `SELECT u.id, u.nickname, u.avatar_seed,
              COALESCE(up.avatar_url, '') AS avatar_url,
              COALESCE(up.bio, '') AS bio,
              COALESCE(up.dm_policy, 'everyone') AS dm_policy,
              CASE WHEN oa.user_id IS NOT NULL THEN 1 ELSE 0 END AS is_official,
              COALESCE(oa.badge_label, '') AS official_badge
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
      'UPDATE direct_messages SET is_read = 1 WHERE conversation_key = ? AND receiver_id = ? AND is_read = 0 AND deleted_by_receiver = 0',
    ).bind(convKey, user.id),
    c.env.DB.prepare(
      `SELECT COUNT(*) AS total
       FROM direct_messages
       WHERE conversation_key = ?
         AND NOT (sender_id = ? AND deleted_by_sender = 1)
         AND NOT (receiver_id = ? AND deleted_by_receiver = 1)`,
    ).bind(convKey, user.id, user.id),
    c.env.DB.prepare(
      `SELECT dm.id, dm.conversation_key, dm.sender_id, dm.receiver_id, dm.content,
              dm.images_json, dm.recalled_at, dm.is_read, dm.created_at,
              dmps.post_id AS shared_post_id,
              p.id AS post_exists_id,
              p.content AS post_content,
              p.image_url AS post_image_url,
              p.visibility AS post_visibility,
              p.content_warning AS post_content_warning,
              p.is_sensitive AS post_is_sensitive,
              p.created_at AS post_created_at,
              pu.id AS post_author_id,
              pu.nickname AS post_author_nickname,
              pu.avatar_seed AS post_author_avatar_seed,
              COALESCE(pup.avatar_url, '') AS post_author_avatar_url,
              CASE WHEN poa.user_id IS NOT NULL THEN 1 ELSE 0 END AS post_author_is_official,
              COALESCE(poa.badge_label, '') AS post_author_official_badge,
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
       LEFT JOIN direct_message_post_shares dmps ON dmps.message_id = dm.id
       LEFT JOIN posts p ON p.id = dmps.post_id
       LEFT JOIN users pu ON pu.id = p.author_id
       LEFT JOIN user_profiles pup ON pup.user_id = pu.id
       LEFT JOIN official_accounts poa ON poa.user_id = pu.id
       WHERE dm.conversation_key = ?
         AND NOT (dm.sender_id = ? AND dm.deleted_by_sender = 1)
         AND NOT (dm.receiver_id = ? AND dm.deleted_by_receiver = 1)
       ORDER BY dm.created_at DESC, dm.id DESC
       LIMIT ? OFFSET ?`,
    ).bind(
      user.id,
      user.id,
      user.id,
      user.id,
      user.id,
      user.id,
      user.id,
      convKey,
      user.id,
      user.id,
      limit,
      offset,
    ),
    c.env.DB.prepare(
      `SELECT r.message_id, r.emoji, r.user_id
       FROM direct_message_reactions r
       WHERE r.message_id IN (
         SELECT dm.id
         FROM direct_messages dm
         WHERE dm.conversation_key = ?
           AND NOT (dm.sender_id = ? AND dm.deleted_by_sender = 1)
           AND NOT (dm.receiver_id = ? AND dm.deleted_by_receiver = 1)
         ORDER BY dm.created_at DESC, dm.id DESC
         LIMIT ? OFFSET ?
       )
       ORDER BY r.created_at ASC`,
    ).bind(convKey, user.id, user.id, limit, offset),
  ]);

  const peer = (peerRes?.results?.[0] as PeerRow | undefined) ?? null;
  if (!peer) {
    return c.json({ error: '用户不存在' }, 404);
  }

  if (readRes?.meta?.changes && readRes.meta.changes > 0) {
    const readAt = new Date().toISOString();
    runInBackground(
      c,
      async () => {
        const totalUnread = await getMessagesUnreadCount(c.env.DB, user.id);
        await Promise.all([
          pushUserEvent(c.env, user.id, {
            type: 'dm:read',
            peerId,
            totalUnread,
          }),
          pushUserEvent(c.env, peerId, {
            type: 'dm:peer_read',
            peerId: user.id,
            readAt,
          }),
        ]);
      },
      'dm-open-read-sync',
    );
  }

  const blockState = {
    isBlockedByMe: Boolean(
      (blockedByMeRes?.results?.[0] as { ok: number } | undefined)?.ok,
    ),
    hasBlockedMe: Boolean(
      (hasBlockedMeRes?.results?.[0] as { ok: number } | undefined)?.ok,
    ),
  };
  const peerFollowsMeRow =
    (peerFollowsMeRes?.results?.[0] as { ok: number } | undefined) ?? null;
  const countRow =
    (countRes?.results?.[0] as { total: number } | undefined) ?? null;
  const total = Number(countRow?.total ?? 0);

  const fetchedRows = (rowsRes?.results as DmThreadRow[] | undefined) ?? [];
  const chronologicalRows = [...fetchedRows].reverse();
  const hasMore = offset + fetchedRows.length < total;

  const reactionsByMessageId = new Map<
    string,
    Array<{ emoji: string; user_id: string }>
  >();
  const fetchedReactionRows =
    (reactionsRes?.results as
      | Array<{ message_id: string; emoji: string; user_id: string }>
      | undefined) ?? [];
  for (const r of fetchedReactionRows) {
    const list = reactionsByMessageId.get(r.message_id);
    if (list) {
      list.push(r);
    } else {
      reactionsByMessageId.set(r.message_id, [r]);
    }
  }

  const peerIsOfficial = Boolean(peer.is_official);
  const dmPermission = evaluateDmPermission({
    dmPolicy: normalizeDmPolicy(peer.dm_policy),
    recipientFollowsSender: Boolean(peerFollowsMeRow?.ok),
    isBlocked: blockState.isBlockedByMe || blockState.hasBlockedMe,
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
    },
    blockState,
    canMessage: dmPermission.canMessage,
    dmBlockedReason: dmPermission.reason,
    peerDmPolicy: dmPermission.dmPolicy,
    messages: chronologicalRows.map((m) => {
      const isRecalled = Boolean(m.recalled_at);
      return {
        id: m.id,
        senderId: m.sender_id,
        receiverId: m.receiver_id,
        content: isRecalled ? '' : m.content,
        images: isRecalled ? [] : parseDmImagesJson(m.images_json),
        sharedPost: isRecalled ? null : serializeSharedPost(m, user.id),
        recalledAt: m.recalled_at ?? null,
        reactions: isRecalled
          ? []
          : aggregateReactionsForUser(
              reactionsByMessageId.get(m.id) ?? [],
              user.id,
            ),
        isRead: Boolean(m.is_read),
        createdAt: m.created_at,
      };
    }),
    total,
    hasMore,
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

  const peer = await c.env.DB.prepare(
    'SELECT id FROM users WHERE id = ? LIMIT 1',
  )
    .bind(peerId)
    .first<{ id: string }>();
  if (!peer) {
    return c.json({ error: '用户不存在' }, 404);
  }

  const convKey = buildConversationKey(user.id, peerId);
  const readRes = await c.env.DB.prepare(
    'UPDATE direct_messages SET is_read = 1 WHERE conversation_key = ? AND receiver_id = ? AND is_read = 0 AND deleted_by_receiver = 0',
  )
    .bind(convKey, user.id)
    .run();

  const totalUnread = await getMessagesUnreadCount(c.env.DB, user.id);
  const readAt = new Date().toISOString();
  const hasNewlyRead = Boolean(
    readRes.meta.changes && readRes.meta.changes > 0,
  );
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
      if (hasNewlyRead) {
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

messageRoutes.post('/with/:peerId', async (c) => {
  const user = await getSessionUser(c);
  if (!user) {
    return c.json({ error: '请先登录后再发送私信' }, 401);
  }

  const peerId = c.req.param('peerId');
  if (peerId === user.id) {
    return c.json({ error: '不能给自己发送私信' }, 400);
  }

  const peer = await c.env.DB.prepare(
    'SELECT id FROM users WHERE id = ? LIMIT 1',
  )
    .bind(peerId)
    .first<{ id: string }>();
  if (!peer) {
    return c.json({ error: '接收用户不存在' }, 404);
  }

  const permission = await checkDmPermission(c.env.DB, user.id, peerId);
  if (!permission.canMessage) {
    return c.json(
      {
        error:
          permission.reason ?? '由于隐私或安全限制，暂时无法向该用户发送私信',
      },
      403,
    );
  }

  const body = await c.req
    .json<{ content?: unknown; images?: unknown }>()
    .catch(() => null);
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

  const convKey = buildConversationKey(user.id, peerId);
  const msgId = crypto.randomUUID();
  const nowIso = new Date().toISOString();

  await c.env.DB.prepare(
    `INSERT INTO direct_messages (id, conversation_key, sender_id, receiver_id, content, images_json, is_read, created_at)
     VALUES (?, ?, ?, ?, ?, ?, 0, ?)`,
  )
    .bind(
      msgId,
      convKey,
      user.id,
      peerId,
      content,
      JSON.stringify(images),
      nowIso,
    )
    .run();

  const messagePayload = {
    id: msgId,
    conversationKey: convKey,
    senderId: user.id,
    receiverId: peerId,
    content,
    images,
    sharedPost: null,
    recalledAt: null,
    reactions: [] as DmReactionItem[],
    isRead: false,
    createdAt: nowIso,
  };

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
      const [receiverUnread, senderUnread] = await Promise.all([
        getMessagesUnreadCount(c.env.DB, peerId),
        getMessagesUnreadCount(c.env.DB, user.id),
      ]);

      await Promise.all([
        pushUserEvent(c.env, peerId, {
          type: 'dm:new',
          message: messagePayload,
          sender: senderPayload,
          receiverId: peerId,
          totalUnread: receiverUnread,
        }),
        pushUserEvent(c.env, user.id, {
          type: 'dm:new',
          message: messagePayload,
          sender: senderPayload,
          receiverId: peerId,
          totalUnread: senderUnread,
        }),
      ]);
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

  const msg = await c.env.DB.prepare(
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

  if (!msg || (msg.sender_id !== user.id && msg.receiver_id !== user.id)) {
    return c.json({ error: '私信消息不存在或无权操作' }, 404);
  }

  const isDeletedForMe =
    (msg.sender_id === user.id && Boolean(msg.deleted_by_sender)) ||
    (msg.receiver_id === user.id && Boolean(msg.deleted_by_receiver));
  if (isDeletedForMe) {
    return c.json({ error: '私信消息不存在或无权操作' }, 404);
  }

  if (msg.recalled_at) {
    return c.json({ error: '已撤回的消息不支持表情回应' }, 400);
  }

  const peerId = msg.sender_id === user.id ? msg.receiver_id : msg.sender_id;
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

  const reactionRows = await c.env.DB.prepare(
    `SELECT emoji, user_id
     FROM direct_message_reactions
     WHERE message_id = ?
     ORDER BY created_at ASC`,
  )
    .bind(messageId)
    .all<{ emoji: string; user_id: string }>();

  const rowsList = reactionRows.results ?? [];
  const reactionsForUser = aggregateReactionsForUser(rowsList, user.id);
  const reactionsForPeer = aggregateReactionsForUser(rowsList, peerId);

  runInBackground(
    c,
    async () => {
      await Promise.all([
        pushUserEvent(c.env, user.id, {
          type: 'dm:reaction',
          peerId,
          messageId,
          reactions: reactionsForUser,
        }),
        pushUserEvent(c.env, peerId, {
          type: 'dm:reaction',
          peerId: user.id,
          messageId,
          reactions: reactionsForPeer,
        }),
      ]);
    },
    'dm-reaction-add-push',
  );

  return c.json({
    ok: true,
    messageId,
    reactions: reactionsForUser,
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

  const msg = await c.env.DB.prepare(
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

  if (!msg || (msg.sender_id !== user.id && msg.receiver_id !== user.id)) {
    return c.json({ error: '私信消息不存在或无权操作' }, 404);
  }

  const isDeletedForMe =
    (msg.sender_id === user.id && Boolean(msg.deleted_by_sender)) ||
    (msg.receiver_id === user.id && Boolean(msg.deleted_by_receiver));
  if (isDeletedForMe) {
    return c.json({ error: '私信消息不存在或无权操作' }, 404);
  }

  if (msg.recalled_at) {
    return c.json({ error: '已撤回的消息不支持表情回应' }, 400);
  }

  const peerId = msg.sender_id === user.id ? msg.receiver_id : msg.sender_id;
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

  const reactionRows = await c.env.DB.prepare(
    `SELECT emoji, user_id
     FROM direct_message_reactions
     WHERE message_id = ?
     ORDER BY created_at ASC`,
  )
    .bind(messageId)
    .all<{ emoji: string; user_id: string }>();

  const rowsList = reactionRows.results ?? [];
  const reactionsForUser = aggregateReactionsForUser(rowsList, user.id);
  const reactionsForPeer = aggregateReactionsForUser(rowsList, peerId);

  runInBackground(
    c,
    async () => {
      await Promise.all([
        pushUserEvent(c.env, user.id, {
          type: 'dm:reaction',
          peerId,
          messageId,
          reactions: reactionsForUser,
        }),
        pushUserEvent(c.env, peerId, {
          type: 'dm:reaction',
          peerId: user.id,
          messageId,
          reactions: reactionsForPeer,
        }),
      ]);
    },
    'dm-reaction-remove-push',
  );

  return c.json({
    ok: true,
    messageId,
    reactions: reactionsForUser,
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
