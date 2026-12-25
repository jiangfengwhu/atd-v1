import type { Bindings } from '../types';
import { projectProtectedContent } from './content-protection';
import {
  buildNotificationsUnreadByTypeStatement,
  mapUnreadByTypeRows,
  NOTIFICATION_POST_CONTENT_PREVIEW_SQL,
  type NotificationRow,
  serializeNotification,
  sumUnreadByType,
  type UnreadByTypeRow,
} from './notifications';
import { pushUserEvent } from './realtime';
import { buildNotificationRecipientSafetyFilter } from './safety';

export type PostSubscriptionPolicy = 'everyone' | 'followers' | 'none';

export const POST_SUBSCRIPTION_POLICIES: readonly PostSubscriptionPolicy[] = [
  'everyone',
  'followers',
  'none',
];

export const DEFAULT_POST_SUBSCRIPTION_POLICY: PostSubscriptionPolicy =
  'followers';

export const POST_SUBSCRIPTION_FANOUT_BATCH_SIZE = 50;
export const POST_SUBSCRIPTION_FANOUT_MAX_RECIPIENTS = 500;

export function isValidPostSubscriptionPolicy(
  value: unknown,
): value is PostSubscriptionPolicy {
  return value === 'everyone' || value === 'followers' || value === 'none';
}

export function normalizePostSubscriptionPolicy(
  value: unknown,
  fallback: PostSubscriptionPolicy = DEFAULT_POST_SUBSCRIPTION_POLICY,
): PostSubscriptionPolicy {
  return isValidPostSubscriptionPolicy(value) ? value : fallback;
}

export interface PostSubscriptionPermissionResult {
  canSubscribe: boolean;
  reason: string | null;
}

export function evaluatePostSubscriptionPermission(params: {
  policy: PostSubscriptionPolicy;
  isPrivate: boolean;
  isFollowing: boolean;
  isBlocked: boolean;
}): PostSubscriptionPermissionResult {
  if (params.isBlocked) {
    return {
      canSubscribe: false,
      reason: '由于隐私或安全限制，无法开启该账号的发帖提醒',
    };
  }
  if (!params.isFollowing) {
    return {
      canSubscribe: false,
      reason: params.isPrivate
        ? '需先发送关注申请并经对方批准后才能开启发帖提醒'
        : '请先关注该账号后再开启发帖提醒',
    };
  }
  if (params.policy === 'none') {
    return {
      canSubscribe: false,
      reason: '作者已关闭发帖订阅提醒',
    };
  }
  return {
    canSubscribe: true,
    reason: null,
  };
}

export interface FanOutNewPostNotificationsParams {
  authorId: string;
  postId: string;
  content: string;
  contentWarning?: string;
  nowIso?: string;
  batchSize?: number;
  maxRecipients?: number;
}

export interface FanOutNewPostNotificationsResult {
  notifiedCount: number;
  batchesProcessed: number;
  truncated: boolean;
}

interface FanOutAuthorRow {
  status: string;
  post_subscription_policy: string | null;
  nickname: string;
  avatar_seed: string;
  avatar_url: string;
  bio: string;
}

interface FanOutPostMetaRow {
  id: string;
  post_content: string | null;
  post_image_url: string | null;
  post_content_warning: string;
  post_is_sensitive: number;
  post_thread_root_id: string | null;
  post_thread_count: number;
}

/**
 * Asynchronously fans out `new_post` notifications to eligible subscribers in batches.
 * - Honors author `post_subscription_policy` (`none` short-circuits immediately).
 * - Filters by `user_follows.notify_on_post = 1`, active user status, global `notify_new_post = 1`,
 *   no mutual blocks, no active notification mutes, no matching notification muted words, and
 *   deduplication against existing `(recipient_id, actor_id, 'new_post', post_id)` rows.
 * - Caps per-batch D1 writes and total recipients per publish to prevent write amplification.
 */
