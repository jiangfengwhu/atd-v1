import type { D1Database } from '@cloudflare/workers-types';
import type { Bindings } from '../types';

export type ReportTargetType = 'post' | 'comment' | 'user' | 'message';
export type ReportStatus = 'pending' | 'resolved' | 'dismissed';
export type ReportReasonCategory =
  | 'spam'
  | 'harassment'
  | 'hate_speech'
  | 'misinformation'
  | 'inappropriate'
  | 'impersonation'
  | 'other';

export const REPORT_TARGET_TYPES = new Set<ReportTargetType>([
  'post',
  'comment',
  'user',
  'message',
]);

export const REPORT_STATUSES = new Set<ReportStatus>([
  'pending',
  'resolved',
  'dismissed',
]);

export const REPORT_REASON_CATEGORIES = new Set<ReportReasonCategory>([
  'spam',
  'harassment',
  'hate_speech',
  'misinformation',
  'inappropriate',
  'impersonation',
  'other',
]);

export const REPORT_REASON_LABELS: Record<ReportReasonCategory, string> = {
  spam: '垃圾广告或刷屏',
  harassment: '骚扰、辱骂或人身攻击',
  hate_speech: '仇恨言论或歧视内容',
  misinformation: '虚假信息或误导内容',
  inappropriate: '色情低俗或违规内容',
  impersonation: '冒充他人或异常账号',
  other: '其他违规问题',
};

export const REPORT_STATUS_LABELS: Record<ReportStatus, string> = {
  pending: '待处理',
  resolved: '已处理',
  dismissed: '已驳回',
};

export const REPORT_RATE_LIMIT_WINDOW_MS = 60 * 60 * 1000;
export const REPORT_RATE_LIMIT_MAX_PER_HOUR = 15;

export function isValidReportTargetType(
  value: string,
): value is ReportTargetType {
  return REPORT_TARGET_TYPES.has(value as ReportTargetType);
}

export function isValidReportStatus(value: string): value is ReportStatus {
  return REPORT_STATUSES.has(value as ReportStatus);
}

export function isValidReportReasonCategory(
  value: string,
): value is ReportReasonCategory {
  return REPORT_REASON_CATEGORIES.has(value as ReportReasonCategory);
}

export interface BlockState {
  isBlockedByMe: boolean;
  hasBlockedMe: boolean;
}

export interface MuteState {
  isMutedByMe: boolean;
  muteNotifications: boolean;
  expiresAt: string | null;
}

/**
 * Returns true if either userA has blocked userB or userB has blocked userA.
 * Uses composite PK (blocker_id, blocked_id) via two point lookups.
 */
export async function hasBlockBetween(
  db: D1Database,
  userA: string,
  userB: string,
): Promise<boolean> {
  if (!userA || !userB || userA === userB) return false;
  const row = await db
    .prepare(
      `SELECT 1 AS ok FROM user_blocks WHERE blocker_id = ? AND blocked_id = ?
       UNION ALL
       SELECT 1 AS ok FROM user_blocks WHERE blocker_id = ? AND blocked_id = ?
       LIMIT 1`,
    )
    .bind(userA, userB, userB, userA)
    .first<{ ok: number }>();
  return Boolean(row?.ok);
}

/**
 * Returns directional block flags between viewerId and targetId.
 */
export async function getBlockStateBetween(
  db: D1Database,
  viewerId: string,
  targetId: string,
): Promise<BlockState> {
  if (!viewerId || !targetId || viewerId === targetId) {
    return { isBlockedByMe: false, hasBlockedMe: false };
  }
  const [byMeRes, blockedMeRes] = await db.batch([
    db
      .prepare(
        'SELECT 1 AS ok FROM user_blocks WHERE blocker_id = ? AND blocked_id = ? LIMIT 1',
      )
      .bind(viewerId, targetId),
    db
      .prepare(
        'SELECT 1 AS ok FROM user_blocks WHERE blocker_id = ? AND blocked_id = ? LIMIT 1',
      )
      .bind(targetId, viewerId),
  ]);
  const byMe = byMeRes.results?.[0] as { ok: number } | undefined;
  const blockedMe = blockedMeRes.results?.[0] as { ok: number } | undefined;
  return {
    isBlockedByMe: Boolean(byMe?.ok),
    hasBlockedMe: Boolean(blockedMe?.ok),
  };
}

/**
 * Returns active mute state from viewerId toward targetId.
 */
export async function getMuteState(
  db: D1Database,
  viewerId: string,
  targetId: string,
  nowIso: string = new Date().toISOString(),
): Promise<MuteState> {
  if (!viewerId || !targetId || viewerId === targetId) {
    return { isMutedByMe: false, muteNotifications: false, expiresAt: null };
  }
  const row = await db
    .prepare(
      `SELECT mute_notifications, expires_at
       FROM user_mutes
       WHERE muter_id = ? AND muted_id = ?
         AND (expires_at IS NULL OR expires_at > ?)
       LIMIT 1`,
    )
    .bind(viewerId, targetId, nowIso)
    .first<{ mute_notifications: number; expires_at: string | null }>();
  if (!row) {
    return { isMutedByMe: false, muteNotifications: false, expiresAt: null };
  }
  return {
    isMutedByMe: true,
    muteNotifications: Boolean(row.mute_notifications),
    expiresAt: row.expires_at ?? null,
  };
}

/**
 * Returns true if a notification from actorId to recipientId must be suppressed
 * due to bidirectional block or active mute with mute_notifications enabled.
 */
