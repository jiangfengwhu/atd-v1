import type {
  D1Database,
  D1PreparedStatement,
} from '@cloudflare/workers-types';
import type { Bindings } from '../types';
import { OFFICIAL_FEEDBACK_USER_ID, OFFICIAL_TRENDS_USER_ID } from './official';

export type ReportTargetType =
  'post' | 'comment' | 'user' | 'message' | 'moderation_list';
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
  'moderation_list',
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

export type MutedWordTarget = 'content' | 'tag' | 'both';
export type MutedWordActorScope = 'all' | 'exclude_following';

export const MUTED_WORD_TARGETS = new Set<MutedWordTarget>([
  'content',
  'tag',
  'both',
]);

export const MUTED_WORD_ACTOR_SCOPES = new Set<MutedWordActorScope>([
  'all',
  'exclude_following',
]);

export const MAX_MUTED_WORDS_PER_USER = 50;
export const MAX_MUTED_WORD_LENGTH = 64;

export interface MutedWordRule {
  id: string;
  keyword: string;
  target: MutedWordTarget;
  actorScope: MutedWordActorScope;
  muteNotifications: boolean;
  expiresAt: string | null;
  createdAt: string;
}

interface MutedWordRow {
  id: string;
  keyword: string;
  target: MutedWordTarget;
  actor_scope: MutedWordActorScope;
  mute_notifications: number;
  expires_at: string | null;
  created_at: string;
}

export function isValidMutedWordTarget(
  value: string,
): value is MutedWordTarget {
  return MUTED_WORD_TARGETS.has(value as MutedWordTarget);
}

export function isValidMutedWordActorScope(
  value: string,
): value is MutedWordActorScope {
  return MUTED_WORD_ACTOR_SCOPES.has(value as MutedWordActorScope);
}