export async function fanOutNewPostNotifications(
  env: Pick<Bindings, 'DB' | 'USER_REALTIME'>,
  params: FanOutNewPostNotificationsParams,
): Promise<FanOutNewPostNotificationsResult> {
  const { authorId, postId, content } = params;
  if (!authorId || !postId) {
    return { notifiedCount: 0, batchesProcessed: 0, truncated: false };
  }

  const nowIso = params.nowIso ?? new Date().toISOString();
  const batchSize = Math.max(
    1,
    Math.min(
      100,
      Math.floor(params.batchSize ?? POST_SUBSCRIPTION_FANOUT_BATCH_SIZE),
    ),
  );
  const maxRecipients = Math.max(
    1,
    Math.floor(params.maxRecipients ?? POST_SUBSCRIPTION_FANOUT_MAX_RECIPIENTS),
  );

  const authorRow = await env.DB.prepare(
    `SELECT u.status,
            COALESCE(u.post_subscription_policy, 'followers') AS post_subscription_policy,
            u.nickname,
            u.avatar_seed,
            COALESCE(up.avatar_url, '') AS avatar_url,
            COALESCE(up.bio, '') AS bio
     FROM users u
     LEFT JOIN user_profiles up ON up.user_id = u.id
     WHERE u.id = ?
     LIMIT 1`,
  )
    .bind(authorId)
    .first<FanOutAuthorRow>();

  if (authorRow?.status !== 'active') {
    return { notifiedCount: 0, batchesProcessed: 0, truncated: false };
  }

  const policy = normalizePostSubscriptionPolicy(
    authorRow.post_subscription_policy,
  );
  if (policy === 'none') {
    return { notifiedCount: 0, batchesProcessed: 0, truncated: false };
  }

  const contentPreview = projectProtectedContent({
    content,
    contentWarning: params.contentWarning ?? '',
    maxLength: 160,
  }).summaryText.slice(0, 160);

  let postMeta: FanOutPostMetaRow | null = null;
  if (env.USER_REALTIME) {
    postMeta = await env.DB.prepare(
      `SELECT p.id,
              ${NOTIFICATION_POST_CONTENT_PREVIEW_SQL},
              p.image_url AS post_image_url,
              COALESCE(p.content_warning, '') AS post_content_warning,
              COALESCE(p.is_sensitive, 0) AS post_is_sensitive,
              p.thread_root_id AS post_thread_root_id,
              CASE WHEN p.thread_root_id IS NOT NULL
                THEN (SELECT COUNT(*) FROM posts pt_cnt WHERE pt_cnt.thread_root_id = p.thread_root_id)
                ELSE 1 END AS post_thread_count
       FROM posts p
       WHERE p.id = ?
       LIMIT 1`,
    )
      .bind(postId)
      .first<FanOutPostMetaRow>();
  }

  const seenRecipients = new Set<string>();
  const recipientSafety = buildNotificationRecipientSafetyFilter(
    'uf.follower_id',
    authorId,
    nowIso,
  );
  const recipientSafetySql = recipientSafety.clauses.join('\n         AND ');
  let lastFollowerId = '';
  let notifiedCount = 0;
  let batchesProcessed = 0;
  let truncated = false;

  while (notifiedCount < maxRecipients) {
    const remaining = maxRecipients - notifiedCount;
    const queryLimit = Math.min(batchSize, remaining) + 1;

    const subscriberRes = await env.DB.prepare(
      `SELECT uf.follower_id,
              EXISTS (
                SELECT 1
                FROM user_muted_words umw_flag
                WHERE umw_flag.user_id = uf.follower_id
                  AND umw_flag.mute_notifications = 1
                  AND (umw_flag.expires_at IS NULL OR umw_flag.expires_at > ?)
              ) AS has_muted_words,
              EXISTS (
                SELECT 1
                FROM user_muted_threads umt_flag
                WHERE umt_flag.user_id = uf.follower_id
              ) AS has_muted_threads
       FROM user_follows uf
       JOIN users u ON u.id = uf.follower_id AND u.status = 'active'
       LEFT JOIN user_notification_preferences unp ON unp.user_id = uf.follower_id
       WHERE uf.following_id = ?
         AND uf.notify_on_post = 1
         AND uf.follower_id != ?
         AND uf.follower_id > ?
         AND COALESCE(unp.notify_new_post, 1) = 1
         AND ${recipientSafetySql}
         AND NOT EXISTS (
           SELECT 1 FROM notifications n_dup
           WHERE n_dup.recipient_id = uf.follower_id
             AND n_dup.actor_id = ?
             AND n_dup.type = 'new_post'
             AND n_dup.post_id = ?
         )
         AND NOT EXISTS (
           SELECT 1 FROM user_muted_words mw
           WHERE mw.user_id = uf.follower_id
             AND mw.mute_notifications = 1
             AND (mw.expires_at IS NULL OR mw.expires_at > ?)
             AND mw.actor_scope = 'all'
             AND (
               (mw.target IN ('content', 'both') AND INSTR(LOWER(?), mw.keyword) > 0)
               OR (
                 mw.target IN ('tag', 'both')
                 AND EXISTS (
                   SELECT 1 FROM post_tags pt
                   WHERE pt.post_id = ? AND LOWER(pt.tag) = mw.keyword
                 )
               )
             )
         )
       ORDER BY uf.follower_id ASC
       LIMIT ?`,
    )
      .bind(
        nowIso,
        authorId,
        authorId,
        lastFollowerId,
        ...recipientSafety.params,
        authorId,
        postId,
        nowIso,
        content,
        postId,
        queryLimit,
      )
      .all<{
        follower_id: string;
        has_muted_words: number;
        has_muted_threads: number;
      }>();

    const rawRows = subscriberRes.results ?? [];
    if (rawRows.length === 0) {
      break;
    }

    const pageCapacity = Math.min(batchSize, remaining);
    const hasMoreRows = rawRows.length > pageCapacity;
    const pageRows = hasMoreRows ? rawRows.slice(0, pageCapacity) : rawRows;
    lastFollowerId = pageRows[pageRows.length - 1].follower_id;

    const batchEntries: Array<{
      recipientId: string;
      notificationId: string;
      hasMutedWordRules: boolean;
      hasMutedThreads: boolean;
    }> = [];
    for (const row of pageRows) {
      if (!row.follower_id || seenRecipients.has(row.follower_id)) continue;
      seenRecipients.add(row.follower_id);
      batchEntries.push({
        recipientId: row.follower_id,
        notificationId: crypto.randomUUID(),
        hasMutedWordRules: Boolean(row.has_muted_words),
        hasMutedThreads: Boolean(row.has_muted_threads),
      });
    }

    if (batchEntries.length > 0) {
      await env.DB.batch(
        batchEntries.map((entry) =>
          env.DB.prepare(
            `INSERT INTO notifications (id, recipient_id, actor_id, type, post_id, comment_id, content_preview, is_read, created_at, filtered_reason)
             VALUES (?, ?, ?, 'new_post', ?, NULL, ?, 0, ?, NULL)`,
          ).bind(
            entry.notificationId,
            entry.recipientId,
            authorId,
            postId,
            contentPreview,
            nowIso,
          ),
        ),
      );

      notifiedCount += batchEntries.length;
      batchesProcessed += 1;

      if (env.USER_REALTIME) {
        const unreadResults = await env.DB.batch(
          batchEntries.map((entry) =>
            buildNotificationsUnreadByTypeStatement(env.DB, entry.recipientId, {
              nowIso,
              hasMutedWordRules: entry.hasMutedWordRules,
              hasMutedThreads: entry.hasMutedThreads,
            }),
          ),
        );

        await Promise.allSettled(
          batchEntries.map((entry, idx) => {
            const unreadByType = mapUnreadByTypeRows(
              unreadResults[idx]?.results as UnreadByTypeRow[] | undefined,
            );
            const syntheticRow: NotificationRow = {
              id: entry.notificationId,
              recipient_id: entry.recipientId,
              actor_id: authorId,
              type: 'new_post',
              post_id: postId,
              comment_id: null,
              content_preview: contentPreview,
              is_read: 0,
              created_at: nowIso,
              filtered_reason: null,
              actor_nickname: authorRow.nickname,
              actor_avatar_seed: authorRow.avatar_seed,
              actor_avatar_url: authorRow.avatar_url,
              actor_bio: authorRow.bio,
              joined_post_id: postMeta?.id ?? postId,
              post_content: postMeta?.post_content ?? content.slice(0, 240),
              post_image_url: postMeta?.post_image_url ?? null,
              post_content_warning:
                postMeta?.post_content_warning ?? params.contentWarning ?? '',
              post_is_sensitive: postMeta?.post_is_sensitive ?? 0,
              post_thread_root_id: postMeta?.post_thread_root_id ?? null,
              post_thread_count: postMeta?.post_thread_count ?? 1,
              is_thread_muted: 0,
            };
            const notification = serializeNotification(syntheticRow);
            return pushUserEvent(env, entry.recipientId, {
              type: 'notification:new',
              notification,
              unreadCount: sumUnreadByType(unreadByType),
              unreadByType,
            });
          }),
        );
      }
    }

    if (!hasMoreRows) {
      break;
    }
    if (notifiedCount >= maxRecipients) {
      truncated = true;
      break;
    }
  }

  return { notifiedCount, batchesProcessed, truncated };
}
