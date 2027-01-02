import type {
  D1Database,
  D1PreparedStatement,
  D1Result,
} from '@cloudflare/workers-types';
import {
  notificationTypeToPushAlertKey,
  type PushAlertKey,
} from '../../shared/web-push';
import type { Bindings } from '../types';
import {
  buildContentPreviewSqlExpr,
  CONTENT_PREVIEW_80_SQL_PREFIX_CHARS,
  projectProtectedContent,
} from './content-protection';
import {
  pushUserEvent,
  pushUserEventWithResult,
  RealtimePushBudget,
} from './realtime';
import {
  buildHasActiveMutedWordsStatement,
  buildHasMutedThreadsStatement,
  buildIsThreadMutedStatement,
  buildModerationListGateSelectColumns,
  buildModerationListGateStatement,
  buildMutedWordContentMatchSql,
  buildNotificationMutedWordsFilter,
  buildNotificationRecipientSafetyFilter,
  buildNotificationSuppressionStatement,
  buildNotificationThreadMuteFilter,
  buildNotificationVisibilityFilter,
  hasActiveMutedWords,
  type ModerationListGateRow,
  type ModerationListSafetyGate,
  mapModerationListGateRow,
  matchMutedWordLower,
  shouldSuppressNotificationByMutedWords,
} from './safety';
import {
  buildNotificationWebPushPayload,
  createWebPushFanoutBudget,
  deliverOfflineWebPushBatch,
  deliverOfflineWebPushForUser,
  isWebPushConfigured,
  type WebPushFanoutBudget,
  type WebPushPayload,
} from './web-push';

export type NotificationType =
  | 'comment'
  | 'like'
  | 'follow'
  | 'follow_request'
  | 'mention'
  | 'repost'
  | 'quote'
  | 'new_post'
  | 'poll'
  | 'post_edit'
  | 'report_resolved'
  | 'security_new_device_login';

export type NotificationFilterAction = 'accept' | 'filter' | 'drop';

export type NotificationFilteredReason =
  'not_following' | 'not_follower' | 'new_account' | 'no_avatar';

export const NEW_ACCOUNT_WINDOW_DAYS = 30;
export const NEW_ACCOUNT_WINDOW_MS =
  NEW_ACCOUNT_WINDOW_DAYS * 24 * 60 * 60 * 1000;

export function isValidNotificationFilterAction(
  value: unknown,
): value is NotificationFilterAction {
  return value === 'accept' || value === 'filter' || value === 'drop';
}

export function normalizeNotificationFilterAction(
  value: unknown,
  fallback: NotificationFilterAction = 'accept',
): NotificationFilterAction {
  return isValidNotificationFilterAction(value) ? value : fallback;
}

export interface NotificationPreferences {
  like: boolean;
  comment: boolean;
  mention: boolean;
  repost: boolean;
  quote: boolean;
  follow: boolean;
  newPost: boolean;
  poll: boolean;
  postEdit: boolean;
  onlyFromFollowing: boolean;
  forNotFollowing: NotificationFilterAction;
  forNotFollowers: NotificationFilterAction;
  forNewAccounts: NotificationFilterAction;
  forNoAvatar: NotificationFilterAction;
}

export const DEFAULT_NOTIFICATION_PREFERENCES: NotificationPreferences = {
  like: true,
  comment: true,
  mention: true,
  repost: true,
  quote: true,
  follow: true,
  newPost: true,
  poll: true,
  postEdit: true,
  onlyFromFollowing: false,
  forNotFollowing: 'accept',
  forNotFollowers: 'accept',
  forNewAccounts: 'accept',
  forNoAvatar: 'accept',
};

interface NotificationPreferencesRow {
  allow_like: number;
  allow_comment: number;
  allow_mention: number;
  allow_repost: number;
  allow_quote: number;
  allow_follow: number;
  notify_new_post?: number | null;
  notify_poll?: number | null;
  notify_post_edit?: number | null;
  only_from_following: number;
  for_not_following?: string | null;
  for_not_followers?: string | null;
  for_new_accounts?: string | null;
  for_no_avatar?: string | null;
}

function rowToNotificationPreferences(
  row?: NotificationPreferencesRow | null,
): NotificationPreferences {
  if (!row) {
    return { ...DEFAULT_NOTIFICATION_PREFERENCES };
  }
  const legacyOnlyFromFollowing = Boolean(row.only_from_following);
  const rawNotFollowing = normalizeNotificationFilterAction(
    row.for_not_following,
    legacyOnlyFromFollowing ? 'drop' : 'accept',
  );
  // Smoothly honor legacy rows written with only_from_following = 1 while
  // for_not_following remained at its schema default ('accept').
  const forNotFollowing: NotificationFilterAction =
    legacyOnlyFromFollowing && rawNotFollowing === 'accept'
      ? 'drop'
      : rawNotFollowing;

  return {
    like: Boolean(row.allow_like),
    comment: Boolean(row.allow_comment),
    mention: Boolean(row.allow_mention),
    repost: Boolean(row.allow_repost),
    quote: Boolean(row.allow_quote),
    follow: Boolean(row.allow_follow),
    newPost:
      row.notify_new_post === undefined || row.notify_new_post === null
        ? true
        : Boolean(row.notify_new_post),
    poll:
      row.notify_poll === undefined || row.notify_poll === null
        ? true
        : Boolean(row.notify_poll),
    postEdit:
      row.notify_post_edit === undefined || row.notify_post_edit === null
        ? true
        : Boolean(row.notify_post_edit),
    onlyFromFollowing: forNotFollowing === 'drop',
    forNotFollowing,
    forNotFollowers: normalizeNotificationFilterAction(
      row.for_not_followers,
      'accept',
    ),
    forNewAccounts: normalizeNotificationFilterAction(
      row.for_new_accounts,
      'accept',
    ),
    forNoAvatar: normalizeNotificationFilterAction(row.for_no_avatar, 'accept'),
  };
}

export interface NotificationActorProfile {
  recipientFollowsActor: boolean;
  actorFollowsRecipient: boolean;
  actorCreatedAt?: string | null;
  actorAvatarUrl?: string | null;
}

export interface NotificationPolicyDecision {
  action: NotificationFilterAction;
  reason: NotificationFilteredReason | null;
}

function isActorNewAccount(
  actorCreatedAt: string | null | undefined,
  nowIso: string,
): boolean {
  if (!actorCreatedAt) return false;
  const createdMs = Date.parse(actorCreatedAt);
  const nowMs = Date.parse(nowIso);
  if (Number.isNaN(createdMs) || Number.isNaN(nowMs)) return false;
  return nowMs - createdMs < NEW_ACCOUNT_WINDOW_MS;
}

export function evaluateNotificationPolicy(
  prefs: NotificationPreferences,
  type: NotificationType,
  actor: NotificationActorProfile,
  nowIso: string = new Date().toISOString(),
): NotificationPolicyDecision {
  // Follow requests, report resolution governance notices, and account security
  // alerts are essential system actions and must not be suppressed or filtered.
  if (
    type === 'follow_request' ||
    type === 'report_resolved' ||
    type === 'security_new_device_login'
  ) {
    return { action: 'accept', reason: null };
  }
  if (type === 'new_post') {
    return prefs.newPost
      ? { action: 'accept', reason: null }
      : { action: 'drop', reason: null };
  }
  if (type === 'poll') {
    return prefs.poll
      ? { action: 'accept', reason: null }
      : { action: 'drop', reason: null };
  }
  if (type === 'post_edit') {
    return prefs.postEdit
      ? { action: 'accept', reason: null }
      : { action: 'drop', reason: null };
  }
  if (!prefs[type]) {
    return { action: 'drop', reason: null };
  }

  const effectiveForNotFollowing: NotificationFilterAction =
    prefs.forNotFollowing === 'accept' && prefs.onlyFromFollowing
      ? 'drop'
      : prefs.forNotFollowing;

  const triggeredRules: Array<{
    reason: NotificationFilteredReason;
    action: NotificationFilterAction;
  }> = [];

  if (!actor.recipientFollowsActor) {
    triggeredRules.push({
      reason: 'not_following',
      action: effectiveForNotFollowing,
    });
  }
  if (!actor.actorFollowsRecipient) {
    triggeredRules.push({
      reason: 'not_follower',
      action: prefs.forNotFollowers,
    });
  }
  if (isActorNewAccount(actor.actorCreatedAt, nowIso)) {
    triggeredRules.push({
      reason: 'new_account',
      action: prefs.forNewAccounts,
    });
  }
  if (!actor.actorAvatarUrl || actor.actorAvatarUrl.trim().length === 0) {
    triggeredRules.push({
      reason: 'no_avatar',
      action: prefs.forNoAvatar,
    });
  }

  // Strictest action wins: drop > filter > accept
  const dropMatch = triggeredRules.find((rule) => rule.action === 'drop');
  if (dropMatch) {
    return { action: 'drop', reason: dropMatch.reason };
  }

  const filterMatch = triggeredRules.find((rule) => rule.action === 'filter');
  if (filterMatch) {
    return { action: 'filter', reason: filterMatch.reason };
  }

  return { action: 'accept', reason: null };
}