export function normalizeMutedWordKeyword(raw: string): string {
  return raw.trim().replace(/^#+/, '').trim().toLowerCase();
}

export function serializeMutedWordRow(row: MutedWordRow): MutedWordRule {
  return {
    id: row.id,
    keyword: row.keyword,
    target: row.target,
    actorScope: row.actor_scope,
    muteNotifications: Boolean(row.mute_notifications),
    expiresAt: row.expires_at ?? null,
    createdAt: row.created_at,
  };
}

/**
 * Returns active (non-expired) muted word rules for a user.
 */
export async function getActiveMutedWords(
  db: D1Database,
  userId: string,
  options?: { nowIso?: string; onlyMuteNotifications?: boolean },
): Promise<MutedWordRule[]> {
  if (!userId) return [];
  const nowIso = options?.nowIso ?? new Date().toISOString();
  const notifClause = options?.onlyMuteNotifications
    ? 'AND mute_notifications = 1'
    : '';
  const rows = await db
    .prepare(
      `SELECT id, keyword, target, actor_scope, mute_notifications, expires_at, created_at
       FROM user_muted_words
       WHERE user_id = ?
         ${notifClause}
         AND (expires_at IS NULL OR expires_at > ?)
       ORDER BY created_at DESC
       LIMIT ?`,
    )
    .bind(userId, nowIso, MAX_MUTED_WORDS_PER_USER)
    .all<MutedWordRow>();
  return (rows.results ?? []).map(serializeMutedWordRow);
}

/**
 * Builds an index-backed statement checking whether a user has at least one active muted word rule.
 */
export function buildHasActiveMutedWordsStatement(
  db: D1Database,
  userId: string,
  options?: { nowIso?: string; onlyMuteNotifications?: boolean },
): D1PreparedStatement {
  const nowIso = options?.nowIso ?? new Date().toISOString();
  const notifClause = options?.onlyMuteNotifications
    ? 'AND mute_notifications = 1'
    : '';
  return db
    .prepare(
      `SELECT 1 AS ok
       FROM user_muted_words
       WHERE user_id = ?
         ${notifClause}
         AND (expires_at IS NULL OR expires_at > ?)
       LIMIT 1`,
    )
    .bind(userId, nowIso);
}

/**
 * Fast index-backed check for whether a user has at least one active muted word rule.
 * Allows feed and notification queries to skip extra SQL clauses when no rules exist.
 */
export async function hasActiveMutedWords(
  db: D1Database,
  userId: string,
  options?: { nowIso?: string; onlyMuteNotifications?: boolean },
): Promise<boolean> {
  if (!userId) return false;
  const row = await buildHasActiveMutedWordsStatement(
    db,
    userId,
    options,
  ).first<{ ok: number }>();
  return Boolean(row?.ok);
}

/**
 * Builds a constant-parameter SQL clause hiding posts matching any active muted word rule.
 * - Self-authored posts are always preserved.
 * - Rules with actor_scope = 'exclude_following' skip authors followed by viewerId.
 * - Uses INSTR(LOWER(...), mw.keyword) > 0 for literal case-insensitive substring matching
 *   (safe against LIKE wildcards %, _, \) and post_tags for normalized tag matching.
 */
export function buildPostMutedWordsFilter(
  postAlias: string,
  viewerId: string,
  nowIso: string = new Date().toISOString(),
): { clauses: string[]; params: string[] } {
  return {
    clauses: [
      `(${postAlias}.author_id = ? OR NOT EXISTS (
        SELECT 1
        FROM user_muted_words mw
        WHERE mw.user_id = ?
          AND (mw.expires_at IS NULL OR mw.expires_at > ?)
          AND (
            mw.actor_scope = 'all'
            OR NOT EXISTS (
              SELECT 1
              FROM user_follows uf_mw
              WHERE uf_mw.follower_id = ?
                AND uf_mw.following_id = ${postAlias}.author_id
            )
          )
          AND (
            (
              mw.target IN ('content', 'both')
              AND INSTR(LOWER(COALESCE(${postAlias}.content, '')), mw.keyword) > 0
            )
            OR (
              mw.target IN ('tag', 'both')
              AND EXISTS (
                SELECT 1
                FROM post_tags pt_mw
                WHERE pt_mw.post_id = ${postAlias}.id
                  AND LOWER(pt_mw.tag) = mw.keyword
              )
            )
          )
      ))`,
    ],
    params: [viewerId, viewerId, nowIso, viewerId],
  };
}

/**
 * Builds a constant-parameter SQL clause hiding comments or replies matching any active muted word rule.
 * - Self-authored comments/replies are always preserved.
 * - Rules with actor_scope = 'exclude_following' skip authors followed by viewerId.
 * - Uses INSTR(LOWER(...), mw.keyword) > 0 for content/both rules and '#' || mw.keyword for tag rules.
 */
export function buildCommentMutedWordsFilter(
  commentAlias: string,
  viewerId: string,
  nowIso: string = new Date().toISOString(),
): { clauses: string[]; params: string[] } {
  return {
    clauses: [
      `(${commentAlias}.author_id = ? OR NOT EXISTS (
        SELECT 1
        FROM user_muted_words mw
        WHERE mw.user_id = ?
          AND (mw.expires_at IS NULL OR mw.expires_at > ?)
          AND (
            mw.actor_scope = 'all'
            OR NOT EXISTS (
              SELECT 1
              FROM user_follows uf_mw
              WHERE uf_mw.follower_id = ?
                AND uf_mw.following_id = ${commentAlias}.author_id
            )
          )
          AND (
            (
              mw.target IN ('content', 'both')
              AND INSTR(LOWER(COALESCE(${commentAlias}.content, '')), mw.keyword) > 0
            )
            OR (
              mw.target IN ('tag', 'both')
              AND INSTR(LOWER(COALESCE(${commentAlias}.content, '')), '#' || mw.keyword) > 0
            )
          )
      ))`,
    ],
    params: [viewerId, viewerId, nowIso, viewerId],
  };
}

/**
 * Returns true if a notification should be suppressed from real-time push because
 * its preview, associated post content, or associated post tags match any active
 * muted word rule of recipientId with mute_notifications = 1.
 * Performs a fast index check via hasActiveMutedWords first for zero overhead when no rules exist.
 */
export async function shouldSuppressNotificationByMutedWords(
  db: D1Database,
  params: {
    recipientId: string;
    actorId: string;
    recipientFollowsActor?: boolean;
    postId?: string | null;
    contentPreview?: string;
    nowIso?: string;
    hasMutedWordRules?: boolean;
  },
): Promise<boolean> {
  const { recipientId, actorId } = params;
  if (!recipientId || !actorId || recipientId === actorId) return false;

  const nowIso = params.nowIso ?? new Date().toISOString();
  const hasRules =
    typeof params.hasMutedWordRules === 'boolean'
      ? params.hasMutedWordRules
      : await hasActiveMutedWords(db, recipientId, {
          nowIso,
          onlyMuteNotifications: true,
        });
  if (!hasRules) return false;

  const postId = params.postId ?? null;
  const contentPreview = params.contentPreview ?? '';

  const actorScopeClause =
    typeof params.recipientFollowsActor === 'boolean'
      ? `(? = 0 OR mw.actor_scope = 'all')`
      : `(
          mw.actor_scope = 'all'
          OR NOT EXISTS (
            SELECT 1
            FROM user_follows uf_mw
            WHERE uf_mw.follower_id = ?
              AND uf_mw.following_id = ?
          )
        )`;

  const actorScopeParams: (string | number)[] =
    typeof params.recipientFollowsActor === 'boolean'
      ? [params.recipientFollowsActor ? 1 : 0]
      : [recipientId, actorId];

  const row = await db
    .prepare(
      `SELECT 1 AS ok
       FROM user_muted_words mw
       LEFT JOIN posts p ON p.id = ?
       WHERE mw.user_id = ?
         AND mw.mute_notifications = 1
         AND (mw.expires_at IS NULL OR mw.expires_at > ?)
         AND ${actorScopeClause}
         AND (
           (
             mw.target IN ('content', 'both')
             AND (
               INSTR(LOWER(?), mw.keyword) > 0
               OR INSTR(LOWER(COALESCE(p.content, '')), mw.keyword) > 0
             )
           )
           OR (
             mw.target IN ('tag', 'both')
             AND ? IS NOT NULL
             AND EXISTS (
               SELECT 1
               FROM post_tags pt_mw
               WHERE pt_mw.post_id = ?
                 AND LOWER(pt_mw.tag) = mw.keyword
             )
           )
         )
       LIMIT 1`,
    )
    .bind(
      postId,
      recipientId,
      nowIso,
      ...actorScopeParams,
      contentPreview,
      postId,
      postId,
    )
    .first<{ ok: number }>();

  return Boolean(row?.ok);
}

/**
 * Builds a constant-parameter SQL clause hiding notifications whose preview or associated post
 * matches any active muted word rule with mute_notifications = 1.
 * Expects postAlias to be LEFT JOINed on notifications.post_id.
 */
export function buildNotificationMutedWordsFilter(
  notifAlias: string,
  postAlias: string,
  recipientId: string,
  nowIso: string = new Date().toISOString(),
): { clauses: string[]; params: string[] } {
  return {
    clauses: [
      `NOT EXISTS (
        SELECT 1
        FROM user_muted_words mw
        WHERE mw.user_id = ?
          AND mw.mute_notifications = 1
          AND (mw.expires_at IS NULL OR mw.expires_at > ?)
          AND (
            mw.actor_scope = 'all'
            OR NOT EXISTS (
              SELECT 1
              FROM user_follows uf_mw
              WHERE uf_mw.follower_id = ?
                AND uf_mw.following_id = ${notifAlias}.actor_id
            )
          )
          AND (
            (
              mw.target IN ('content', 'both')
              AND (
                INSTR(LOWER(COALESCE(${notifAlias}.content_preview, '')), mw.keyword) > 0
                OR INSTR(LOWER(COALESCE(${postAlias}.content, '')), mw.keyword) > 0
              )
            )
            OR (
              mw.target IN ('tag', 'both')
              AND ${notifAlias}.post_id IS NOT NULL
              AND EXISTS (
                SELECT 1
                FROM post_tags pt_mw
                WHERE pt_mw.post_id = ${notifAlias}.post_id
                  AND LOWER(pt_mw.tag) = mw.keyword
              )
            )
          )
      )`,
    ],
    params: [recipientId, nowIso, recipientId],
  };
}

/**
 * SQL predicate ensuring a user column is NOT an official system account.
 * Used to guarantee block-mode moderation lists never block official accounts.
 */
export function buildNotOfficialUserSql(userIdExpr: string): string {
  return `(${userIdExpr} NOT IN ('${OFFICIAL_FEEDBACK_USER_ID}', '${OFFICIAL_TRENDS_USER_ID}') AND NOT EXISTS (SELECT 1 FROM official_accounts oa WHERE oa.user_id = ${userIdExpr}))`;
}

/**
 * Builds a single D1PreparedStatement checking whether either userA has blocked userB
 * or userB has blocked userA via personal user_blocks or an active 'block'-mode
 * moderation list subscription (exempting official accounts).
 */
export function buildHasBlockBetweenStatement(
  db: D1Database,
  userA: string,
  userB: string,
): D1PreparedStatement {
  const notOfficialMember = buildNotOfficialUserSql('mlm.member_user_id');
  return db
    .prepare(
      `SELECT 1 AS ok FROM user_blocks WHERE blocker_id = ? AND blocked_id = ?
       UNION ALL
       SELECT 1 AS ok FROM user_blocks WHERE blocker_id = ? AND blocked_id = ?
       UNION ALL
       SELECT 1 AS ok
       FROM moderation_list_subscriptions mls
       JOIN moderation_list_members mlm ON mlm.list_id = mls.list_id
       WHERE mls.subscriber_id = ?
         AND mls.action_mode = 'block'
         AND mlm.member_user_id = ?
         AND ${notOfficialMember}
       UNION ALL
       SELECT 1 AS ok
       FROM moderation_list_subscriptions mls
       JOIN moderation_list_members mlm ON mlm.list_id = mls.list_id
       WHERE mls.subscriber_id = ?
         AND mls.action_mode = 'block'
         AND mlm.member_user_id = ?
         AND ${notOfficialMember}
       LIMIT 1`,
    )
    .bind(userA, userB, userB, userA, userA, userB, userB, userA);
}

/**
 * Returns true if either userA has blocked userB or userB has blocked userA,
 * either via personal user_blocks or via an active 'block'-mode moderation list subscription.
 * Always exempts self and never applies moderation-list blocks to official accounts.
 */
export async function hasBlockBetween(
  db: D1Database,
  userA: string,
  userB: string,
): Promise<boolean> {
  if (!userA || !userB || userA === userB) return false;
  const row = await buildHasBlockBetweenStatement(db, userA, userB).first<{
    ok: number;
  }>();
  return Boolean(row?.ok);
}

/**
 * Returns directional block flags between viewerId and targetId,
 * incorporating both personal user_blocks and active 'block'-mode moderation list subscriptions.
 * Always exempts self and never applies moderation-list blocks to official accounts.
 */
export async function getBlockStateBetween(
  db: D1Database,
  viewerId: string,
  targetId: string,
): Promise<BlockState> {
  if (!viewerId || !targetId || viewerId === targetId) {
    return { isBlockedByMe: false, hasBlockedMe: false };
  }
  const notOfficialMember = buildNotOfficialUserSql('mlm.member_user_id');
  const [byMeRes, blockedMeRes] = await db.batch([
    db
      .prepare(
        `SELECT 1 AS ok FROM user_blocks WHERE blocker_id = ? AND blocked_id = ?
         UNION ALL
         SELECT 1 AS ok
         FROM moderation_list_subscriptions mls
         JOIN moderation_list_members mlm ON mlm.list_id = mls.list_id
         WHERE mls.subscriber_id = ?
           AND mls.action_mode = 'block'
           AND mlm.member_user_id = ?
           AND ${notOfficialMember}
         LIMIT 1`,
      )
      .bind(viewerId, targetId, viewerId, targetId),
    db
      .prepare(
        `SELECT 1 AS ok FROM user_blocks WHERE blocker_id = ? AND blocked_id = ?
         UNION ALL
         SELECT 1 AS ok
         FROM moderation_list_subscriptions mls
         JOIN moderation_list_members mlm ON mlm.list_id = mls.list_id
         WHERE mls.subscriber_id = ?
           AND mls.action_mode = 'block'
           AND mlm.member_user_id = ?
           AND ${notOfficialMember}
         LIMIT 1`,
      )
      .bind(targetId, viewerId, targetId, viewerId),
  ]);
  const byMe = byMeRes.results?.[0] as { ok: number } | undefined;
  const blockedMe = blockedMeRes.results?.[0] as { ok: number } | undefined;
  return {
    isBlockedByMe: Boolean(byMe?.ok),
    hasBlockedMe: Boolean(blockedMe?.ok),
  };
}

/**
 * Builds a statement checking whether a notification from actorId to recipientId
 * must be suppressed due to bidirectional block, active mute with mute_notifications = 1,
 * or active moderation list subscription (mute or block mode).
 * Always exempts self; block-mode moderation lists never apply to official accounts.
 */
export function buildNotificationSuppressionStatement(
  db: D1Database,
  recipientId: string,
  actorId: string,
  nowIso: string = new Date().toISOString(),
): D1PreparedStatement {
  const notOfficialMember = buildNotOfficialUserSql('mlm.member_user_id');
  return db
    .prepare(
      `SELECT 1 AS ok FROM user_blocks WHERE blocker_id = ? AND blocked_id = ?
       UNION ALL
       SELECT 1 AS ok FROM user_blocks WHERE blocker_id = ? AND blocked_id = ?
       UNION ALL
       SELECT 1 AS ok FROM user_mutes
       WHERE muter_id = ? AND muted_id = ? AND mute_notifications = 1
         AND (expires_at IS NULL OR expires_at > ?)
       UNION ALL
       SELECT 1 AS ok
       FROM moderation_list_subscriptions mls
       JOIN moderation_list_members mlm ON mlm.list_id = mls.list_id
       WHERE mls.subscriber_id = ?
         AND mlm.member_user_id = ?
         AND mlm.member_user_id != ?
         AND (
           mls.action_mode = 'mute'
           OR (mls.action_mode = 'block' AND ${notOfficialMember})
         )
       UNION ALL
       SELECT 1 AS ok
       FROM moderation_list_subscriptions mls
       JOIN moderation_list_members mlm ON mlm.list_id = mls.list_id
       WHERE mls.subscriber_id = ?
         AND mls.action_mode = 'block'
         AND mlm.member_user_id = ?
         AND mlm.member_user_id != ?
         AND ${notOfficialMember}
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
      recipientId,
      actorId,
      recipientId,
      actorId,
      recipientId,
      actorId,
    );
}

export interface ModerationListSafetyGate {
  /** Whether the anchor user subscribes to any moderation list (mute or block). Defaults to true when omitted. */
  hasModerationListSubscriptions?: boolean;
  /** Whether the anchor user subscribes to any 'block'-mode moderation list. Falls back to hasModerationListSubscriptions (default true) when omitted. */
  hasBlockModerationListSubscriptions?: boolean;
  /** Whether the anchor user appears as a member in any moderation list. Defaults to true when omitted. */
  isModerationListMember?: boolean;
  /** Whether the anchor user is an official account (exempt from inbound 'block'-mode moderation lists). Defaults to false when omitted. */
  isOfficialAccount?: boolean;
}

export interface ModerationListGateRow {
  has_moderation_list_subscriptions?: number | null;
  has_block_moderation_list_subscriptions?: number | null;
  is_moderation_list_member?: number | null;
  is_official_account?: number | null;
}

export const DEFAULT_CONSERVATIVE_MODERATION_LIST_GATE: Readonly<
  Required<ModerationListSafetyGate>
> = Object.freeze({
  hasModerationListSubscriptions: true,
  hasBlockModerationListSubscriptions: true,
  isModerationListMember: true,
  isOfficialAccount: false,
});

export const DISABLED_MODERATION_LIST_GATE: Readonly<
  Required<ModerationListSafetyGate>
> = Object.freeze({
  hasModerationListSubscriptions: false,
  hasBlockModerationListSubscriptions: false,
  isModerationListMember: false,
  isOfficialAccount: false,
});

/**
 * Returns covering-index EXISTS projections for piggybacking moderation-list
 * existence flags onto an existing query that already selects a user row.
 * Uses idx_moderation_list_subscriptions_sub_mode_list,
 * idx_moderation_list_members_member_list, and official_accounts PK.
 */
export function buildModerationListGateSelectColumns(
  userIdExpr: string = 'u.id',
): string {
  return `EXISTS (
    SELECT 1
    FROM moderation_list_subscriptions mls
    WHERE mls.subscriber_id = ${userIdExpr}
  ) AS has_moderation_list_subscriptions,
  EXISTS (
    SELECT 1
    FROM moderation_list_subscriptions mls
    WHERE mls.subscriber_id = ${userIdExpr}
      AND mls.action_mode = 'block'
  ) AS has_block_moderation_list_subscriptions,
  EXISTS (
    SELECT 1
    FROM moderation_list_members mlm
    WHERE mlm.member_user_id = ${userIdExpr}
  ) AS is_moderation_list_member,
  EXISTS (
    SELECT 1
    FROM official_accounts oa
    WHERE oa.user_id = ${userIdExpr}
  ) AS is_official_account`;
}

/**
 * Maps a database row containing ModerationListGateRow columns into a
 * ModerationListSafetyGate. Missing/null columns default conservatively to true
 * (and isOfficialAccount to false) so safety checks are never accidentally skipped.
 */
export function mapModerationListGateRow(
  row?: ModerationListGateRow | null,
): Required<ModerationListSafetyGate> {
  if (!row) {
    return { ...DEFAULT_CONSERVATIVE_MODERATION_LIST_GATE };
  }
  const hasModerationListSubscriptions =
    row.has_moderation_list_subscriptions === undefined ||
    row.has_moderation_list_subscriptions === null
      ? true
      : Boolean(row.has_moderation_list_subscriptions);
  const hasBlockModerationListSubscriptions =
    row.has_block_moderation_list_subscriptions === undefined ||
    row.has_block_moderation_list_subscriptions === null
      ? hasModerationListSubscriptions
      : Boolean(row.has_block_moderation_list_subscriptions);
  const isModerationListMember =
    row.is_moderation_list_member === undefined ||
    row.is_moderation_list_member === null
      ? true
      : Boolean(row.is_moderation_list_member);
  const isOfficialAccount = Boolean(row.is_official_account);
  return {
    hasModerationListSubscriptions,
    hasBlockModerationListSubscriptions,
    isModerationListMember,
    isOfficialAccount,
  };
}

/**
 * Builds a lightweight covering-index precheck statement for non-session paths
 * to probe moderation-list subscription and membership existence for a user.
 */
export function buildModerationListGateStatement(
  db: D1Database,
  userId: string,
): D1PreparedStatement {
  return db
    .prepare(
      `SELECT
         EXISTS (
           SELECT 1
           FROM moderation_list_subscriptions mls
           WHERE mls.subscriber_id = ?
         ) AS has_moderation_list_subscriptions,
         EXISTS (
           SELECT 1
           FROM moderation_list_subscriptions mls
           WHERE mls.subscriber_id = ?
             AND mls.action_mode = 'block'
         ) AS has_block_moderation_list_subscriptions,
         EXISTS (
           SELECT 1
           FROM moderation_list_members mlm
           WHERE mlm.member_user_id = ?
         ) AS is_moderation_list_member,
         EXISTS (
           SELECT 1
           FROM official_accounts oa
           WHERE oa.user_id = ?
         ) AS is_official_account`,
    )
    .bind(userId, userId, userId, userId);
}

/**
 * Executes the lightweight covering-index moderation-list gate precheck for a user.
 */
export async function getModerationListSafetyGate(
  db: D1Database,
  userId: string,
): Promise<Required<ModerationListSafetyGate>> {
  const row = await buildModerationListGateStatement(
    db,
    userId,
  ).first<ModerationListGateRow>();
  return mapModerationListGateRow(row);
}

function resolveModerationListGate(gate?: ModerationListSafetyGate): {
  checkAnyOutbound: boolean;
  checkBlockOutbound: boolean;
  checkMemberAnyMode: boolean;
  checkMemberBlockOnly: boolean;
} {
  const checkAnyOutbound = gate?.hasModerationListSubscriptions ?? true;
  const checkBlockOutbound =
    gate?.hasBlockModerationListSubscriptions ??
    gate?.hasModerationListSubscriptions ??
    true;
  const checkMemberAnyMode = gate?.isModerationListMember ?? true;
  const checkMemberBlockOnly =
    checkMemberAnyMode && !(gate?.isOfficialAccount ?? false);
  return {
    checkAnyOutbound,
    checkBlockOutbound,
    checkMemberAnyMode,
    checkMemberBlockOnly,
  };
}

/**
 * Builds index-backed NOT EXISTS clauses to hide content authored by
 * bidirectionally blocked users, actively muted users, or active moderation list members.
 * Always exempts viewerId themselves; block-mode moderation lists never apply to official accounts.
 */
export function buildAuthorVisibilityFilter(
  authorColumn: string,
  viewerId: string,
  nowIso: string = new Date().toISOString(),
  moderationListGate?: ModerationListSafetyGate,
): { clauses: string[]; params: string[] } {
  const { checkAnyOutbound, checkMemberBlockOnly } =
    resolveModerationListGate(moderationListGate);
  const clauses = [
    `NOT EXISTS (SELECT 1 FROM user_blocks ub WHERE ub.blocker_id = ? AND ub.blocked_id = ${authorColumn})`,
    `NOT EXISTS (SELECT 1 FROM user_blocks ub WHERE ub.blocker_id = ${authorColumn} AND ub.blocked_id = ?)`,
    `NOT EXISTS (SELECT 1 FROM user_mutes um WHERE um.muter_id = ? AND um.muted_id = ${authorColumn} AND (um.expires_at IS NULL OR um.expires_at > ?))`,
  ];
  const params = [viewerId, viewerId, viewerId, nowIso];

  if (checkAnyOutbound || checkMemberBlockOnly) {
    const notOfficialMember = buildNotOfficialUserSql('mlm.member_user_id');
    if (checkAnyOutbound) {
      clauses.push(
        `NOT EXISTS (SELECT 1 FROM moderation_list_subscriptions mls JOIN moderation_list_members mlm ON mlm.list_id = mls.list_id WHERE mls.subscriber_id = ? AND mlm.member_user_id = ${authorColumn} AND ${authorColumn} != ? AND (mls.action_mode = 'mute' OR (mls.action_mode = 'block' AND ${notOfficialMember})))`,
      );
      params.push(viewerId, viewerId);
    }
    if (checkMemberBlockOnly) {
      clauses.push(
        `NOT EXISTS (SELECT 1 FROM moderation_list_subscriptions mls JOIN moderation_list_members mlm ON mlm.list_id = mls.list_id WHERE mls.subscriber_id = ${authorColumn} AND mls.action_mode = 'block' AND mlm.member_user_id = ? AND ${authorColumn} != ? AND ${notOfficialMember})`,
      );
      params.push(viewerId, viewerId);
    }
  }

  return { clauses, params };
}

/**
 * Builds index-backed NOT EXISTS clauses to exclude users in a bidirectional block
 * relationship with viewerId (both personal user_blocks and active 'block'-mode
 * moderation list subscriptions).
 * Always exempts viewerId themselves; block-mode moderation lists never apply to official accounts.
 */
export function buildBidirectionalBlockFilter(
  targetUserColumn: string,
  viewerId: string,
  moderationListGate?: ModerationListSafetyGate,
): { clauses: string[]; params: string[] } {
  const { checkBlockOutbound, checkMemberBlockOnly } =
    resolveModerationListGate(moderationListGate);
  const clauses = [
    `NOT EXISTS (SELECT 1 FROM user_blocks ub WHERE ub.blocker_id = ? AND ub.blocked_id = ${targetUserColumn})`,
    `NOT EXISTS (SELECT 1 FROM user_blocks ub WHERE ub.blocker_id = ${targetUserColumn} AND ub.blocked_id = ?)`,
  ];
  const params = [viewerId, viewerId];

  if (checkBlockOutbound || checkMemberBlockOnly) {
    const notOfficialMember = buildNotOfficialUserSql('mlm.member_user_id');
    if (checkBlockOutbound) {
      clauses.push(
        `NOT EXISTS (SELECT 1 FROM moderation_list_subscriptions mls JOIN moderation_list_members mlm ON mlm.list_id = mls.list_id WHERE mls.subscriber_id = ? AND mls.action_mode = 'block' AND mlm.member_user_id = ${targetUserColumn} AND ${targetUserColumn} != ? AND ${notOfficialMember})`,
      );
      params.push(viewerId, viewerId);
    }
    if (checkMemberBlockOnly) {
      clauses.push(
        `NOT EXISTS (SELECT 1 FROM moderation_list_subscriptions mls JOIN moderation_list_members mlm ON mlm.list_id = mls.list_id WHERE mls.subscriber_id = ${targetUserColumn} AND mls.action_mode = 'block' AND mlm.member_user_id = ? AND ${targetUserColumn} != ? AND ${notOfficialMember})`,
      );
      params.push(viewerId, viewerId);
    }
  }

  return { clauses, params };
}

/**
 * Builds index-backed NOT EXISTS clauses to exclude recipients who must not receive
 * notifications from actorId due to bidirectional block, active mute with
 * mute_notifications = 1, or active moderation list subscriptions (recipient mute/block
 * or actor block).
 * Mirrors buildNotificationSuppressionStatement and buildNotificationVisibilityFilter
 * for fan-out queries where the actor is a bound parameter and the recipient is a column.
 * Always exempts actorId themselves; block-mode moderation lists never apply to official accounts.
 */
export function buildNotificationRecipientSafetyFilter(
  recipientColumn: string,
  actorId: string,
  nowIso: string = new Date().toISOString(),
  moderationListGate?: ModerationListSafetyGate,
): { clauses: string[]; params: string[] } {
  const { checkBlockOutbound, checkMemberAnyMode } =
    resolveModerationListGate(moderationListGate);
  const clauses = [
    `NOT EXISTS (SELECT 1 FROM user_blocks ub WHERE ub.blocker_id = ${recipientColumn} AND ub.blocked_id = ?)`,
    `NOT EXISTS (SELECT 1 FROM user_blocks ub WHERE ub.blocker_id = ? AND ub.blocked_id = ${recipientColumn})`,
    `NOT EXISTS (SELECT 1 FROM user_mutes um WHERE um.muter_id = ${recipientColumn} AND um.muted_id = ? AND um.mute_notifications = 1 AND (um.expires_at IS NULL OR um.expires_at > ?))`,
  ];
  const params = [actorId, actorId, actorId, nowIso];

  if (checkMemberAnyMode || checkBlockOutbound) {
    const notOfficialMember = buildNotOfficialUserSql('mlm.member_user_id');
    if (checkMemberAnyMode) {
      clauses.push(
        `NOT EXISTS (SELECT 1 FROM moderation_list_subscriptions mls JOIN moderation_list_members mlm ON mlm.list_id = mls.list_id WHERE mls.subscriber_id = ${recipientColumn} AND mlm.member_user_id = ? AND ${recipientColumn} != ? AND (mls.action_mode = 'mute' OR (mls.action_mode = 'block' AND ${notOfficialMember})))`,
      );
      params.push(actorId, actorId);
    }
    if (checkBlockOutbound) {
      clauses.push(
        `NOT EXISTS (SELECT 1 FROM moderation_list_subscriptions mls JOIN moderation_list_members mlm ON mlm.list_id = mls.list_id WHERE mls.subscriber_id = ? AND mls.action_mode = 'block' AND mlm.member_user_id = ${recipientColumn} AND ${recipientColumn} != ? AND ${notOfficialMember})`,
      );
      params.push(actorId, actorId);
    }
  }

  return { clauses, params };
}

/**
 * Builds index-backed NOT EXISTS clauses to exclude notifications from
 * bidirectionally blocked actors, actors muted with mute_notifications = 1,
 * or actors in active moderation list subscriptions.
 * Always exempts recipientId themselves; block-mode moderation lists never apply to official accounts.
 */
export function buildNotificationVisibilityFilter(
  actorColumn: string,
  recipientId: string,
  nowIso: string = new Date().toISOString(),
  moderationListGate?: ModerationListSafetyGate,
): { clauses: string[]; params: string[] } {
  const { checkAnyOutbound, checkMemberBlockOnly } =
    resolveModerationListGate(moderationListGate);
  const clauses = [
    `NOT EXISTS (SELECT 1 FROM user_blocks ub WHERE ub.blocker_id = ? AND ub.blocked_id = ${actorColumn})`,
    `NOT EXISTS (SELECT 1 FROM user_blocks ub WHERE ub.blocker_id = ${actorColumn} AND ub.blocked_id = ?)`,
    `NOT EXISTS (SELECT 1 FROM user_mutes um WHERE um.muter_id = ? AND um.muted_id = ${actorColumn} AND um.mute_notifications = 1 AND (um.expires_at IS NULL OR um.expires_at > ?))`,
  ];
  const params = [recipientId, recipientId, recipientId, nowIso];

  if (checkAnyOutbound || checkMemberBlockOnly) {
    const notOfficialMember = buildNotOfficialUserSql('mlm.member_user_id');
    if (checkAnyOutbound) {
      clauses.push(
        `NOT EXISTS (SELECT 1 FROM moderation_list_subscriptions mls JOIN moderation_list_members mlm ON mlm.list_id = mls.list_id WHERE mls.subscriber_id = ? AND mlm.member_user_id = ${actorColumn} AND ${actorColumn} != ? AND (mls.action_mode = 'mute' OR (mls.action_mode = 'block' AND ${notOfficialMember})))`,
      );
      params.push(recipientId, recipientId);
    }
    if (checkMemberBlockOnly) {
      clauses.push(
        `NOT EXISTS (SELECT 1 FROM moderation_list_subscriptions mls JOIN moderation_list_members mlm ON mlm.list_id = mls.list_id WHERE mls.subscriber_id = ${actorColumn} AND mls.action_mode = 'block' AND mlm.member_user_id = ? AND ${actorColumn} != ? AND ${notOfficialMember})`,
      );
      params.push(recipientId, recipientId);
    }
  }

  return { clauses, params };
}

/**
 * Builds an index-backed statement checking whether a user has at least one muted thread.
 */
export function buildHasMutedThreadsStatement(
  db: D1Database,
  userId: string,
): D1PreparedStatement {
  return db
    .prepare(
      `SELECT 1 AS ok
       FROM user_muted_threads
       WHERE user_id = ?
       LIMIT 1`,
    )
    .bind(userId);
}

/**
 * Builds a statement checking whether the thread containing postId (normalized via COALESCE(thread_root_id, id))
 * is muted by userId. For 'quote' notifications, also checks the quoted post's thread root.
 */
export function buildIsThreadMutedStatement(
  db: D1Database,
  userId: string,
  postId: string,
  options?: { type?: string },
): D1PreparedStatement {
  if (options?.type === 'quote') {
    return db
      .prepare(
        `SELECT 1 AS ok
         FROM posts p
         LEFT JOIN posts qp ON qp.id = p.quoted_post_id
         WHERE p.id = ?
           AND (
             EXISTS (
               SELECT 1
               FROM user_muted_threads umt
               WHERE umt.user_id = ?
                 AND umt.root_post_id = COALESCE(p.thread_root_id, p.id)
             )
             OR (
               qp.id IS NOT NULL
               AND EXISTS (
                 SELECT 1
                 FROM user_muted_threads umt
                 WHERE umt.user_id = ?
                   AND umt.root_post_id = COALESCE(qp.thread_root_id, qp.id)
               )
             )
           )
         LIMIT 1`,
      )
      .bind(postId, userId, userId);
  }

  return db
    .prepare(
      `SELECT 1 AS ok
       FROM posts p
       WHERE p.id = ?
         AND EXISTS (
           SELECT 1
           FROM user_muted_threads umt
           WHERE umt.user_id = ?
             AND umt.root_post_id = COALESCE(p.thread_root_id, p.id)
         )
       LIMIT 1`,
    )
    .bind(postId, userId);
}

/**
 * Builds a constant-parameter SQL clause excluding notifications belonging to
 * threads muted by recipientId. Leaves post-less notifications (e.g. follow) untouched.
 * Expects postAlias to be LEFT JOINed on notifications.post_id.
 */
export function buildNotificationThreadMuteFilter(
  notifAlias: string,
  postAlias: string,
  recipientId: string,
): { clauses: string[]; params: string[] } {
  return {
    clauses: [
      `(${notifAlias}.post_id IS NULL OR NOT EXISTS (
        SELECT 1
        FROM user_muted_threads umt
        WHERE umt.user_id = ?
          AND umt.root_post_id = COALESCE(${postAlias}.thread_root_id, ${postAlias}.id, ${notifAlias}.post_id)
      ))`,
      `(${notifAlias}.post_id IS NULL OR ${notifAlias}.type != 'quote' OR ${postAlias}.quoted_post_id IS NULL OR NOT EXISTS (
        SELECT 1
        FROM user_muted_threads umt_q
        WHERE umt_q.user_id = ?
          AND umt_q.root_post_id = (
            SELECT COALESCE(qp.thread_root_id, qp.id)
            FROM posts qp
            WHERE qp.id = ${postAlias}.quoted_post_id
            LIMIT 1
          )
      ))`,
    ],
    params: [recipientId, recipientId],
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