export async function shouldSuppressNotification(
  db: D1Database,
  recipientId: string,
  actorId: string,
  nowIso: string = new Date().toISOString(),
): Promise<boolean> {
  if (!recipientId || !actorId || recipientId === actorId) return false;
  const row = await db
    .prepare(
      `SELECT 1 AS ok FROM user_blocks WHERE blocker_id = ? AND blocked_id = ?
       UNION ALL
       SELECT 1 AS ok FROM user_blocks WHERE blocker_id = ? AND blocked_id = ?
       UNION ALL
       SELECT 1 AS ok FROM user_mutes
       WHERE muter_id = ? AND muted_id = ? AND mute_notifications = 1
         AND (expires_at IS NULL OR expires_at > ?)
       LIMIT 1`,
    )
    .bind(
      recipientId,
      actorId,
      actorId,
      recipientId,
      recipientId,
      actorId,
      nowIso,
    )
    .first<{ ok: number }>();
  return Boolean(row?.ok);
}

/**
 * Builds index-backed NOT EXISTS clauses to hide content authored by
 * bidirectionally blocked users or actively muted users.
 */
export function buildAuthorVisibilityFilter(
  authorColumn: string,
  viewerId: string,
  nowIso: string = new Date().toISOString(),
): { clauses: string[]; params: string[] } {
  return {
    clauses: [
      `NOT EXISTS (SELECT 1 FROM user_blocks ub WHERE ub.blocker_id = ? AND ub.blocked_id = ${authorColumn})`,
      `NOT EXISTS (SELECT 1 FROM user_blocks ub WHERE ub.blocker_id = ${authorColumn} AND ub.blocked_id = ?)`,
      `NOT EXISTS (SELECT 1 FROM user_mutes um WHERE um.muter_id = ? AND um.muted_id = ${authorColumn} AND (um.expires_at IS NULL OR um.expires_at > ?))`,
    ],
    params: [viewerId, viewerId, viewerId, nowIso],
  };
}

/**
 * Builds index-backed NOT EXISTS clauses to exclude notifications from
 * bidirectionally blocked actors or actors muted with mute_notifications = 1.
 */
export function buildNotificationVisibilityFilter(
  actorColumn: string,
  recipientId: string,
  nowIso: string = new Date().toISOString(),
): { clauses: string[]; params: string[] } {
  return {
    clauses: [
      `NOT EXISTS (SELECT 1 FROM user_blocks ub WHERE ub.blocker_id = ? AND ub.blocked_id = ${actorColumn})`,
      `NOT EXISTS (SELECT 1 FROM user_blocks ub WHERE ub.blocker_id = ${actorColumn} AND ub.blocked_id = ?)`,
      `NOT EXISTS (SELECT 1 FROM user_mutes um WHERE um.muter_id = ? AND um.muted_id = ${actorColumn} AND um.mute_notifications = 1 AND (um.expires_at IS NULL OR um.expires_at > ?))`,
    ],
    params: [recipientId, recipientId, recipientId, nowIso],
  };
}

/**
 * Deletes a comment (or comment reply) and updates post comment counters.
 * Leaves content_reports intact so moderation audit snapshots remain preserved.
 */
export async function deleteCommentOrReplyCascade(
  env: Pick<Bindings, 'DB'>,
  targetId: string,
): Promise<boolean> {
  const commentRow = await env.DB.prepare(
    'SELECT id, post_id FROM comments WHERE id = ? LIMIT 1',
  )
    .bind(targetId)
    .first<{ id: string; post_id: string }>();

  if (commentRow) {
    const repliesCountRow = await env.DB.prepare(
      'SELECT COUNT(*) AS cnt FROM comment_replies WHERE comment_id = ?',
    )
      .bind(targetId)
      .first<{ cnt: number }>();
    const totalRemoved = 1 + Number(repliesCountRow?.cnt ?? 0);

    await env.DB.batch([
      env.DB.prepare('DELETE FROM notifications WHERE comment_id = ?').bind(
        targetId,
      ),
      env.DB.prepare(
        "DELETE FROM comment_mentions WHERE target_type = 'comment' AND target_id = ?",
      ).bind(targetId),
      env.DB.prepare(
        `DELETE FROM comment_mentions
         WHERE target_type = 'reply'
           AND target_id IN (SELECT id FROM comment_replies WHERE comment_id = ?)`,
      ).bind(targetId),
      env.DB.prepare(
        'DELETE FROM comment_ticket_events WHERE comment_id = ?',
      ).bind(targetId),
      env.DB.prepare('DELETE FROM comment_replies WHERE comment_id = ?').bind(
        targetId,
      ),
      env.DB.prepare('DELETE FROM comments WHERE id = ?').bind(targetId),
      env.DB.prepare(
        'UPDATE posts SET comments_count = MAX(0, comments_count - ?) WHERE id = ?',
      ).bind(totalRemoved, commentRow.post_id),
    ]);
    return true;
  }

  const replyRow = await env.DB.prepare(
    'SELECT id, post_id FROM comment_replies WHERE id = ? LIMIT 1',
  )
    .bind(targetId)
    .first<{ id: string; post_id: string }>();

  if (replyRow) {
    await env.DB.batch([
      env.DB.prepare(
        "DELETE FROM comment_mentions WHERE target_type = 'reply' AND target_id = ?",
      ).bind(targetId),
      env.DB.prepare('DELETE FROM comment_replies WHERE id = ?').bind(targetId),
      env.DB.prepare(
        'UPDATE posts SET comments_count = MAX(0, comments_count - 1) WHERE id = ?',
      ).bind(replyRow.post_id),
    ]);
    return true;
  }

  return false;
}