export async function getNotificationPreferences(
  db: D1Database,
  userId: string,
): Promise<NotificationPreferences> {
  const row = await db
    .prepare(
      `SELECT allow_like, allow_comment, allow_mention, allow_repost, allow_quote, allow_follow,
              COALESCE(notify_new_post, 1) AS notify_new_post,
              COALESCE(notify_poll, 1) AS notify_poll,
              COALESCE(notify_post_edit, 1) AS notify_post_edit,
              only_from_following, for_not_following, for_not_followers, for_new_accounts, for_no_avatar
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
  const forNotFollowing = normalizeNotificationFilterAction(
    prefs.forNotFollowing,
    prefs.onlyFromFollowing ? 'drop' : 'accept',
  );
  const forNotFollowers = normalizeNotificationFilterAction(
    prefs.forNotFollowers,
    'accept',
  );
  const forNewAccounts = normalizeNotificationFilterAction(
    prefs.forNewAccounts,
    'accept',
  );
  const forNoAvatar = normalizeNotificationFilterAction(
    prefs.forNoAvatar,
    'accept',
  );
  const onlyFromFollowing = forNotFollowing === 'drop';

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
         notify_new_post,
         notify_poll,
         notify_post_edit,
         only_from_following,
         for_not_following,
         for_not_followers,
         for_new_accounts,
         for_no_avatar,
         updated_at
       )
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(user_id) DO UPDATE SET
         allow_like = excluded.allow_like,
         allow_comment = excluded.allow_comment,
         allow_mention = excluded.allow_mention,
         allow_repost = excluded.allow_repost,
         allow_quote = excluded.allow_quote,
         allow_follow = excluded.allow_follow,
         notify_new_post = excluded.notify_new_post,
         notify_poll = excluded.notify_poll,
         notify_post_edit = excluded.notify_post_edit,
         only_from_following = excluded.only_from_following,
         for_not_following = excluded.for_not_following,
         for_not_followers = excluded.for_not_followers,
         for_new_accounts = excluded.for_new_accounts,
         for_no_avatar = excluded.for_no_avatar,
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
      prefs.newPost ? 1 : 0,
      prefs.poll ? 1 : 0,
      prefs.postEdit ? 1 : 0,
      onlyFromFollowing ? 1 : 0,
      forNotFollowing,
      forNotFollowers,
      forNewAccounts,
      forNoAvatar,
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
    newPost: prefs.newPost,
    poll: prefs.poll,
    postEdit: prefs.postEdit,
    onlyFromFollowing,
    forNotFollowing,
    forNotFollowers,
    forNewAccounts,
    forNoAvatar,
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
  new_post: number;
  poll: number;
  post_edit: number;
  report_resolved: number;
  security_new_device_login: number;
}

/**
 * SQL projection for posts.content in notification queries.
 * Strips leading ASCII whitespace (space, tab, LF, CR) and reads a 240-char prefix
 * so makeContentPreview(..., 80) has sufficient context without loading up to 5,000 chars.
 */
export const NOTIFICATION_POST_CONTENT_PREVIEW_SQL = buildContentPreviewSqlExpr(
  'p.content',
  'post_content',
  CONTENT_PREVIEW_80_SQL_PREFIX_CHARS,
);

export const FOLLOW_REQUEST_APPROVED_PREVIEW = '通过了你的关注申请';
export const GROUPED_NOTIFICATION_INLINE_ACTORS_LIMIT = 5;
export const GROUPED_NOTIFICATION_IDS_LIMIT = 20;

export type ParsedNotificationGroupKey =
  | {
      kind: 'post';
      type: 'like' | 'repost' | 'quote';
      postId: string;
    }
  | {
      kind: 'comment_like';
      type: 'like';
      postId: string;
      commentId: string;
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
  commentId?: string | null;
  contentPreview?: string | null;
  createdAt: string;
}): string {
  if (params.type === 'like' && params.postId && params.commentId) {
    return `comment_like:${params.postId}:${params.commentId}`;
  }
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

  if (prefix === 'comment_like') {
    const commentSepIndex = value.lastIndexOf(':');
    if (commentSepIndex > 0 && commentSepIndex < value.length - 1) {
      const postId = value.slice(0, commentSepIndex);
      const commentId = value.slice(commentSepIndex + 1);
      if (postId && commentId) {
        return { kind: 'comment_like', type: 'like', postId, commentId };
      }
    }
    return null;
  }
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
  isBot?: boolean;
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
  filtered_reason?: string | null;
  actor_nickname: string;
  actor_avatar_seed: string;
  actor_avatar_url: string | null;
  actor_bio?: string | null;
  actor_is_bot?: number | null;
  follow_request_pending?: number | null;
  follow_request_approved?: number | null;
  joined_post_id: string | null;
  /** Truncated prefix of posts.content, used only to generate post.contentPreview. */
  post_content: string | null;
  post_image_url: string | null;
  post_content_warning?: string | null;
  post_self_labels_json?: string | null;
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
        selfLabels: row.post_self_labels_json,
        isSensitive: row.post_is_sensitive,
        maxLength: 80,
      })
    : null;
  const isPostDerivedPreview =
    (row.type === 'like' && !row.comment_id) ||
    row.type === 'repost' ||
    row.type === 'quote' ||
    row.type === 'new_post' ||
    row.type === 'poll' ||
    row.type === 'post_edit' ||
    (row.type === 'mention' && !row.comment_id);
  const contentPreview =
    (projection?.hasContentWarning || projection?.hasSelfLabels) &&
    isPostDerivedPreview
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

  const groupKey = row.filtered_reason
    ? `single:${row.id}`
    : buildNotificationGroupKey({
        id: row.id,
        type: row.type,
        postId: row.post_id,
        commentId: row.comment_id,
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
    ...(row.filtered_reason
      ? { filteredReason: row.filtered_reason as NotificationFilteredReason }
      : {}),
    ...(followRequestStatus ? { followRequestStatus } : {}),
    actor: {
      id: row.actor_id,
      nickname: row.actor_nickname,
      avatarSeed: row.actor_avatar_seed,
      avatarUrl: row.actor_avatar_url ?? '',
      ...(typeof row.actor_bio === 'string' && row.actor_bio
        ? { bio: row.actor_bio }
        : {}),
      ...(row.actor_is_bot ? { isBot: true } : {}),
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
            ...(projection.hasSelfLabels
              ? { selfLabels: projection.selfLabels }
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
  isBot?: boolean;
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
            ...(item.isBot ? { isBot: true } : {}),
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

export const GROUPED_NOTIFICATIONS_MIN_WINDOW_SIZE = 120;
export const GROUPED_NOTIFICATIONS_MAX_WINDOW_SIZE = 400;
export const GROUPED_NOTIFICATIONS_MAX_SCAN_WINDOWS = 8;

export function computeGroupedNotificationsWindowSize(
  targetGroupCount: number,
  windowIndex: number,
): number {
  const safeTarget = Math.max(1, targetGroupCount);
  if (windowIndex <= 0) {
    return Math.min(
      GROUPED_NOTIFICATIONS_MAX_WINDOW_SIZE,
      Math.max(GROUPED_NOTIFICATIONS_MIN_WINDOW_SIZE, safeTarget * 4),
    );
  }
  const expanded = Math.max(200, safeTarget * 4) * (windowIndex === 1 ? 1 : 2);
  return Math.min(GROUPED_NOTIFICATIONS_MAX_WINDOW_SIZE, expanded);
}

export interface GroupedNotificationStage1Row {
  id: string;
  recipient_id: string;
  actor_id: string;
  type: NotificationType;
  post_id: string | null;
  comment_id: string | null;
  content_preview: string;
  is_read: number;
  created_at: string;
}

export interface GroupedNotificationScanCursor {
  createdAt: string;
  id: string;
}

export interface GroupedNotificationBucket {
  groupKey: string;
  parsedKey: ParsedNotificationGroupKey;
  representative: GroupedNotificationStage1Row;
  groupIsRead: number;
  notificationCount: number;
  actorIds: Set<string>;
  topActorIds: string[];
  topNotificationIds: string[];
  seenNotificationIds: Set<string>;
}

export interface GroupedNotificationStage1Accumulator {
  groupsByKey: Map<string, GroupedNotificationBucket>;
  orderedGroups: GroupedNotificationBucket[];
}

export function createGroupedNotificationAccumulator(): GroupedNotificationStage1Accumulator {
  return {
    groupsByKey: new Map<string, GroupedNotificationBucket>(),
    orderedGroups: [],
  };
}

export function accumulateGroupedNotificationRows(
  acc: GroupedNotificationStage1Accumulator,
  rows: readonly GroupedNotificationStage1Row[],
): void {
  for (const row of rows) {
    const groupKey = buildNotificationGroupKey({
      id: row.id,
      type: row.type,
      postId: row.post_id,
      commentId: row.comment_id,
      contentPreview: row.content_preview,
      createdAt: row.created_at,
    });
    const existing = acc.groupsByKey.get(groupKey);
    if (!existing) {
      const parsedKey = parseNotificationGroupKey(groupKey) ?? {
        kind: 'single' as const,
        notificationId: row.id,
      };
      const bucket: GroupedNotificationBucket = {
        groupKey,
        parsedKey,
        representative: row,
        groupIsRead: Number(row.is_read) ? 1 : 0,
        notificationCount: 1,
        actorIds: new Set([row.actor_id]),
        topActorIds: [row.actor_id],
        topNotificationIds: [row.id],
        seenNotificationIds: new Set([row.id]),
      };
      acc.groupsByKey.set(groupKey, bucket);
      acc.orderedGroups.push(bucket);
      continue;
    }

    if (existing.seenNotificationIds.has(row.id)) {
      continue;
    }
    existing.seenNotificationIds.add(row.id);
    existing.notificationCount += 1;
    if (!Number(row.is_read)) {
      existing.groupIsRead = 0;
    }
    if (!existing.actorIds.has(row.actor_id)) {
      existing.actorIds.add(row.actor_id);
      if (
        existing.topActorIds.length < GROUPED_NOTIFICATION_INLINE_ACTORS_LIMIT
      ) {
        existing.topActorIds.push(row.actor_id);
      }
    }
    if (existing.topNotificationIds.length < GROUPED_NOTIFICATION_IDS_LIMIT) {
      existing.topNotificationIds.push(row.id);
    }
  }
}

export function buildGroupedNotificationsStage1WindowQuery(params: {
  fromSql: string;
  whereSql: string;
  filterBindings: readonly (string | number)[];
  windowLimit: number;
  cursor?: GroupedNotificationScanCursor | null;
}): { sql: string; params: (string | number)[] } {
  const cursorSql = params.cursor ? ' AND (n.created_at, n.id) < (?, ?)' : '';
  const sql = `SELECT n.id, n.recipient_id, n.actor_id, n.type, n.post_id, n.comment_id,
              n.content_preview, n.is_read, n.created_at
       ${params.fromSql}
       WHERE ${params.whereSql}${cursorSql}
       ORDER BY n.created_at DESC, n.id DESC
       LIMIT ?`;
  const bindings: (string | number)[] = params.cursor
    ? [
        ...params.filterBindings,
        params.cursor.createdAt,
        params.cursor.id,
        params.windowLimit,
      ]
    : [...params.filterBindings, params.windowLimit];
  return { sql, params: bindings };
}

export function needsStage2GroupBackfill(
  bucket: GroupedNotificationBucket,
  scanExhausted: boolean,
  scanCursor: GroupedNotificationScanCursor | null,
): boolean {
  if (scanExhausted) return false;
  if (bucket.parsedKey.kind === 'single') return false;
  if (bucket.parsedKey.kind === 'follow_window') {
    if (scanCursor && scanCursor.createdAt < bucket.parsedKey.windowStart) {
      return false;
    }
    return true;
  }
  return true;
}

function chunkItems<T>(items: readonly T[], chunkSize: number): T[][] {
  const size = Math.max(1, chunkSize);
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

interface HydratedUserRow {
  id: string;
  nickname: string;
  avatar_seed: string;
  avatar_url: string;
  bio: string;
  is_bot?: number | null;
}

interface HydratedPostRow {
  id: string;
  post_content: string | null;
  post_image_url: string | null;
  post_content_warning: string | null;
  post_self_labels_json?: string | null;
  post_is_sensitive: number | null;
  post_thread_root_id: string | null;
  post_thread_count: number | null;
  is_thread_muted: number | null;
}

interface PostGroupSummaryRow {
  post_id: string;
  actor_count: number;
  notification_count: number;
  group_is_read: number;
}

interface FollowWindowSummaryRow {
  actor_count: number;
  notification_count: number;
  group_is_read: number;
}

interface GroupBackfillItemRow {
  id: string;
  actor_id: string;
}

export async function hydrateGroupedNotificationPage(params: {
  db: D1Database;
  userId: string;
  pageGroups: readonly GroupedNotificationBucket[];
  scanExhausted: boolean;
  scanCursor: GroupedNotificationScanCursor | null;
  countFromSql: string;
  safetyClausesSql: string;
  safetyParams: readonly (string | number)[];
  hasMutedThreads: boolean;
  unreadOnly?: boolean;
}): Promise<ReturnType<typeof serializeGroupedNotification>[]> {
  const {
    db,
    userId,
    pageGroups,
    scanExhausted,
    scanCursor,
    countFromSql,
    safetyClausesSql,
    safetyParams,
    hasMutedThreads,
    unreadOnly = false,
  } = params;
  const unreadClauseSql = unreadOnly ? ' AND n.is_read = 0' : '';

  if (pageGroups.length === 0) {
    return [];
  }

  const incompletePostGroupsByType = new Map<
    'like' | 'repost' | 'quote',
    GroupedNotificationBucket[]
  >();
  const incompleteFollowWindowGroups: GroupedNotificationBucket[] = [];
  const groupsNeedingRowBackfill: GroupedNotificationBucket[] = [];

  const initialActorIds = new Set<string>();
  const postIds = new Set<string>();
  const followRequestActorIds = new Set<string>();

  for (const bucket of pageGroups) {
    for (const actorId of bucket.topActorIds) {
      initialActorIds.add(actorId);
    }
    initialActorIds.add(bucket.representative.actor_id);
    if (bucket.representative.post_id) {
      postIds.add(bucket.representative.post_id);
    }
    if (bucket.representative.type === 'follow_request') {
      followRequestActorIds.add(bucket.representative.actor_id);
    }

    if (needsStage2GroupBackfill(bucket, scanExhausted, scanCursor)) {
      if (bucket.parsedKey.kind === 'post') {
        const list =
          incompletePostGroupsByType.get(bucket.parsedKey.type) ?? [];
        list.push(bucket);
        incompletePostGroupsByType.set(bucket.parsedKey.type, list);
      } else if (bucket.parsedKey.kind === 'follow_window') {
        incompleteFollowWindowGroups.push(bucket);
      }
      if (
        scanCursor &&
        (bucket.topActorIds.length < GROUPED_NOTIFICATION_INLINE_ACTORS_LIMIT ||
          bucket.topNotificationIds.length < GROUPED_NOTIFICATION_IDS_LIMIT)
      ) {
        groupsNeedingRowBackfill.push(bucket);
      }
    }
  }

  type Stage2Tag =
    | { kind: 'post_summary'; type: 'like' | 'repost' | 'quote' }
    | { kind: 'follow_summary'; groupKey: string }
    | { kind: 'row_backfill'; groupKey: string }
    | { kind: 'users' }
    | { kind: 'posts' }
    | { kind: 'fr_pending' }
    | { kind: 'fr_approved' };

  const batchStmts: D1PreparedStatement[] = [];
  const batchTags: Stage2Tag[] = [];

  const maxPostInChunk = Math.max(1, 90 - (2 + safetyParams.length));
  for (const [groupType, buckets] of incompletePostGroupsByType.entries()) {
    const uniquePostIds = Array.from(
      new Set(
        buckets
          .map((b) => (b.parsedKey.kind === 'post' ? b.parsedKey.postId : ''))
          .filter(Boolean),
      ),
    );
    for (const chunk of chunkItems(uniquePostIds, maxPostInChunk)) {
      const ph = chunk.map(() => '?').join(', ');
      batchStmts.push(
        db
          .prepare(
            `SELECT
               n.post_id,
               COUNT(DISTINCT n.actor_id) AS actor_count,
               COUNT(*) AS notification_count,
               MIN(n.is_read) AS group_is_read
             ${countFromSql}
             WHERE n.recipient_id = ?
               AND n.type = ?
               AND n.post_id IN (${ph})
               AND n.filtered_reason IS NULL${unreadClauseSql}
               AND ${safetyClausesSql}
             GROUP BY n.post_id`,
          )
          .bind(userId, groupType, ...chunk, ...safetyParams),
      );
      batchTags.push({ kind: 'post_summary', type: groupType });
    }
  }

  for (const bucket of incompleteFollowWindowGroups) {
    if (bucket.parsedKey.kind !== 'follow_window') continue;
    batchStmts.push(
      db
        .prepare(
          `SELECT
             COUNT(DISTINCT n.actor_id) AS actor_count,
             COUNT(*) AS notification_count,
             MIN(n.is_read) AS group_is_read
           ${countFromSql}
           WHERE n.recipient_id = ?
             AND n.type = 'follow'
             AND n.filtered_reason IS NULL${unreadClauseSql}
             AND n.content_preview != ?
             AND n.created_at >= ?
             AND n.created_at < ?
             AND ${safetyClausesSql}`,
        )
        .bind(
          userId,
          FOLLOW_REQUEST_APPROVED_PREVIEW,
          bucket.parsedKey.windowStart,
          bucket.parsedKey.windowEnd,
          ...safetyParams,
        ),
    );
    batchTags.push({ kind: 'follow_summary', groupKey: bucket.groupKey });
  }

  if (scanCursor) {
    for (const bucket of groupsNeedingRowBackfill) {
      if (bucket.parsedKey.kind === 'post') {
        batchStmts.push(
          db
            .prepare(
              `SELECT n.id, n.actor_id
               ${countFromSql}
               WHERE n.recipient_id = ?
                 AND n.type = ?
                 AND n.post_id = ?
                 AND n.filtered_reason IS NULL${unreadClauseSql}
                 AND (n.created_at, n.id) < (?, ?)
                 AND ${safetyClausesSql}
               ORDER BY n.created_at DESC, n.id DESC
               LIMIT ?`,
            )
            .bind(
              userId,
              bucket.parsedKey.type,
              bucket.parsedKey.postId,
              scanCursor.createdAt,
              scanCursor.id,
              ...safetyParams,
              GROUPED_NOTIFICATION_IDS_LIMIT,
            ),
        );
        batchTags.push({ kind: 'row_backfill', groupKey: bucket.groupKey });
      } else if (bucket.parsedKey.kind === 'follow_window') {
        batchStmts.push(
          db
            .prepare(
              `SELECT n.id, n.actor_id
               ${countFromSql}
               WHERE n.recipient_id = ?
                 AND n.type = 'follow'
                 AND n.filtered_reason IS NULL${unreadClauseSql}
                 AND n.content_preview != ?
                 AND n.created_at >= ?
                 AND n.created_at < ?
                 AND (n.created_at, n.id) < (?, ?)
                 AND ${safetyClausesSql}
               ORDER BY n.created_at DESC, n.id DESC
               LIMIT ?`,
            )
            .bind(
              userId,
              FOLLOW_REQUEST_APPROVED_PREVIEW,
              bucket.parsedKey.windowStart,
              bucket.parsedKey.windowEnd,
              scanCursor.createdAt,
              scanCursor.id,
              ...safetyParams,
              GROUPED_NOTIFICATION_IDS_LIMIT,
            ),
        );
        batchTags.push({ kind: 'row_backfill', groupKey: bucket.groupKey });
      }
    }
  }

  for (const chunk of chunkItems(Array.from(initialActorIds), 80)) {
    const ph = chunk.map(() => '?').join(', ');
    batchStmts.push(
      db
        .prepare(
          `SELECT u.id, u.nickname, u.avatar_seed,
                  COALESCE(up.avatar_url, '') AS avatar_url,
                  COALESCE(up.bio, '') AS bio,
                  COALESCE(u.is_bot, 0) AS is_bot
           FROM users u
           LEFT JOIN user_profiles up ON up.user_id = u.id
           WHERE u.id IN (${ph})`,
        )
        .bind(...chunk),
    );
    batchTags.push({ kind: 'users' });
  }

  const isThreadMutedSql = hasMutedThreads
    ? `CASE WHEN p.id IS NOT NULL AND EXISTS (
              SELECT 1 FROM user_muted_threads umt_me
              WHERE umt_me.user_id = ?
                AND umt_me.root_post_id = COALESCE(p.thread_root_id, p.id)
            ) THEN 1 ELSE 0 END AS is_thread_muted`
    : '0 AS is_thread_muted';

  for (const chunk of chunkItems(Array.from(postIds), 80)) {
    const ph = chunk.map(() => '?').join(', ');
    const bindings = hasMutedThreads ? [userId, ...chunk] : chunk;
    batchStmts.push(
      db
        .prepare(
          `SELECT p.id, ${NOTIFICATION_POST_CONTENT_PREVIEW_SQL},
                  p.image_url AS post_image_url,
                  COALESCE(p.content_warning, '') AS post_content_warning,
                  COALESCE(p.self_labels_json, '[]') AS post_self_labels_json,
                  COALESCE(p.is_sensitive, 0) AS post_is_sensitive,
                  p.thread_root_id AS post_thread_root_id,
                  CASE WHEN p.thread_root_id IS NOT NULL
                    THEN (SELECT COUNT(*) FROM posts pt_cnt WHERE pt_cnt.thread_root_id = p.thread_root_id)
                    ELSE 1
                  END AS post_thread_count,
                  ${isThreadMutedSql}
           FROM posts p
           WHERE p.id IN (${ph})`,
        )
        .bind(...bindings),
    );
    batchTags.push({ kind: 'posts' });
  }

  if (followRequestActorIds.size > 0) {
    for (const chunk of chunkItems(Array.from(followRequestActorIds), 80)) {
      const ph = chunk.map(() => '?').join(', ');
      batchStmts.push(
        db
          .prepare(
            `SELECT requester_id AS actor_id
             FROM follow_requests
             WHERE target_id = ? AND requester_id IN (${ph})`,
          )
          .bind(userId, ...chunk),
      );
      batchTags.push({ kind: 'fr_pending' });

      batchStmts.push(
        db
          .prepare(
            `SELECT follower_id AS actor_id
             FROM user_follows
             WHERE following_id = ? AND follower_id IN (${ph})`,
          )
          .bind(userId, ...chunk),
      );
      batchTags.push({ kind: 'fr_approved' });
    }
  }

  const batchResults = batchStmts.length > 0 ? await db.batch(batchStmts) : [];

  const exactCountsByGroupKey = new Map<
    string,
    { actorCount: number; notificationCount: number; groupIsRead: number }
  >();
  const usersMap = new Map<string, HydratedUserRow>();
  const postsMap = new Map<string, HydratedPostRow>();
  const pendingFollowRequestActors = new Set<string>();
  const approvedFollowRequestActors = new Set<string>();
  const bucketsByKey = new Map<string, GroupedNotificationBucket>(
    pageGroups.map((b) => [b.groupKey, b]),
  );

  for (let i = 0; i < batchTags.length; i++) {
    const tag = batchTags[i];
    const res = batchResults[i];
    if (!tag || !res) continue;

    if (tag.kind === 'post_summary') {
      const rows = (res.results ?? []) as PostGroupSummaryRow[];
      for (const r of rows) {
        exactCountsByGroupKey.set(`${tag.type}:${r.post_id}`, {
          actorCount: Number(r.actor_count ?? 1),
          notificationCount: Number(r.notification_count ?? 1),
          groupIsRead: Number(r.group_is_read ?? 1) ? 1 : 0,
        });
      }
    } else if (tag.kind === 'follow_summary') {
      const row = res.results?.[0] as FollowWindowSummaryRow | undefined;
      if (row && Number(row.notification_count ?? 0) > 0) {
        exactCountsByGroupKey.set(tag.groupKey, {
          actorCount: Number(row.actor_count ?? 1),
          notificationCount: Number(row.notification_count ?? 1),
          groupIsRead: Number(row.group_is_read ?? 1) ? 1 : 0,
        });
      }
    } else if (tag.kind === 'row_backfill') {
      const bucket = bucketsByKey.get(tag.groupKey);
      if (!bucket) continue;
      const rows = (res.results ?? []) as GroupBackfillItemRow[];
      for (const r of rows) {
        if (bucket.seenNotificationIds.has(r.id)) continue;
        bucket.seenNotificationIds.add(r.id);
        if (bucket.topNotificationIds.length < GROUPED_NOTIFICATION_IDS_LIMIT) {
          bucket.topNotificationIds.push(r.id);
        }
        if (!bucket.actorIds.has(r.actor_id)) {
          bucket.actorIds.add(r.actor_id);
          if (
            bucket.topActorIds.length < GROUPED_NOTIFICATION_INLINE_ACTORS_LIMIT
          ) {
            bucket.topActorIds.push(r.actor_id);
          }
        }
      }
    } else if (tag.kind === 'users') {
      for (const r of (res.results ?? []) as HydratedUserRow[]) {
        usersMap.set(r.id, r);
      }
    } else if (tag.kind === 'posts') {
      for (const r of (res.results ?? []) as HydratedPostRow[]) {
        postsMap.set(r.id, r);
      }
    } else if (tag.kind === 'fr_pending') {
      for (const r of (res.results ?? []) as Array<{ actor_id: string }>) {
        pendingFollowRequestActors.add(r.actor_id);
      }
    } else if (tag.kind === 'fr_approved') {
      for (const r of (res.results ?? []) as Array<{ actor_id: string }>) {
        approvedFollowRequestActors.add(r.actor_id);
      }
    }
  }

  // Rare fallback: if a group had >= 20 repeated notifications from the same actor
  // before another actor's notification, fetch top 5 distinct actors explicitly.
  const distinctActorFallbackGroups: GroupedNotificationBucket[] = [];
  for (const bucket of groupsNeedingRowBackfill) {
    const exact = exactCountsByGroupKey.get(bucket.groupKey);
    const targetActors = Math.min(
      GROUPED_NOTIFICATION_INLINE_ACTORS_LIMIT,
      exact?.actorCount ?? bucket.actorIds.size,
    );
    if (bucket.topActorIds.length < targetActors) {
      distinctActorFallbackGroups.push(bucket);
    }
  }

  if (distinctActorFallbackGroups.length > 0) {
    const fallbackStmts: D1PreparedStatement[] = [];
    for (const bucket of distinctActorFallbackGroups) {
      if (bucket.parsedKey.kind === 'post') {
        fallbackStmts.push(
          db
            .prepare(
              `SELECT n.actor_id, MAX(n.created_at) AS latest_at, MAX(n.id) AS latest_id
               ${countFromSql}
               WHERE n.recipient_id = ?
                 AND n.type = ?
                 AND n.post_id = ?
                 AND n.filtered_reason IS NULL
                 AND ${safetyClausesSql}
               GROUP BY n.actor_id
               ORDER BY latest_at DESC, latest_id DESC
               LIMIT ?`,
            )
            .bind(
              userId,
              bucket.parsedKey.type,
              bucket.parsedKey.postId,
              ...safetyParams,
              GROUPED_NOTIFICATION_INLINE_ACTORS_LIMIT,
            ),
        );
      } else if (bucket.parsedKey.kind === 'follow_window') {
        fallbackStmts.push(
          db
            .prepare(
              `SELECT n.actor_id, MAX(n.created_at) AS latest_at, MAX(n.id) AS latest_id
               ${countFromSql}
               WHERE n.recipient_id = ?
                 AND n.type = 'follow'
                 AND n.filtered_reason IS NULL
                 AND n.content_preview != ?
                 AND n.created_at >= ?
                 AND n.created_at < ?
                 AND ${safetyClausesSql}
               GROUP BY n.actor_id
               ORDER BY latest_at DESC, latest_id DESC
               LIMIT ?`,
            )
            .bind(
              userId,
              FOLLOW_REQUEST_APPROVED_PREVIEW,
              bucket.parsedKey.windowStart,
              bucket.parsedKey.windowEnd,
              ...safetyParams,
              GROUPED_NOTIFICATION_INLINE_ACTORS_LIMIT,
            ),
        );
      }
    }
    if (fallbackStmts.length > 0) {
      const fallbackRes = await db.batch(fallbackStmts);
      for (let i = 0; i < distinctActorFallbackGroups.length; i++) {
        const bucket = distinctActorFallbackGroups[i];
        const rows = (fallbackRes[i]?.results ?? []) as Array<{
          actor_id: string;
        }>;
        if (!bucket || rows.length === 0) continue;
        for (const r of rows) {
          if (!bucket.actorIds.has(r.actor_id)) {
            bucket.actorIds.add(r.actor_id);
          }
          if (
            !bucket.topActorIds.includes(r.actor_id) &&
            bucket.topActorIds.length < GROUPED_NOTIFICATION_INLINE_ACTORS_LIMIT
          ) {
            bucket.topActorIds.push(r.actor_id);
          }
        }
      }
    }
  }

  // Hydrate any newly discovered actors from Stage 2 backfill
  const missingActorIds = new Set<string>();
  for (const bucket of pageGroups) {
    for (const actorId of bucket.topActorIds) {
      if (!usersMap.has(actorId)) {
        missingActorIds.add(actorId);
      }
    }
  }
  if (missingActorIds.size > 0) {
    const extraUserStmts = chunkItems(Array.from(missingActorIds), 80).map(
      (chunk) => {
        const ph = chunk.map(() => '?').join(', ');
        return db
          .prepare(
            `SELECT u.id, u.nickname, u.avatar_seed,
                    COALESCE(up.avatar_url, '') AS avatar_url,
                    COALESCE(up.bio, '') AS bio,
                    COALESCE(u.is_bot, 0) AS is_bot
             FROM users u
             LEFT JOIN user_profiles up ON up.user_id = u.id
             WHERE u.id IN (${ph})`,
          )
          .bind(...chunk);
      },
    );
    const extraUserResults = await db.batch(extraUserStmts);
    for (const res of extraUserResults) {
      for (const r of (res.results ?? []) as HydratedUserRow[]) {
        usersMap.set(r.id, r);
      }
    }
  }

  const serialized: ReturnType<typeof serializeGroupedNotification>[] = [];
  for (const bucket of pageGroups) {
    const rep = bucket.representative;
    const repUser = usersMap.get(rep.actor_id);
    if (!repUser) continue;

    const exact = exactCountsByGroupKey.get(bucket.groupKey);
    const actorCount = exact?.actorCount ?? bucket.actorIds.size;
    const notificationCount =
      exact?.notificationCount ?? bucket.notificationCount;
    const groupIsRead = exact?.groupIsRead ?? bucket.groupIsRead;

    const actorsPayload = bucket.topActorIds
      .map((actorId, idx) => {
        const u = usersMap.get(actorId);
        if (!u) return null;
        return {
          id: u.id,
          nickname: u.nickname,
          avatarSeed: u.avatar_seed,
          avatarUrl: u.avatar_url ?? '',
          bio: u.bio ?? '',
          ...(u.is_bot ? { isBot: true } : {}),
          rn: idx + 1,
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null);

    const notifIdsPayload = bucket.topNotificationIds.map((id, idx) => ({
      id,
      rn: idx + 1,
    }));

    const post = rep.post_id ? postsMap.get(rep.post_id) : undefined;
    const isFollowRequest = rep.type === 'follow_request';

    const row: GroupedNotificationRow = {
      id: rep.id,
      recipient_id: rep.recipient_id,
      actor_id: rep.actor_id,
      type: rep.type,
      post_id: rep.post_id,
      comment_id: rep.comment_id,
      content_preview: rep.content_preview,
      is_read: groupIsRead,
      created_at: rep.created_at,
      group_key: bucket.groupKey,
      actor_count: actorCount,
      notification_count: notificationCount,
      actors_json: JSON.stringify(actorsPayload),
      notification_ids_json: JSON.stringify(notifIdsPayload),
      actor_nickname: repUser.nickname,
      actor_avatar_seed: repUser.avatar_seed,
      actor_avatar_url: repUser.avatar_url ?? '',
      actor_bio: repUser.bio ?? '',
      actor_is_bot: repUser.is_bot ?? 0,
      follow_request_pending:
        isFollowRequest && pendingFollowRequestActors.has(rep.actor_id) ? 1 : 0,
      follow_request_approved:
        isFollowRequest && approvedFollowRequestActors.has(rep.actor_id)
          ? 1
          : 0,
      joined_post_id: post?.id ?? null,
      post_content: post?.post_content ?? null,
      post_image_url: post?.post_image_url ?? null,
      post_content_warning: post?.post_content_warning ?? '',
      post_self_labels_json: post?.post_self_labels_json ?? '[]',
      post_is_sensitive: post?.post_is_sensitive ?? 0,
      post_thread_root_id: post?.post_thread_root_id ?? null,
      post_thread_count: post?.post_thread_count ?? 1,
      is_thread_muted: post?.is_thread_muted ?? 0,
    };

    serialized.push(serializeGroupedNotification(row));
  }

  return serialized;
}

export interface UnreadByTypeRow {
  type: NotificationType;
  cnt: number;
}

export interface UnreadByTypeQueryOptions {
  nowIso?: string;
  hasMutedWordRules?: boolean;
  hasMutedThreads?: boolean;
  moderationListGate?: ModerationListSafetyGate;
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
    new_post: 0,
    poll: 0,
    post_edit: 0,
    report_resolved: 0,
    security_new_device_login: 0,
  };
  for (const row of rows ?? []) {
    if (
      row.type === 'comment' ||
      row.type === 'like' ||
      row.type === 'follow' ||
      row.type === 'follow_request' ||
      row.type === 'mention' ||
      row.type === 'repost' ||
      row.type === 'quote' ||
      row.type === 'new_post' ||
      row.type === 'poll' ||
      row.type === 'post_edit' ||
      row.type === 'report_resolved' ||
      row.type === 'security_new_device_login'
    ) {
      summary[row.type] = Number(row.cnt ?? 0);
    }
  }
  return summary;
}

function buildNotificationCountFilterBase(
  userId: string,
  options?: UnreadByTypeQueryOptions,
): { fromSql: string; clausesSql: string; params: string[] } {
  const nowIso = options?.nowIso ?? new Date().toISOString();
  const hasMutedWordRules = options?.hasMutedWordRules ?? false;
  const hasMutedThreads = options?.hasMutedThreads ?? false;
  const safety = buildNotificationVisibilityFilter(
    'n.actor_id',
    userId,
    nowIso,
    options?.moderationListGate,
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
  return {
    fromSql,
    clausesSql: clauses.join(' AND '),
    params,
  };
}

export function buildNotificationsUnreadByTypeQuery(
  userId: string,
  options?: UnreadByTypeQueryOptions,
): { sql: string; params: string[] } {
  const { fromSql, clausesSql, params } = buildNotificationCountFilterBase(
    userId,
    options,
  );
  const sql = `SELECT n.type, COUNT(*) AS cnt
       ${fromSql}
       WHERE n.recipient_id = ? AND n.is_read = 0 AND n.filtered_reason IS NULL
         AND ${clausesSql}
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

export function buildNotificationsFilteredCountQuery(
  userId: string,
  options?: UnreadByTypeQueryOptions,
): { sql: string; params: string[] } {
  const { fromSql, clausesSql, params } = buildNotificationCountFilterBase(
    userId,
    options,
  );
  const sql = `SELECT COUNT(*) AS cnt
       ${fromSql}
       WHERE n.recipient_id = ? AND n.filtered_reason IS NOT NULL AND n.filtered_reason >= ''
         AND ${clausesSql}`;
  return { sql, params };
}

export function buildNotificationsFilteredCountStatement(
  db: D1Database,
  userId: string,
  options?: UnreadByTypeQueryOptions,
): D1PreparedStatement {
  const { sql, params } = buildNotificationsFilteredCountQuery(userId, options);
  return db.prepare(sql).bind(...params);
}

type NotificationSafetyFlagsRow = ModerationListGateRow & {
  has_muted_words?: number;
  has_muted_threads?: number;
};

function buildNotificationSafetyFlagsStatement(
  db: D1Database,
  userId: string,
  nowIso: string,
): D1PreparedStatement {
  return db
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
         ) AS has_muted_threads,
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
    .bind(userId, nowIso, userId, userId, userId, userId, userId);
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
  let moderationListGate: ModerationListSafetyGate | undefined =
    options?.moderationListGate;

  if (hasExplicitMutedWords && hasExplicitMutedThreads) {
    hasMutedWordRules = options.hasMutedWordRules as boolean;
    hasMutedThreads = options.hasMutedThreads as boolean;
  } else if (!hasExplicitMutedWords && !hasExplicitMutedThreads) {
    const flags = await buildNotificationSafetyFlagsStatement(
      db,
      userId,
      nowIso,
    ).first<NotificationSafetyFlagsRow>();
    hasMutedWordRules = Boolean(flags?.has_muted_words);
    hasMutedThreads = Boolean(flags?.has_muted_threads);
    if (!moderationListGate) {
      moderationListGate = mapModerationListGateRow(flags);
    }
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
    moderationListGate,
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
    unreadByType.quote +
    unreadByType.new_post +
    unreadByType.poll +
    unreadByType.post_edit +
    unreadByType.report_resolved +
    unreadByType.security_new_device_login
  );
}

export function buildSerializedNotificationStatement(
  db: D1Database,
  notificationId: string,
): D1PreparedStatement {
  return db
    .prepare(
      `SELECT n.id, n.recipient_id, n.actor_id, n.type, n.post_id, n.comment_id,
              n.content_preview, n.is_read, n.created_at, n.filtered_reason,
              u.nickname AS actor_nickname, u.avatar_seed AS actor_avatar_seed,
              COALESCE(up.avatar_url, '') AS actor_avatar_url,
              COALESCE(up.bio, '') AS actor_bio,
              COALESCE(u.is_bot, 0) AS actor_is_bot,
              CASE WHEN fr.requester_id IS NOT NULL THEN 1 ELSE 0 END AS follow_request_pending,
              CASE WHEN uf_req.follower_id IS NOT NULL THEN 1 ELSE 0 END AS follow_request_approved,
              p.id AS joined_post_id, ${NOTIFICATION_POST_CONTENT_PREVIEW_SQL}, p.image_url AS post_image_url,
              COALESCE(p.content_warning, '') AS post_content_warning,
              COALESCE(p.self_labels_json, '[]') AS post_self_labels_json,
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

/**
 * Create or deduplicate an unread notification and push it via WebSocket.
 */
export async function createOrUpdateNotification(
  env: Pick<
    Bindings,
    | 'DB'
    | 'USER_REALTIME'
    | 'VAPID_PUBLIC_KEY'
    | 'VAPID_PRIVATE_KEY'
    | 'VAPID_SUBJECT'
    | 'WEB_PUSH_FANOUT_BUDGET'
  >,
  params: {
    recipientId: string;
    actorId: string;
    type: NotificationType;
    postId?: string | null;
    commentId?: string | null;
    contentPreview?: string;
    realtimeBudget?: RealtimePushBudget;
    webPushFetchImpl?: typeof fetch;
  },
): Promise<void> {
  const { recipientId, actorId, type } = params;
  if (
    !recipientId ||
    !actorId ||
    (recipientId === actorId &&
      type !== 'poll' &&
      type !== 'security_new_device_login')
  ) {
    return;
  }

  const postId = params.postId ?? null;
  const commentId = params.commentId ?? null;
  const contentPreview = (params.contentPreview ?? '').slice(0, 160);
  const nowIso = new Date().toISOString();

  const precheckStatements: D1PreparedStatement[] = [
    buildNotificationSuppressionStatement(env.DB, recipientId, actorId, nowIso),
    env.DB.prepare(
      `SELECT allow_like, allow_comment, allow_mention, allow_repost, allow_quote, allow_follow,
              COALESCE(notify_new_post, 1) AS notify_new_post,
              COALESCE(notify_poll, 1) AS notify_poll,
              COALESCE(notify_post_edit, 1) AS notify_post_edit,
              only_from_following, for_not_following, for_not_followers, for_new_accounts, for_no_avatar
         FROM user_notification_preferences
         WHERE user_id = ?
         LIMIT 1`,
    ).bind(recipientId),
    env.DB.prepare(
      `SELECT
         EXISTS (
           SELECT 1 FROM user_follows WHERE follower_id = ? AND following_id = ?
         ) AS recipient_follows_actor,
         EXISTS (
           SELECT 1 FROM user_follows WHERE follower_id = ? AND following_id = ?
         ) AS actor_follows_recipient,
         u.created_at AS actor_created_at,
         COALESCE(up.avatar_url, '') AS actor_avatar_url
       FROM users u
       LEFT JOIN user_profiles up ON up.user_id = u.id
       WHERE u.id = ?
       LIMIT 1`,
    ).bind(recipientId, actorId, actorId, recipientId, actorId),
    buildHasActiveMutedWordsStatement(env.DB, recipientId, {
      nowIso,
      onlyMuteNotifications: true,
    }),
    buildHasMutedThreadsStatement(env.DB, recipientId),
    buildModerationListGateStatement(env.DB, recipientId),
  ];

  let threadMutedIndex: number | null = null;
  if (
    type !== 'follow' &&
    type !== 'follow_request' &&
    type !== 'report_resolved' &&
    type !== 'security_new_device_login' &&
    postId
  ) {
    threadMutedIndex = precheckStatements.length;
    precheckStatements.push(
      buildIsThreadMutedStatement(env.DB, recipientId, postId, { type }),
    );
  }

  let existingUnreadIndex: number | null = null;
  if (type === 'like' && postId) {
    existingUnreadIndex = precheckStatements.length;
    precheckStatements.push(
      commentId
        ? env.DB.prepare(
            `SELECT id FROM notifications
               WHERE recipient_id = ? AND actor_id = ? AND type = ? AND post_id = ? AND comment_id = ? AND is_read = 0
               LIMIT 1`,
          ).bind(recipientId, actorId, type, postId, commentId)
        : env.DB.prepare(
            `SELECT id FROM notifications
               WHERE recipient_id = ? AND actor_id = ? AND type = ? AND post_id = ? AND comment_id IS NULL AND is_read = 0
               LIMIT 1`,
          ).bind(recipientId, actorId, type, postId),
    );
  } else if ((type === 'repost' || type === 'post_edit') && postId) {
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

  const suppressedByBlockOrMute =
    type !== 'report_resolved' &&
    type !== 'security_new_device_login' &&
    Boolean(
      (precheckResults[0]?.results?.[0] as { ok?: number } | undefined)?.ok,
    );
  if (suppressedByBlockOrMute) {
    return;
  }

  const prefRow = precheckResults[1]?.results?.[0] as
    | NotificationPreferencesRow
    | undefined;
  const actorRow = precheckResults[2]?.results?.[0] as
    | {
        recipient_follows_actor?: number;
        actor_follows_recipient?: number;
        actor_created_at?: string | null;
        actor_avatar_url?: string | null;
      }
    | undefined;
  const prefs = rowToNotificationPreferences(prefRow);
  const recipientFollowsActor = Boolean(actorRow?.recipient_follows_actor);
  const actorFollowsRecipient = Boolean(actorRow?.actor_follows_recipient);

  const policyDecision = evaluateNotificationPolicy(
    prefs,
    type,
    {
      recipientFollowsActor,
      actorFollowsRecipient,
      actorCreatedAt: actorRow?.actor_created_at ?? null,
      actorAvatarUrl: actorRow?.actor_avatar_url ?? '',
    },
    nowIso,
  );
  if (policyDecision.action === 'drop') {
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
  const moderationListGate = mapModerationListGateRow(
    precheckResults[5]?.results?.[0] as ModerationListGateRow | undefined,
  );

  const existingUnreadRow =
    existingUnreadIndex !== null
      ? (precheckResults[existingUnreadIndex]?.results?.[0] as
          | { id?: string }
          | undefined)
      : undefined;

  const filteredReason: NotificationFilteredReason | null =
    policyDecision.action === 'filter' ? policyDecision.reason : null;

  const existingNotificationId = existingUnreadRow?.id;
  const notificationId = existingNotificationId ?? crypto.randomUUID();
  await buildNotificationWriteStatement(env.DB, {
    isUpdate: Boolean(existingNotificationId),
    notificationId,
    recipientId,
    actorId,
    type,
    postId,
    commentId,
    contentPreview,
    nowIso,
    filteredReason,
  }).run();

  // Filtered notifications are quarantined without incrementing main unread red dots
  // or pushing real-time main notification stream events.
  if (filteredReason !== null) {
    return;
  }

  if (
    type !== 'report_resolved' &&
    type !== 'security_new_device_login' &&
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
      moderationListGate,
    }),
  ]);

  const notifRow = notifRes.results?.[0] as NotificationRow | undefined;
  const notification = notifRow ? serializeNotification(notifRow) : null;
  const unreadByType = mapUnreadByTypeRows(
    unreadRes.results as UnreadByTypeRow[] | undefined,
  );

  if (notification) {
    const pushRes = await pushUserEventWithResult(
      env,
      recipientId,
      {
        type: 'notification:new',
        notification,
        unreadCount: sumUnreadByType(unreadByType),
        unreadByType,
      },
      {
        budget: params.realtimeBudget,
        source: `notification:${type}`,
      },
    );

    if (pushRes.ok && pushRes.delivered === 0 && isWebPushConfigured(env)) {
      await deliverOfflineWebPushForUser(env, {
        userId: recipientId,
        alertKey: notificationTypeToPushAlertKey(type),
        payload: buildNotificationWebPushPayload(notification),
        fetchImpl: params.webPushFetchImpl,
      });
    }
  }
}

export const DEFAULT_BATCH_NOTIFICATION_CHUNK_SIZE = 50;
export const MAX_BATCH_NOTIFICATION_CHUNK_SIZE = 50;
export const DEFAULT_BATCH_NOTIFICATION_PUSH_CONCURRENCY = 10;
export const MAX_BATCH_NOTIFICATION_PUSH_CONCURRENCY = 20;
export const DEFAULT_BATCH_NOTIFICATION_REALTIME_BUDGET = 250;

export interface CreateOrUpdateNotificationsBatchParams {
  recipientIds: readonly string[];
  actorId: string;
  type: NotificationType;
  postId?: string | null;
  commentId?: string | null;
  contentPreview?: string;
  nowIso?: string;
  chunkSize?: number;
  pushConcurrency?: number;
  realtimeBudget?: RealtimePushBudget;
  webPushBudget?: WebPushFanoutBudget;
  webPushFetchImpl?: typeof fetch;
}

export interface CreateOrUpdateNotificationsBatchResult {
  recipientCount: number;
  chunksProcessed: number;
  insertedCount: number;
  updatedCount: number;
  filteredCount: number;
  suppressedCount: number;
  mutedWordSuppressedCount: number;
  pushedCount: number;
}

interface BatchActorAndPostRow extends ModerationListGateRow {
  id: string;
  nickname: string;
  avatar_seed: string;
  created_at: string | null;
  avatar_url: string;
  bio: string;
  is_bot?: number | null;
  joined_post_id: string | null;
  post_content: string | null;
  post_image_url: string | null;
  post_content_warning: string | null;
  post_self_labels_json?: string | null;
  post_is_sensitive: number | null;
  post_thread_root_id: string | null;
  post_thread_count: number | null;
}

interface BatchRecipientPrecheckRow
  extends NotificationPreferencesRow,
    ModerationListGateRow {
  recipient_id: string;
  has_prefs: number;
  recipient_follows_actor: number;
  actor_follows_recipient: number;
  has_muted_words: number;
  has_muted_threads: number;
  follow_request_pending: number;
}

interface BatchPrecheckStatementIndices {
  eligibleIdx: number;
  existingUnreadIdx: number | null;
  threadMutedIdx: number | null;
}

interface PlannedBatchNotificationWrite {
  recipientId: string;
  notificationId: string;
  isUpdate: boolean;
  filteredReason: NotificationFilteredReason | null;
  hasMutedWordRules: boolean;
  hasMutedThreads: boolean;
  followRequestPending: boolean;
  actorFollowsRecipient: boolean;
  moderationListGate: Required<ModerationListSafetyGate>;
}

interface BatchNotificationPushTarget {
  plan: PlannedBatchNotificationWrite;
  actorId: string;
  type: NotificationType;
  postId: string | null;
  commentId: string | null;
  contentPreview: string;
  nowIso: string;
  actorRow: BatchActorAndPostRow;
  realtimeBudget?: RealtimePushBudget;
  webPushBudget: WebPushFanoutBudget | null;
  webPushFetchImpl?: typeof fetch;
  onPushed: () => void;
}

type BatchNotificationEnv = Pick<
  Bindings,
  | 'DB'
  | 'USER_REALTIME'
  | 'VAPID_PUBLIC_KEY'
  | 'VAPID_PRIVATE_KEY'
  | 'VAPID_SUBJECT'
  | 'WEB_PUSH_FANOUT_BUDGET'
>;

function normalizeBatchRecipientIds(
  recipientIds: readonly string[] | undefined,
  actorId: string,
  type: NotificationType,
): string[] {
  if (!actorId || !recipientIds || recipientIds.length === 0) {
    return [];
  }

  const seenRecipients = new Set<string>();
  const uniqueRecipientIds: string[] = [];
  for (const rawId of recipientIds) {
    if (typeof rawId !== 'string') continue;
    const recipientId = rawId.trim();
    if (
      !recipientId ||
      (recipientId === actorId && type !== 'poll') ||
      seenRecipients.has(recipientId)
    ) {
      continue;
    }
    seenRecipients.add(recipientId);
    uniqueRecipientIds.push(recipientId);
  }
  return uniqueRecipientIds;
}

function buildBatchActorAndPostStatement(
  db: D1Database,
  actorId: string,
  postId: string | null,
): D1PreparedStatement {
  if (postId) {
    return db
      .prepare(
        `SELECT u.id, u.nickname, u.avatar_seed, u.created_at,
                COALESCE(up.avatar_url, '') AS avatar_url,
                COALESCE(up.bio, '') AS bio,
                COALESCE(u.is_bot, 0) AS is_bot,
                p.id AS joined_post_id,
                ${NOTIFICATION_POST_CONTENT_PREVIEW_SQL},
                p.image_url AS post_image_url,
                COALESCE(p.content_warning, '') AS post_content_warning,
                COALESCE(p.self_labels_json, '[]') AS post_self_labels_json,
                COALESCE(p.is_sensitive, 0) AS post_is_sensitive,
                p.thread_root_id AS post_thread_root_id,
                CASE WHEN p.thread_root_id IS NOT NULL
                  THEN (SELECT COUNT(*) FROM posts pt_cnt WHERE pt_cnt.thread_root_id = p.thread_root_id)
                  ELSE 1 END AS post_thread_count,
                ${buildModerationListGateSelectColumns('u.id')}
         FROM users u
         LEFT JOIN user_profiles up ON up.user_id = u.id
         LEFT JOIN posts p ON p.id = ?
         WHERE u.id = ?
         LIMIT 1`,
      )
      .bind(postId, actorId);
  }

  return db
    .prepare(
      `SELECT u.id, u.nickname, u.avatar_seed, u.created_at,
              COALESCE(up.avatar_url, '') AS avatar_url,
              COALESCE(up.bio, '') AS bio,
              COALESCE(u.is_bot, 0) AS is_bot,
              NULL AS joined_post_id,
              NULL AS post_content,
              NULL AS post_image_url,
              '' AS post_content_warning,
              '[]' AS post_self_labels_json,
              0 AS post_is_sensitive,
              NULL AS post_thread_root_id,
              1 AS post_thread_count,
              ${buildModerationListGateSelectColumns('u.id')}
       FROM users u
       LEFT JOIN user_profiles up ON up.user_id = u.id
       WHERE u.id = ?
       LIMIT 1`,
    )
    .bind(actorId);
}

function appendBatchPrecheckStatements(
  db: D1Database,
  statements: D1PreparedStatement[],
  params: {
    actorId: string;
    type: NotificationType;
    postId: string | null;
    nowIso: string;
    chunkIds: readonly string[];
    recipientSafetySql: string;
    recipientSafetyParams: readonly string[];
  },
): BatchPrecheckStatementIndices {
  const {
    actorId,
    type,
    postId,
    nowIso,
    chunkIds,
    recipientSafetySql,
    recipientSafetyParams,
  } = params;
  const placeholders = chunkIds.map(() => '?').join(', ');
  const isDedupPostType =
    (type === 'like' || type === 'repost' || type === 'post_edit') &&
    Boolean(postId);
  const isDedupFollowType = type === 'follow' || type === 'follow_request';
  const checkThreadMute =
    type !== 'follow' && type !== 'follow_request' && Boolean(postId);

  const eligibleIdx = statements.length;
  statements.push(
    db
      .prepare(
        `SELECT
           u.id AS recipient_id,
           CASE WHEN unp.user_id IS NOT NULL THEN 1 ELSE 0 END AS has_prefs,
           unp.allow_like,
           unp.allow_comment,
           unp.allow_mention,
           unp.allow_repost,
           unp.allow_quote,
           unp.allow_follow,
           COALESCE(unp.notify_new_post, 1) AS notify_new_post,
           COALESCE(unp.notify_poll, 1) AS notify_poll,
           COALESCE(unp.notify_post_edit, 1) AS notify_post_edit,
           unp.only_from_following,
           unp.for_not_following,
           unp.for_not_followers,
           unp.for_new_accounts,
           unp.for_no_avatar,
           EXISTS (
             SELECT 1 FROM user_follows uf1
             WHERE uf1.follower_id = u.id AND uf1.following_id = ?
           ) AS recipient_follows_actor,
           EXISTS (
             SELECT 1 FROM user_follows uf2
             WHERE uf2.follower_id = ? AND uf2.following_id = u.id
           ) AS actor_follows_recipient,
           EXISTS (
             SELECT 1 FROM user_muted_words mw
             WHERE mw.user_id = u.id
               AND mw.mute_notifications = 1
               AND (mw.expires_at IS NULL OR mw.expires_at > ?)
           ) AS has_muted_words,
           EXISTS (
             SELECT 1 FROM user_muted_threads umt
             WHERE umt.user_id = u.id
           ) AS has_muted_threads,
           ${
             type === 'follow_request'
               ? `EXISTS (
             SELECT 1 FROM follow_requests fr
             WHERE fr.target_id = u.id AND fr.requester_id = ?
           ) AS follow_request_pending,`
               : '0 AS follow_request_pending,'
           }
           ${buildModerationListGateSelectColumns('u.id')}
         FROM users u
         LEFT JOIN user_notification_preferences unp ON unp.user_id = u.id
         WHERE u.id IN (${placeholders})
           AND ${recipientSafetySql}`,
      )
      .bind(
        actorId,
        actorId,
        nowIso,
        ...(type === 'follow_request' ? [actorId] : []),
        ...chunkIds,
        ...recipientSafetyParams,
      ),
  );

  let existingUnreadIdx: number | null = null;
  if (isDedupPostType && postId) {
    existingUnreadIdx = statements.length;
    statements.push(
      db
        .prepare(
          `SELECT id, recipient_id
           FROM notifications
           WHERE actor_id = ? AND type = ? AND post_id = ? AND is_read = 0
             AND recipient_id IN (${placeholders})`,
        )
        .bind(actorId, type, postId, ...chunkIds),
    );
  } else if (isDedupFollowType) {
    existingUnreadIdx = statements.length;
    statements.push(
      db
        .prepare(
          `SELECT id, recipient_id
           FROM notifications
           WHERE actor_id = ? AND type = ? AND is_read = 0
             AND recipient_id IN (${placeholders})`,
        )
        .bind(actorId, type, ...chunkIds),
    );
  }

  let threadMutedIdx: number | null = null;
  if (checkThreadMute && postId) {
    threadMutedIdx = statements.length;
    statements.push(
      type === 'quote'
        ? db
            .prepare(
              `SELECT DISTINCT umt.user_id AS recipient_id
               FROM posts p
               LEFT JOIN posts qp ON qp.id = p.quoted_post_id
               JOIN user_muted_threads umt
                 ON umt.user_id IN (${placeholders})
                AND (
                  umt.root_post_id = COALESCE(p.thread_root_id, p.id)
                  OR (qp.id IS NOT NULL AND umt.root_post_id = COALESCE(qp.thread_root_id, qp.id))
                )
               WHERE p.id = ?`,
            )
            .bind(...chunkIds, postId)
        : db
            .prepare(
              `SELECT DISTINCT umt.user_id AS recipient_id
               FROM posts p
               JOIN user_muted_threads umt
                 ON umt.user_id IN (${placeholders})
                AND umt.root_post_id = COALESCE(p.thread_root_id, p.id)
               WHERE p.id = ?`,
            )
            .bind(...chunkIds, postId),
    );
  }

  return { eligibleIdx, existingUnreadIdx, threadMutedIdx };
}

function planBatchNotificationWrites(params: {
  precheckResults: readonly D1Result<unknown>[];
  indices: BatchPrecheckStatementIndices;
  chunkIds: readonly string[];
  type: NotificationType;
  actorRow: BatchActorAndPostRow;
  nowIso: string;
}): {
  plannedWrites: PlannedBatchNotificationWrite[];
  suppressedCount: number;
} {
  const { precheckResults, indices, chunkIds, type, actorRow, nowIso } = params;
  const eligibleRows = (precheckResults[indices.eligibleIdx]?.results ??
    []) as BatchRecipientPrecheckRow[];
  const eligibleById = new Map<string, BatchRecipientPrecheckRow>();
  for (const row of eligibleRows) {
    eligibleById.set(row.recipient_id, row);
  }

  const existingUnreadByRecipient = new Map<string, string>();
  if (indices.existingUnreadIdx !== null) {
    const existingRows = (precheckResults[indices.existingUnreadIdx]?.results ??
      []) as Array<{ id: string; recipient_id: string }>;
    for (const row of existingRows) {
      if (
        row.recipient_id &&
        row.id &&
        !existingUnreadByRecipient.has(row.recipient_id)
      ) {
        existingUnreadByRecipient.set(row.recipient_id, row.id);
      }
    }
  }

  const mutedThreadRecipients = new Set<string>();
  if (indices.threadMutedIdx !== null) {
    const mutedRows = (precheckResults[indices.threadMutedIdx]?.results ??
      []) as Array<{ recipient_id: string }>;
    for (const row of mutedRows) {
      if (row.recipient_id) {
        mutedThreadRecipients.add(row.recipient_id);
      }
    }
  }

  const plannedWrites: PlannedBatchNotificationWrite[] = [];
  let suppressedCount = 0;

  for (const recipientId of chunkIds) {
    const row = eligibleById.get(recipientId);
    if (!row || mutedThreadRecipients.has(recipientId)) {
      suppressedCount += 1;
      continue;
    }

    const prefs = rowToNotificationPreferences(row.has_prefs ? row : null);
    const policyDecision = evaluateNotificationPolicy(
      prefs,
      type,
      {
        recipientFollowsActor: Boolean(row.recipient_follows_actor),
        actorFollowsRecipient: Boolean(row.actor_follows_recipient),
        actorCreatedAt: actorRow.created_at ?? null,
        actorAvatarUrl: actorRow.avatar_url ?? '',
      },
      nowIso,
    );

    if (policyDecision.action === 'drop') {
      suppressedCount += 1;
      continue;
    }

    const filteredReason: NotificationFilteredReason | null =
      policyDecision.action === 'filter' ? policyDecision.reason : null;
    const existingId = existingUnreadByRecipient.get(recipientId);
    const notificationId = existingId ?? crypto.randomUUID();

    plannedWrites.push({
      recipientId,
      notificationId,
      isUpdate: Boolean(existingId),
      filteredReason,
      hasMutedWordRules: Boolean(row.has_muted_words),
      hasMutedThreads: Boolean(row.has_muted_threads),
      followRequestPending: Boolean(row.follow_request_pending),
      actorFollowsRecipient: Boolean(row.actor_follows_recipient),
      moderationListGate: mapModerationListGateRow(row),
    });
  }

  return { plannedWrites, suppressedCount };
}

function buildNotificationWriteStatement(
  db: D1Database,
  params: {
    isUpdate: boolean;
    notificationId: string;
    recipientId: string;
    actorId: string;
    type: NotificationType;
    postId: string | null;
    commentId: string | null;
    contentPreview: string;
    nowIso: string;
    filteredReason: NotificationFilteredReason | null;
  },
): D1PreparedStatement {
  if (params.isUpdate) {
    return db
      .prepare(
        'UPDATE notifications SET content_preview = ?, created_at = ?, filtered_reason = ? WHERE id = ?',
      )
      .bind(
        params.contentPreview,
        params.nowIso,
        params.filteredReason,
        params.notificationId,
      );
  }
  return db
    .prepare(
      `INSERT INTO notifications (id, recipient_id, actor_id, type, post_id, comment_id, content_preview, is_read, created_at, filtered_reason)
       VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`,
    )
    .bind(
      params.notificationId,
      params.recipientId,
      params.actorId,
      params.type,
      params.postId,
      params.commentId,
      params.contentPreview,
      params.nowIso,
      params.filteredReason,
    );
}

function buildBatchMutedWordSuppressionStatement(
  db: D1Database,
  params: {
    userIds: readonly string[];
    actorId: string;
    postId: string | null;
    contentPreview: string;
    nowIso: string;
  },
): D1PreparedStatement {
  const mwPlaceholders = params.userIds.map(() => '?').join(', ');
  const previewMatchSql = buildMutedWordContentMatchSql('np.content_preview');
  const postContentMatchSql = buildMutedWordContentMatchSql('p.content');
  return db
    .prepare(
      `SELECT mw.user_id,
              mw.keyword,
              COALESCE(mw.whole_word, 0) AS whole_word,
              p.content AS post_content,
              CASE
                WHEN mw.target IN ('tag', 'both')
                  AND ? IS NOT NULL
                  AND EXISTS (
                    SELECT 1
                    FROM post_tags pt_mw
                    WHERE pt_mw.post_id = ?
                      AND LOWER(pt_mw.tag) = mw.keyword
                  )
                THEN 1
                ELSE 0
              END AS tag_matched
       FROM user_muted_words mw
       JOIN (SELECT ? AS content_preview) np
       LEFT JOIN posts p ON p.id = ?
       WHERE mw.user_id IN (${mwPlaceholders})
         AND mw.mute_notifications = 1
         AND INSTR(mw.contexts, '"notifications"') > 0
         AND (mw.expires_at IS NULL OR mw.expires_at > ?)
         AND (
           mw.actor_scope = 'all'
           OR NOT EXISTS (
             SELECT 1
             FROM user_follows uf_mw
             WHERE uf_mw.follower_id = mw.user_id
               AND uf_mw.following_id = ?
           )
         )
         AND (
           (
             mw.target IN ('content', 'both')
             AND (
               ${previewMatchSql}
               OR ${postContentMatchSql}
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
         )`,
    )
    .bind(
      params.postId,
      params.postId,
      params.contentPreview,
      params.postId,
      ...params.userIds,
      params.nowIso,
      params.actorId,
      params.postId,
      params.postId,
    );
}

function appendPlannedNotificationWriteStatements(
  db: D1Database,
  writeStatements: D1PreparedStatement[],
  params: {
    plannedWrites: readonly PlannedBatchNotificationWrite[];
    actorId: string;
    type: NotificationType;
    postId: string | null;
    commentId: string | null;
    contentPreview: string;
    nowIso: string;
    result: CreateOrUpdateNotificationsBatchResult;
  },
): number | null {
  const {
    plannedWrites,
    actorId,
    type,
    postId,
    commentId,
    contentPreview,
    nowIso,
    result,
  } = params;
  const mutedWordCheckIds: string[] = [];

  for (const plan of plannedWrites) {
    writeStatements.push(
      buildNotificationWriteStatement(db, {
        isUpdate: plan.isUpdate,
        notificationId: plan.notificationId,
        recipientId: plan.recipientId,
        actorId,
        type,
        postId,
        commentId,
        contentPreview,
        nowIso,
        filteredReason: plan.filteredReason,
      }),
    );
    if (plan.isUpdate) {
      result.updatedCount += 1;
    } else {
      result.insertedCount += 1;
    }

    if (plan.filteredReason !== null) {
      result.filteredCount += 1;
    } else if (plan.hasMutedWordRules) {
      mutedWordCheckIds.push(plan.recipientId);
    }
  }

  if (mutedWordCheckIds.length === 0) {
    return null;
  }

  const mutedWordResultIndex = writeStatements.length;
  writeStatements.push(
    buildBatchMutedWordSuppressionStatement(db, {
      userIds: mutedWordCheckIds,
      actorId,
      postId,
      contentPreview,
      nowIso,
    }),
  );
  return mutedWordResultIndex;
}

function collectBatchPushTargets(
  pushTargets: BatchNotificationPushTarget[],
  params: {
    plannedWrites: readonly PlannedBatchNotificationWrite[];
    writeResults: readonly D1Result<unknown>[];
    mutedWordResultIndex: number | null;
    actorId: string;
    type: NotificationType;
    postId: string | null;
    commentId: string | null;
    contentPreview: string;
    nowIso: string;
    actorRow: BatchActorAndPostRow;
    realtimeBudget?: RealtimePushBudget;
    webPushBudget: WebPushFanoutBudget | null;
    webPushFetchImpl?: typeof fetch;
    result: CreateOrUpdateNotificationsBatchResult;
  },
): void {
  const {
    plannedWrites,
    writeResults,
    mutedWordResultIndex,
    actorId,
    type,
    postId,
    commentId,
    contentPreview,
    nowIso,
    actorRow,
    realtimeBudget,
    webPushBudget,
    webPushFetchImpl,
    result,
  } = params;

  const mutedWordSuppressedIds = new Set<string>();
  if (mutedWordResultIndex !== null) {
    const mwRows = (writeResults[mutedWordResultIndex]?.results ??
      []) as Array<{
      user_id: string;
      keyword?: string;
      whole_word?: number;
      post_content?: string | null;
      tag_matched?: number;
    }>;
    let lowerContentPreview: string | null = null;
    let cachedPostContent: string | null = null;
    let lowerPostContent = '';
    for (const row of mwRows) {
      if (!row.user_id || mutedWordSuppressedIds.has(row.user_id)) continue;
      if (row.tag_matched || !row.whole_word) {
        mutedWordSuppressedIds.add(row.user_id);
        continue;
      }
      if (!row.keyword) continue;
      if (lowerContentPreview === null) {
        lowerContentPreview = contentPreview.toLowerCase();
      }
      if (matchMutedWordLower(lowerContentPreview, row.keyword, true)) {
        mutedWordSuppressedIds.add(row.user_id);
        continue;
      }
      const postContent = row.post_content ?? '';
      if (postContent) {
        if (cachedPostContent !== postContent) {
          cachedPostContent = postContent;
          lowerPostContent = postContent.toLowerCase();
        }
        if (matchMutedWordLower(lowerPostContent, row.keyword, true)) {
          mutedWordSuppressedIds.add(row.user_id);
        }
      }
    }
  }

  for (const plan of plannedWrites) {
    if (plan.filteredReason !== null) {
      continue;
    }
    if (mutedWordSuppressedIds.has(plan.recipientId)) {
      result.mutedWordSuppressedCount += 1;
      continue;
    }
    pushTargets.push({
      plan,
      actorId,
      type,
      postId,
      commentId,
      contentPreview,
      nowIso,
      actorRow,
      realtimeBudget,
      webPushBudget,
      webPushFetchImpl,
      onPushed: () => {
        result.pushedCount += 1;
      },
    });
  }
}

function serializeSyntheticBatchNotification(params: {
  plan: PlannedBatchNotificationWrite;
  actorId: string;
  type: NotificationType;
  postId: string | null;
  commentId: string | null;
  contentPreview: string;
  nowIso: string;
  actorRow: BatchActorAndPostRow;
}) {
  const { plan, actorRow } = params;
  const syntheticRow: NotificationRow = {
    id: plan.notificationId,
    recipient_id: plan.recipientId,
    actor_id: params.actorId,
    type: params.type,
    post_id: params.postId,
    comment_id: params.commentId,
    content_preview: params.contentPreview,
    is_read: 0,
    created_at: params.nowIso,
    filtered_reason: null,
    actor_nickname: actorRow.nickname,
    actor_avatar_seed: actorRow.avatar_seed,
    actor_avatar_url: actorRow.avatar_url,
    actor_bio: actorRow.bio,
    actor_is_bot: actorRow.is_bot ?? 0,
    follow_request_pending: plan.followRequestPending ? 1 : 0,
    follow_request_approved: plan.actorFollowsRecipient ? 1 : 0,
    joined_post_id: actorRow.joined_post_id,
    post_content: actorRow.post_content,
    post_image_url: actorRow.post_image_url,
    post_content_warning: actorRow.post_content_warning,
    post_self_labels_json: actorRow.post_self_labels_json,
    post_is_sensitive: actorRow.post_is_sensitive,
    post_thread_root_id: actorRow.post_thread_root_id,
    post_thread_count: actorRow.post_thread_count,
    is_thread_muted: 0,
  };
  return serializeNotification(syntheticRow);
}

async function deliverBatchNotificationPushes(
  env: BatchNotificationEnv,
  params: {
    targets: readonly BatchNotificationPushTarget[];
    hasRealtime: boolean;
    pushConcurrency: number;
  },
): Promise<void> {
  const { targets, hasRealtime, pushConcurrency } = params;
  if (targets.length === 0) {
    return;
  }

  interface OfflineWebPushEntry {
    userId: string;
    alertKey: PushAlertKey;
    payload: WebPushPayload;
    budget: WebPushFanoutBudget;
    fetchImpl?: typeof fetch;
  }

  const offlineEntries: OfflineWebPushEntry[] = [];

  if (hasRealtime) {
    const unreadStatements: D1PreparedStatement[] = [];
    const unreadResultIdxByTarget = new Map<number, number>();
    for (let idx = 0; idx < targets.length; idx += 1) {
      const target = targets[idx];
      if (!target.realtimeBudget || target.realtimeBudget.remaining() > 0) {
        unreadResultIdxByTarget.set(idx, unreadStatements.length);
        unreadStatements.push(
          buildNotificationsUnreadByTypeStatement(
            env.DB,
            target.plan.recipientId,
            {
              nowIso: target.nowIso,
              hasMutedWordRules: target.plan.hasMutedWordRules,
              hasMutedThreads: target.plan.hasMutedThreads,
              moderationListGate: target.plan.moderationListGate,
            },
          ),
        );
      }
    }

    const unreadResults =
      unreadStatements.length > 0 ? await env.DB.batch(unreadStatements) : [];

    await runWithConcurrencyLimit(
      targets,
      pushConcurrency,
      async (target, idx) => {
        const notification = serializeSyntheticBatchNotification(target);
        const unreadResultIdx = unreadResultIdxByTarget.get(idx);
        const unreadByType = mapUnreadByTypeRows(
          unreadResultIdx !== undefined
            ? (unreadResults[unreadResultIdx]?.results as
                | UnreadByTypeRow[]
                | undefined)
            : undefined,
        );
        const pushRes = await pushUserEventWithResult(
          env,
          target.plan.recipientId,
          {
            type: 'notification:new',
            notification,
            unreadCount: sumUnreadByType(unreadByType),
            unreadByType,
          },
          {
            budget: target.realtimeBudget,
            source: `notification:${target.type}`,
          },
        );
        if (pushRes.ok) {
          target.onPushed();
          if (pushRes.delivered === 0 && target.webPushBudget) {
            if (target.webPushBudget.remaining() > 0) {
              offlineEntries.push({
                userId: target.plan.recipientId,
                alertKey: notificationTypeToPushAlertKey(target.type),
                payload: buildNotificationWebPushPayload(notification),
                budget: target.webPushBudget,
                fetchImpl: target.webPushFetchImpl,
              });
            } else {
              target.webPushBudget.recordSkippedBudget(1);
            }
          }
        }
      },
    );
  } else {
    for (const target of targets) {
      if (!target.webPushBudget) {
        continue;
      }
      if (target.webPushBudget.remaining() > 0) {
        const notification = serializeSyntheticBatchNotification(target);
        offlineEntries.push({
          userId: target.plan.recipientId,
          alertKey: notificationTypeToPushAlertKey(target.type),
          payload: buildNotificationWebPushPayload(notification),
          budget: target.webPushBudget,
          fetchImpl: target.webPushFetchImpl,
        });
      } else {
        target.webPushBudget.recordSkippedBudget(1);
      }
    }
  }

  if (offlineEntries.length === 0) {
    return;
  }

  interface OfflineWebPushWave {
    userIds: string[];
    payloads: Map<string, WebPushPayload>;
  }

  interface OfflineWebPushGroup {
    alertKey: PushAlertKey;
    budget: WebPushFanoutBudget;
    fetchImpl?: typeof fetch;
    waves: OfflineWebPushWave[];
  }

  const groups: OfflineWebPushGroup[] = [];
  for (const entry of offlineEntries) {
    let group = groups.find(
      (candidate) =>
        candidate.alertKey === entry.alertKey &&
        candidate.budget === entry.budget &&
        candidate.fetchImpl === entry.fetchImpl,
    );
    if (!group) {
      group = {
        alertKey: entry.alertKey,
        budget: entry.budget,
        fetchImpl: entry.fetchImpl,
        waves: [],
      };
      groups.push(group);
    }

    let wave = group.waves.find(
      (candidate) => !candidate.payloads.has(entry.userId),
    );
    if (!wave) {
      wave = {
        userIds: [],
        payloads: new Map(),
      };
      group.waves.push(wave);
    }
    wave.userIds.push(entry.userId);
    wave.payloads.set(entry.userId, entry.payload);
  }

  for (const group of groups) {
    for (const wave of group.waves) {
      if (group.budget.remaining() > 0) {
        await deliverOfflineWebPushBatch(env, {
          userIds: wave.userIds,
          alertKey: group.alertKey,
          payload: (userId) => wave.payloads.get(userId),
          budget: group.budget,
          fetchImpl: group.fetchImpl,
        });
      } else {
        group.budget.recordSkippedBudget(wave.userIds.length);
      }
    }
  }
}

async function runWithConcurrencyLimit<T>(
  items: readonly T[],
  concurrency: number,
  worker: (item: T, index: number) => Promise<void>,
): Promise<void> {
  if (items.length === 0) return;
  const limit = Math.max(1, Math.min(concurrency, items.length));
  let nextIndex = 0;

  const runners = Array.from({ length: limit }, async () => {
    while (nextIndex < items.length) {
      const current = nextIndex;
      nextIndex += 1;
      await worker(items[current], current);
    }
  });

  await Promise.all(runners);
}

/**
 * Batch notification fan-out primitive for a single actor targeting multiple recipients.
 * Processes recipients in fixed-size chunks (default 50, keeping all SQL IN-clause
 * parameter counts well below D1's 100-bind limit) while preserving full behavioral
 * parity with `createOrUpdateNotification`:
 * - Self-notification skip & recipient deduplication
 * - Bidirectional block, active mute, and moderation-list suppression
 * - Notification preferences & filtered box (`filtered_reason`) evaluation
 * - Unread same-type notification deduplication/update
 * - Muted-word real-time push suppression
 * - Batched unread-by-type aggregation and bounded-concurrency `pushUserEvent` delivery
 */
export async function createOrUpdateNotificationsBatch(
  env: BatchNotificationEnv,
  params: CreateOrUpdateNotificationsBatchParams,
): Promise<CreateOrUpdateNotificationsBatchResult> {
  const { actorId, type } = params;
  const result: CreateOrUpdateNotificationsBatchResult = {
    recipientCount: 0,
    chunksProcessed: 0,
    insertedCount: 0,
    updatedCount: 0,
    filteredCount: 0,
    suppressedCount: 0,
    mutedWordSuppressedCount: 0,
    pushedCount: 0,
  };

  const uniqueRecipientIds = normalizeBatchRecipientIds(
    params.recipientIds,
    actorId,
    type,
  );
  result.recipientCount = uniqueRecipientIds.length;
  if (uniqueRecipientIds.length === 0) {
    return result;
  }

  const postId = params.postId ?? null;
  const commentId = params.commentId ?? null;
  const contentPreview = (params.contentPreview ?? '').slice(0, 160);
  const nowIso = params.nowIso ?? new Date().toISOString();
  const chunkSize = Math.max(
    1,
    Math.min(
      MAX_BATCH_NOTIFICATION_CHUNK_SIZE,
      Math.floor(params.chunkSize ?? DEFAULT_BATCH_NOTIFICATION_CHUNK_SIZE),
    ),
  );
  const pushConcurrency = Math.max(
    1,
    Math.min(
      MAX_BATCH_NOTIFICATION_PUSH_CONCURRENCY,
      Math.floor(
        params.pushConcurrency ?? DEFAULT_BATCH_NOTIFICATION_PUSH_CONCURRENCY,
      ),
    ),
  );

  // Round-trip 1: fetch actor profile, moderation-list gate, and optional post metadata
  const actorRow = await buildBatchActorAndPostStatement(
    env.DB,
    actorId,
    postId,
  ).first<BatchActorAndPostRow>();

  if (!actorRow) {
    result.suppressedCount = uniqueRecipientIds.length;
    return result;
  }

  const actorModerationListGate = mapModerationListGateRow(actorRow);
  const recipientSafety = buildNotificationRecipientSafetyFilter(
    'u.id',
    actorId,
    nowIso,
    actorModerationListGate,
  );
  const recipientSafetySql = recipientSafety.clauses.join('\n         AND ');
  const hasRealtime = Boolean(env.USER_REALTIME);
  const webPushBudget = isWebPushConfigured(env)
    ? (params.webPushBudget ?? createWebPushFanoutBudget(env))
    : null;
  const realtimeBudget = hasRealtime
    ? (params.realtimeBudget ??
      new RealtimePushBudget({
        scope: `notification-batch:${type}`,
        maxSubrequests: DEFAULT_BATCH_NOTIFICATION_REALTIME_BUDGET,
      }))
    : undefined;

  for (
    let offset = 0;
    offset < uniqueRecipientIds.length;
    offset += chunkSize
  ) {
    const chunkIds = uniqueRecipientIds.slice(offset, offset + chunkSize);
    result.chunksProcessed += 1;

    // Round-trip 2 (per chunk): precheck eligible recipients, preferences, follow relations,
    // muted flags, existing unread notifications, and optional muted-thread checks.
    const precheckStatements: D1PreparedStatement[] = [];
    const precheckIndices = appendBatchPrecheckStatements(
      env.DB,
      precheckStatements,
      {
        actorId,
        type,
        postId,
        nowIso,
        chunkIds,
        recipientSafetySql,
        recipientSafetyParams: recipientSafety.params,
      },
    );

    const precheckResults = await env.DB.batch(precheckStatements);
    const { plannedWrites, suppressedCount } = planBatchNotificationWrites({
      precheckResults,
      indices: precheckIndices,
      chunkIds,
      type,
      actorRow,
      nowIso,
    });
    result.suppressedCount += suppressedCount;

    if (plannedWrites.length === 0) {
      continue;
    }

    // Round-trip 3 (per chunk): batch INSERT/UPDATE notifications + optional muted-word check
    const writeStatements: D1PreparedStatement[] = [];
    const mutedWordResultIndex = appendPlannedNotificationWriteStatements(
      env.DB,
      writeStatements,
      {
        plannedWrites,
        actorId,
        type,
        postId,
        commentId,
        contentPreview,
        nowIso,
        result,
      },
    );

    const writeResults = await env.DB.batch(writeStatements);

    const pushTargets: BatchNotificationPushTarget[] = [];
    collectBatchPushTargets(pushTargets, {
      plannedWrites,
      writeResults,
      mutedWordResultIndex,
      actorId,
      type,
      postId,
      commentId,
      contentPreview,
      nowIso,
      actorRow,
      realtimeBudget,
      webPushBudget,
      webPushFetchImpl: params.webPushFetchImpl,
      result,
    });

    if (pushTargets.length === 0 || (!hasRealtime && !webPushBudget)) {
      continue;
    }

    // Round-trip 4 (per chunk): unread aggregation, realtime pushes, and batched offline Web Push
    await deliverBatchNotificationPushes(env, {
      targets: pushTargets,
      hasRealtime,
      pushConcurrency,
    });
  }

  return result;
}

export const DEFAULT_MULTI_BATCH_NOTIFICATION_ITEM_CHUNK_SIZE = 10;
export const MAX_MULTI_BATCH_NOTIFICATION_ITEM_CHUNK_SIZE = 20;

export interface CreateOrUpdateNotificationsMultiBatchOptions {
  itemChunkSize?: number;
  recipientChunkSize?: number;
  pushConcurrency?: number;
  realtimeBudget?: RealtimePushBudget;
  webPushBudget?: WebPushFanoutBudget;
  webPushFetchImpl?: typeof fetch;
}

export type CreateOrUpdateNotificationsMultiBatchItemOutcome =
  | { ok: true; result: CreateOrUpdateNotificationsBatchResult }
  | { ok: false; error: unknown };

interface NormalizedMultiBatchItem {
  index: number;
  params: CreateOrUpdateNotificationsBatchParams;
  actorId: string;
  type: NotificationType;
  postId: string | null;
  commentId: string | null;
  contentPreview: string;
  nowIso: string;
  uniqueRecipientIds: string[];
  result: CreateOrUpdateNotificationsBatchResult;
}

/**
 * Multi-item batch notification fan-out helper used by scheduled cron jobs
 * (e.g. expired poll notifications). Merges actor/post metadata loads,
 * recipient prechecks, notification writes, and unread-by-type queries across
 * chunks of items into shared D1 `batch(...)` round-trips while preserving
 * full behavioral parity with `createOrUpdateNotificationsBatch` and isolating
 * chunk failures via per-item fallback.
 */
export async function createOrUpdateNotificationsMultiBatch(
  env: BatchNotificationEnv,
  items: ReadonlyArray<CreateOrUpdateNotificationsBatchParams>,
  options?: CreateOrUpdateNotificationsMultiBatchOptions,
): Promise<CreateOrUpdateNotificationsMultiBatchItemOutcome[]> {
  const outcomes: CreateOrUpdateNotificationsMultiBatchItemOutcome[] =
    items.map(() => ({
      ok: true,
      result: {
        recipientCount: 0,
        chunksProcessed: 0,
        insertedCount: 0,
        updatedCount: 0,
        filteredCount: 0,
        suppressedCount: 0,
        mutedWordSuppressedCount: 0,
        pushedCount: 0,
      },
    }));

  if (items.length === 0) {
    return outcomes;
  }

  const itemChunkSize = Math.max(
    1,
    Math.min(
      MAX_MULTI_BATCH_NOTIFICATION_ITEM_CHUNK_SIZE,
      Math.floor(
        options?.itemChunkSize ??
          DEFAULT_MULTI_BATCH_NOTIFICATION_ITEM_CHUNK_SIZE,
      ),
    ),
  );
  const recipientChunkSize = Math.max(
    1,
    Math.min(
      MAX_BATCH_NOTIFICATION_CHUNK_SIZE,
      Math.floor(
        options?.recipientChunkSize ?? DEFAULT_BATCH_NOTIFICATION_CHUNK_SIZE,
      ),
    ),
  );
  const pushConcurrency = Math.max(
    1,
    Math.min(
      MAX_BATCH_NOTIFICATION_PUSH_CONCURRENCY,
      Math.floor(
        options?.pushConcurrency ?? DEFAULT_BATCH_NOTIFICATION_PUSH_CONCURRENCY,
      ),
    ),
  );

  const activeItems: NormalizedMultiBatchItem[] = [];
  for (let i = 0; i < items.length; i += 1) {
    const item = items[i];
    const uniqueRecipientIds = normalizeBatchRecipientIds(
      item.recipientIds,
      item.actorId,
      item.type,
    );
    if (uniqueRecipientIds.length === 0) {
      continue;
    }

    const result: CreateOrUpdateNotificationsBatchResult = {
      recipientCount: uniqueRecipientIds.length,
      chunksProcessed: 0,
      insertedCount: 0,
      updatedCount: 0,
      filteredCount: 0,
      suppressedCount: 0,
      mutedWordSuppressedCount: 0,
      pushedCount: 0,
    };
    outcomes[i] = { ok: true, result };

    activeItems.push({
      index: i,
      params: item,
      actorId: item.actorId,
      type: item.type,
      postId: item.postId ?? null,
      commentId: item.commentId ?? null,
      contentPreview: (item.contentPreview ?? '').slice(0, 160),
      nowIso: item.nowIso ?? new Date().toISOString(),
      uniqueRecipientIds,
      result,
    });
  }

  if (activeItems.length === 0) {
    return outcomes;
  }

  const hasRealtime = Boolean(env.USER_REALTIME);
  const webPushConfigured = isWebPushConfigured(env);
  const sharedWebPushBudget = webPushConfigured
    ? (options?.webPushBudget ?? createWebPushFanoutBudget(env))
    : null;

  for (
    let itemOffset = 0;
    itemOffset < activeItems.length;
    itemOffset += itemChunkSize
  ) {
    const chunkItems = activeItems.slice(
      itemOffset,
      itemOffset + itemChunkSize,
    );

    try {
      // Batch RT 1: load actor + post metadata for all items in this chunk
      const actorStmts = chunkItems.map((item) =>
        buildBatchActorAndPostStatement(env.DB, item.actorId, item.postId),
      );
      const actorResults = await env.DB.batch(actorStmts);

      interface ItemRecipientSlice {
        item: NormalizedMultiBatchItem;
        actorRow: BatchActorAndPostRow;
        chunkIds: string[];
        indices: BatchPrecheckStatementIndices;
      }

      const precheckStatements: D1PreparedStatement[] = [];
      const slices: ItemRecipientSlice[] = [];

      for (let i = 0; i < chunkItems.length; i += 1) {
        const item = chunkItems[i];
        const actorRow = actorResults[i]?.results?.[0] as
          | BatchActorAndPostRow
          | undefined;
        if (!actorRow) {
          item.result.suppressedCount += item.uniqueRecipientIds.length;
          continue;
        }

        const actorModerationListGate = mapModerationListGateRow(actorRow);
        const recipientSafety = buildNotificationRecipientSafetyFilter(
          'u.id',
          item.actorId,
          item.nowIso,
          actorModerationListGate,
        );
        const recipientSafetySql =
          recipientSafety.clauses.join('\n         AND ');

        for (
          let offset = 0;
          offset < item.uniqueRecipientIds.length;
          offset += recipientChunkSize
        ) {
          const chunkIds = item.uniqueRecipientIds.slice(
            offset,
            offset + recipientChunkSize,
          );
          item.result.chunksProcessed += 1;

          const indices = appendBatchPrecheckStatements(
            env.DB,
            precheckStatements,
            {
              actorId: item.actorId,
              type: item.type,
              postId: item.postId,
              nowIso: item.nowIso,
              chunkIds,
              recipientSafetySql,
              recipientSafetyParams: recipientSafety.params,
            },
          );

          slices.push({
            item,
            actorRow,
            chunkIds,
            indices,
          });
        }
      }

      if (precheckStatements.length === 0) {
        continue;
      }

      // Batch RT 2: precheck recipients across all items in this chunk
      const precheckResults = await env.DB.batch(precheckStatements);

      const writeStatements: D1PreparedStatement[] = [];
      const slicePlans: Array<{
        item: NormalizedMultiBatchItem;
        actorRow: BatchActorAndPostRow;
        plannedWrites: PlannedBatchNotificationWrite[];
        mutedWordResultIdx: number | null;
      }> = [];

      for (const slice of slices) {
        const { item, actorRow, chunkIds, indices } = slice;
        const { plannedWrites, suppressedCount } = planBatchNotificationWrites({
          precheckResults,
          indices,
          chunkIds,
          type: item.type,
          actorRow,
          nowIso: item.nowIso,
        });
        item.result.suppressedCount += suppressedCount;

        const mutedWordResultIdx = appendPlannedNotificationWriteStatements(
          env.DB,
          writeStatements,
          {
            plannedWrites,
            actorId: item.actorId,
            type: item.type,
            postId: item.postId,
            commentId: item.commentId,
            contentPreview: item.contentPreview,
            nowIso: item.nowIso,
            result: item.result,
          },
        );

        slicePlans.push({
          item,
          actorRow,
          plannedWrites,
          mutedWordResultIdx,
        });
      }

      if (writeStatements.length === 0) {
        continue;
      }

      // Batch RT 3: commit all notification INSERT/UPDATEs + muted-word checks
      const writeResults = await env.DB.batch(writeStatements);

      const pushTargets: BatchNotificationPushTarget[] = [];
      for (const sp of slicePlans) {
        const itemRealtimeBudget =
          sp.item.params.realtimeBudget ?? options?.realtimeBudget;
        const itemWebPushBudget = webPushConfigured
          ? (sp.item.params.webPushBudget ?? sharedWebPushBudget)
          : null;
        const itemWebPushFetch =
          sp.item.params.webPushFetchImpl ?? options?.webPushFetchImpl;

        collectBatchPushTargets(pushTargets, {
          plannedWrites: sp.plannedWrites,
          writeResults,
          mutedWordResultIndex: sp.mutedWordResultIdx,
          actorId: sp.item.actorId,
          type: sp.item.type,
          postId: sp.item.postId,
          commentId: sp.item.commentId,
          contentPreview: sp.item.contentPreview,
          nowIso: sp.item.nowIso,
          actorRow: sp.actorRow,
          realtimeBudget: itemRealtimeBudget,
          webPushBudget: itemWebPushBudget,
          webPushFetchImpl: itemWebPushFetch,
          result: sp.item.result,
        });
      }

      if (pushTargets.length === 0 || (!hasRealtime && !sharedWebPushBudget)) {
        continue;
      }

      // Batch RT 4: unread aggregation, realtime pushes, and grouped offline Web Push batches
      await deliverBatchNotificationPushes(env, {
        targets: pushTargets,
        hasRealtime,
        pushConcurrency,
      });
    } catch {
      // Chunk failure fallback: isolate failures per item via createOrUpdateNotificationsBatch
      for (const item of chunkItems) {
        try {
          const singleResult = await createOrUpdateNotificationsBatch(env, {
            ...item.params,
            realtimeBudget:
              item.params.realtimeBudget ?? options?.realtimeBudget,
            webPushBudget:
              item.params.webPushBudget ?? sharedWebPushBudget ?? undefined,
            webPushFetchImpl:
              item.params.webPushFetchImpl ?? options?.webPushFetchImpl,
          });
          outcomes[item.index] = { ok: true, result: singleResult };
        } catch (itemErr) {
          outcomes[item.index] = { ok: false, error: itemErr };
        }
      }
    }
  }

  return outcomes;
}

async function clearUnreadNotificationByCondition(
  env: Pick<Bindings, 'DB' | 'USER_REALTIME'>,
  params: {
    recipientId: string;
    actorId: string;
    type: 'like' | 'repost' | 'follow' | 'follow_request';
    postId?: string;
    commentId?: string | null;
  },
): Promise<void> {
  if (params.recipientId === params.actorId) return;
  let stmt: D1PreparedStatement;
  if (params.type === 'like' && params.postId !== undefined) {
    stmt = params.commentId
      ? env.DB.prepare(
          `DELETE FROM notifications
     WHERE recipient_id = ? AND actor_id = ? AND type = ? AND post_id = ? AND comment_id = ? AND is_read = 0`,
        ).bind(
          params.recipientId,
          params.actorId,
          params.type,
          params.postId,
          params.commentId,
        )
      : env.DB.prepare(
          `DELETE FROM notifications
     WHERE recipient_id = ? AND actor_id = ? AND type = ? AND post_id = ? AND comment_id IS NULL AND is_read = 0`,
        ).bind(params.recipientId, params.actorId, params.type, params.postId);
  } else if (params.postId !== undefined) {
    stmt = env.DB.prepare(
      `DELETE FROM notifications
     WHERE recipient_id = ? AND actor_id = ? AND type = ? AND post_id = ? AND is_read = 0`,
    ).bind(params.recipientId, params.actorId, params.type, params.postId);
  } else {
    stmt = env.DB.prepare(
      `DELETE FROM notifications
     WHERE recipient_id = ? AND actor_id = ? AND type = ? AND is_read = 0`,
    ).bind(params.recipientId, params.actorId, params.type);
  }

  const res = await stmt.run();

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

export async function clearUnreadLikeNotification(
  env: Pick<Bindings, 'DB' | 'USER_REALTIME'>,
  params: {
    recipientId: string;
    actorId: string;
    postId: string;
    commentId?: string | null;
  },
): Promise<void> {
  return clearUnreadNotificationByCondition(env, { ...params, type: 'like' });
}

export async function clearUnreadRepostNotification(
  env: Pick<Bindings, 'DB' | 'USER_REALTIME'>,
  params: { recipientId: string; actorId: string; postId: string },
): Promise<void> {
  return clearUnreadNotificationByCondition(env, { ...params, type: 'repost' });
}

export async function clearUnreadFollowNotification(
  env: Pick<Bindings, 'DB' | 'USER_REALTIME'>,
  params: { recipientId: string; actorId: string },
): Promise<void> {
  return clearUnreadNotificationByCondition(env, { ...params, type: 'follow' });
}

export async function clearUnreadFollowRequestNotification(
  env: Pick<Bindings, 'DB' | 'USER_REALTIME'>,
  params: { recipientId: string; actorId: string },
): Promise<void> {
  return clearUnreadNotificationByCondition(env, {
    ...params,
    type: 'follow_request',
  });
}

const UNREAD_RECIPIENTS_POST_CHUNK_SIZE = 50;

export async function getUnreadNotificationRecipientsForPosts(
  db: D1Database,
  postIds: readonly string[],
): Promise<string[]> {
  const uniquePostIds = Array.from(
    new Set(postIds.filter((id) => typeof id === 'string' && id.length > 0)),
  );
  if (uniquePostIds.length === 0) {
    return [];
  }

  if (uniquePostIds.length <= UNREAD_RECIPIENTS_POST_CHUNK_SIZE) {
    const placeholders = uniquePostIds.map(() => '?').join(', ');
    const rows = await db
      .prepare(
        `SELECT DISTINCT recipient_id
         FROM notifications
         WHERE post_id IN (${placeholders}) AND is_read = 0`,
      )
      .bind(...uniquePostIds)
      .all<{ recipient_id: string }>();
    return (rows.results ?? []).map((r) => r.recipient_id);
  }

  const stmts: D1PreparedStatement[] = [];
  for (
    let offset = 0;
    offset < uniquePostIds.length;
    offset += UNREAD_RECIPIENTS_POST_CHUNK_SIZE
  ) {
    const chunk = uniquePostIds.slice(
      offset,
      offset + UNREAD_RECIPIENTS_POST_CHUNK_SIZE,
    );
    const placeholders = chunk.map(() => '?').join(', ');
    stmts.push(
      db
        .prepare(
          `SELECT DISTINCT recipient_id
           FROM notifications
           WHERE post_id IN (${placeholders}) AND is_read = 0`,
        )
        .bind(...chunk),
    );
  }

  const batchResults = await db.batch(stmts);
  const recipientSet = new Set<string>();
  for (const res of batchResults) {
    for (const row of (res?.results ?? []) as Array<{
      recipient_id: string;
    }>) {
      if (row.recipient_id) {
        recipientSet.add(row.recipient_id);
      }
    }
  }
  return Array.from(recipientSet);
}

export interface PushNotificationReadSyncOptions {
  budget?: RealtimePushBudget;
  source?: string;
  concurrency?: number;
}

const READ_SYNC_USER_CHUNK_SIZE = 25;

export async function pushNotificationReadSyncForUsers(
  env: Pick<Bindings, 'DB' | 'USER_REALTIME'>,
  userIds: readonly string[],
  options?: PushNotificationReadSyncOptions,
): Promise<void> {
  const uniqueUserIds = Array.from(
    new Set(userIds.filter((uid) => typeof uid === 'string' && uid.length > 0)),
  );
  if (uniqueUserIds.length === 0 || !env.USER_REALTIME) {
    return;
  }

  const budget = options?.budget;
  let targetUserIds = uniqueUserIds;
  if (budget) {
    const remaining = budget.remaining();
    if (remaining <= 0) {
      budget.recordSkippedBudget(uniqueUserIds.length);
      return;
    }
    if (remaining < uniqueUserIds.length) {
      budget.recordSkippedBudget(uniqueUserIds.length - remaining);
      targetUserIds = uniqueUserIds.slice(0, remaining);
    }
  }

  const nowIso = new Date().toISOString();
  const source = options?.source ?? 'notification-read-sync';
  const concurrency = Math.max(
    1,
    Math.min(
      MAX_BATCH_NOTIFICATION_PUSH_CONCURRENCY,
      Math.floor(
        options?.concurrency ?? DEFAULT_BATCH_NOTIFICATION_PUSH_CONCURRENCY,
      ),
    ),
  );

  for (
    let offset = 0;
    offset < targetUserIds.length;
    offset += READ_SYNC_USER_CHUNK_SIZE
  ) {
    const chunk = targetUserIds.slice(
      offset,
      offset + READ_SYNC_USER_CHUNK_SIZE,
    );

    const flagsResults = await env.DB.batch(
      chunk.map((uid) =>
        buildNotificationSafetyFlagsStatement(env.DB, uid, nowIso),
      ),
    );

    const unreadResults = await env.DB.batch(
      chunk.map((uid, idx) => {
        const flags = flagsResults[idx]?.results?.[0] as
          | NotificationSafetyFlagsRow
          | undefined;
        return buildNotificationsUnreadByTypeStatement(env.DB, uid, {
          nowIso,
          hasMutedWordRules: Boolean(flags?.has_muted_words),
          hasMutedThreads: Boolean(flags?.has_muted_threads),
          moderationListGate: mapModerationListGateRow(flags),
        });
      }),
    );

    await runWithConcurrencyLimit(chunk, concurrency, async (uid, idx) => {
      const unreadByType = mapUnreadByTypeRows(
        unreadResults[idx]?.results as UnreadByTypeRow[] | undefined,
      );
      await pushUserEvent(
        env,
        uid,
        {
          type: 'notification:read',
          unreadCount: sumUnreadByType(unreadByType),
          unreadByType,
        },
        {
          budget,
          source,
        },
      );
    });
  }
}
