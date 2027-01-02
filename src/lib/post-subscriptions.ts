import type { PostSelfLabel } from '../../shared/display-preferences';
import type { Bindings } from '../types';
import {
  projectProtectedContent,
  resolveNormalizedSelfLabels,
} from './content-protection';
import {
  NOTIFICATION_POST_CONTENT_PREVIEW_SQL,
  type NotificationRow,
  serializeNotification,
} from './notifications';
import {
  createSinglePublishRealtimeBudget,
  pushUserEventWithResult,
  type RealtimePushBudget,
  resolveOnlineUserIds,
} from './realtime';
import {
  buildModerationListGateSelectColumns,
  buildMutedWordContentMatchSql,
  buildNotificationRecipientSafetyFilter,
  type ModerationListGateRow,
  mapModerationListGateRow,
} from './safety';
import {
  buildNotificationWebPushPayload,
  createWebPushFanoutBudget,
  deliverOfflineWebPushBatch,
  isWebPushConfigured,
  type WebPushFanoutBudget,
} from './web-push';

export type PostSubscriptionPolicy = 'everyone' | 'followers' | 'none';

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
  selfLabels?: readonly PostSelfLabel[];
  nowIso?: string;
  nowMs?: number;
  batchSize?: number;
  maxRecipients?: number;
  realtimeBudget?: RealtimePushBudget;
  webPushBudget?: WebPushFanoutBudget;
  webPushFetchImpl?: typeof fetch;
}

export interface FanOutNewPostNotificationsResult {
  notifiedCount: number;
  batchesProcessed: number;
  truncated: boolean;
  realtimePushedCount: number;
  realtimeSkippedOfflineCount: number;
  realtimeSkippedBudgetCount: number;
  realtimeFailedCount: number;
  webPushSentCount?: number;
  webPushExpiredCount?: number;
  webPushFailedCount?: number;
  webPushSkippedBudgetCount?: number;
}

interface FanOutAuthorAndPostRow extends ModerationListGateRow {
  status: string;
  post_subscription_policy: string | null;
  nickname: string;
  avatar_seed: string;
  avatar_url: string;
  bio: string;
  joined_post_id: string | null;
  post_content: string | null;
  post_image_url: string | null;
  post_content_warning: string | null;
  post_self_labels_json?: string | null;
  post_is_sensitive: number | null;
  post_thread_root_id: string | null;
  post_thread_count: number | null;
}

/**
 * Asynchronously fans out `new_post` notifications to eligible subscribers in batches.
 * - Honors author `post_subscription_policy` (`none` short-circuits immediately).
 * - Filters by `user_follows.notify_on_post = 1`, active user status, global `notify_new_post = 1`,
 *   no mutual blocks, no active notification mutes, no matching notification muted words, and
 *   deduplication against existing `(recipient_id, actor_id, 'new_post', post_id)` rows.
 * - Persists `notifications` rows for all eligible subscribers regardless of online status or push budget.
 * - Gates Durable Object real-time pushes by online presence and shared subrequest budget,
 *   skipping offline subscribers and eliminating per-recipient unread aggregation SQL from the hot loop.
 */
export async function fanOutNewPostNotifications(
  env: Pick<
    Bindings,
    | 'DB'
    | 'USER_REALTIME'
    | 'REALTIME_PUSH_BUDGET_SINGLE'
    | 'VAPID_PUBLIC_KEY'
    | 'VAPID_PRIVATE_KEY'
    | 'VAPID_SUBJECT'
    | 'WEB_PUSH_FANOUT_BUDGET'
  >,
  params: FanOutNewPostNotificationsParams,
): Promise<FanOutNewPostNotificationsResult> {
  const { authorId, postId, content } = params;
  if (!authorId || !postId) {
    return {
      notifiedCount: 0,
      batchesProcessed: 0,
      truncated: false,
      realtimePushedCount: 0,
      realtimeSkippedOfflineCount: 0,
      realtimeSkippedBudgetCount: 0,
      realtimeFailedCount: 0,
    };
  }

  const nowIso = params.nowIso ?? new Date().toISOString();
  const parsedNowMs = Date.parse(nowIso);
  const nowMs =
    params.nowMs ?? (Number.isFinite(parsedNowMs) ? parsedNowMs : Date.now());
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

  // Merge author metadata and post metadata into a single D1 round-trip
  const authorAndPostRow = await env.DB.prepare(
    `SELECT u.status,
            COALESCE(u.post_subscription_policy, 'followers') AS post_subscription_policy,
            u.nickname,
            u.avatar_seed,
            COALESCE(up.avatar_url, '') AS avatar_url,
            COALESCE(up.bio, '') AS bio,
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
    .bind(postId, authorId)
    .first<FanOutAuthorAndPostRow>();

  if (authorAndPostRow?.status !== 'active') {
    return {
      notifiedCount: 0,
      batchesProcessed: 0,
      truncated: false,
      realtimePushedCount: 0,
      realtimeSkippedOfflineCount: 0,
      realtimeSkippedBudgetCount: 0,
      realtimeFailedCount: 0,
    };
  }

  const policy = normalizePostSubscriptionPolicy(
    authorAndPostRow.post_subscription_policy,
  );
  if (policy === 'none') {
    return {
      notifiedCount: 0,
      batchesProcessed: 0,
      truncated: false,
      realtimePushedCount: 0,
      realtimeSkippedOfflineCount: 0,
      realtimeSkippedBudgetCount: 0,
      realtimeFailedCount: 0,
    };
  }

  const resolvedSelfLabels = resolveNormalizedSelfLabels(
    authorAndPostRow.post_self_labels_json ?? params.selfLabels,
  );
  const resolvedSelfLabelsJson =
    authorAndPostRow.post_self_labels_json ??
    (resolvedSelfLabels.length > 0 ? JSON.stringify(resolvedSelfLabels) : '[]');
  const contentPreview = projectProtectedContent({
    content,
    contentWarning:
      authorAndPostRow.post_content_warning ?? params.contentWarning ?? '',
    selfLabels: resolvedSelfLabels,
    maxLength: 160,
  }).summaryText.slice(0, 160);

  const realtimeBudget = env.USER_REALTIME
    ? (params.realtimeBudget ??
      createSinglePublishRealtimeBudget(env, 'post-subscription-fanout'))
    : undefined;

  const seenRecipients = new Set<string>();
  const actorModerationListGate = mapModerationListGateRow(authorAndPostRow);
  const recipientSafety = buildNotificationRecipientSafetyFilter(
    'uf.follower_id',
    authorId,
    nowIso,
    actorModerationListGate,
  );
  const recipientSafetySql = recipientSafety.clauses.join('\n         AND ');
  let lastFollowerId = '';
  let notifiedCount = 0;
  let batchesProcessed = 0;
  let truncated = false;
  let realtimePushedCount = 0;
  let realtimeSkippedOfflineCount = 0;
  let realtimeSkippedBudgetCount = 0;
  let realtimeFailedCount = 0;
  let webPushSentCount = 0;
  let webPushExpiredCount = 0;
  let webPushFailedCount = 0;
  let webPushSkippedBudgetCount = 0;

  const webPushEnabled = isWebPushConfigured(env);
  const webPushBudget = webPushEnabled
    ? (params.webPushBudget ?? createWebPushFanoutBudget(env))
    : null;
  const newPostWebPushPayload = webPushEnabled
    ? buildNotificationWebPushPayload({
        id: postId,
        type: 'new_post',
        postId,
        commentId: null,
        contentPreview,
        actor: {
          id: authorId,
          nickname: authorAndPostRow.nickname,
          avatarUrl: authorAndPostRow.avatar_url,
        },
        post: {
          content: authorAndPostRow.post_content ?? content.slice(0, 240),
          contentWarning:
            authorAndPostRow.post_content_warning ??
            params.contentWarning ??
            '',
          ...(resolvedSelfLabels.length > 0
            ? { selfLabels: resolvedSelfLabels }
            : {}),
        },
      })
    : null;

  while (notifiedCount < maxRecipients) {
    const remaining = maxRecipients - notifiedCount;
    const queryLimit = Math.min(batchSize, remaining) + 1;

    const subscriberRes = await env.DB.prepare(
      `SELECT uf.follower_id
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
           JOIN (SELECT ? AS content) nc
           WHERE mw.user_id = uf.follower_id
             AND mw.mute_notifications = 1
             AND INSTR(mw.contexts, '"notifications"') > 0
             AND (mw.expires_at IS NULL OR mw.expires_at > ?)
             AND mw.actor_scope = 'all'
             AND (
               (mw.target IN ('content', 'both') AND ${buildMutedWordContentMatchSql('nc.content')})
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
        authorId,
        authorId,
        lastFollowerId,
        ...recipientSafety.params,
        authorId,
        postId,
        content,
        nowIso,
        postId,
        queryLimit,
      )
      .all<{ follower_id: string }>();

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
    }> = [];
    for (const row of pageRows) {
      if (!row.follower_id || seenRecipients.has(row.follower_id)) continue;
      seenRecipients.add(row.follower_id);
      batchEntries.push({
        recipientId: row.follower_id,
        notificationId: crypto.randomUUID(),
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

      if (env.USER_REALTIME && realtimeBudget) {
        if (realtimeBudget.remaining() <= 0) {
          realtimeBudget.recordSkippedBudget(batchEntries.length);
          realtimeSkippedBudgetCount += batchEntries.length;
        } else {
          const { onlineUserIds, budgetExhausted } = await resolveOnlineUserIds(
            env,
            batchEntries.map((entry) => entry.recipientId),
            {
              budget: realtimeBudget,
              nowMs,
              source: 'post-subscription-fanout',
            },
          );

          if (budgetExhausted) {
            realtimeBudget.recordSkippedBudget(batchEntries.length);
            realtimeSkippedBudgetCount += batchEntries.length;
          } else {
            const onlineEntries = batchEntries.filter((entry) =>
              onlineUserIds.has(entry.recipientId),
            );
            const offlineEntries = batchEntries.filter(
              (entry) => !onlineUserIds.has(entry.recipientId),
            );
            const offlineCount = offlineEntries.length;
            if (offlineCount > 0) {
              realtimeBudget.recordSkippedOffline(offlineCount);
              realtimeSkippedOfflineCount += offlineCount;
            }

            const offlineWebPushRecipientIds = offlineEntries.map(
              (entry) => entry.recipientId,
            );

            if (onlineEntries.length > 0) {
              const entriesToPush: typeof onlineEntries = [];
              for (const entry of onlineEntries) {
                if (realtimeBudget.tryConsume(1)) {
                  entriesToPush.push(entry);
                } else {
                  realtimeBudget.recordSkippedBudget(1);
                  realtimeSkippedBudgetCount += 1;
                }
              }

              if (entriesToPush.length > 0) {
                const pushResults = await Promise.allSettled(
                  entriesToPush.map((entry) => {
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
                      actor_nickname: authorAndPostRow.nickname,
                      actor_avatar_seed: authorAndPostRow.avatar_seed,
                      actor_avatar_url: authorAndPostRow.avatar_url,
                      actor_bio: authorAndPostRow.bio,
                      joined_post_id: authorAndPostRow.joined_post_id ?? postId,
                      post_content:
                        authorAndPostRow.post_content ?? content.slice(0, 240),
                      post_image_url: authorAndPostRow.post_image_url ?? null,
                      post_content_warning:
                        authorAndPostRow.post_content_warning ??
                        params.contentWarning ??
                        '',
                      post_self_labels_json: resolvedSelfLabelsJson,
                      post_is_sensitive:
                        authorAndPostRow.post_is_sensitive ?? 0,
                      post_thread_root_id:
                        authorAndPostRow.post_thread_root_id ?? null,
                      post_thread_count:
                        authorAndPostRow.post_thread_count ?? 1,
                      is_thread_muted: 0,
                    };
                    const notification = serializeNotification(syntheticRow);
                    return pushUserEventWithResult(
                      env,
                      entry.recipientId,
                      {
                        type: 'notification:new',
                        notification,
                        unreadDelta: 1,
                        syncUnread: true,
                      },
                      {
                        budget: realtimeBudget,
                        budgetAlreadyConsumed: true,
                        source: 'post-subscription-fanout',
                      },
                    );
                  }),
                );

                for (let idx = 0; idx < pushResults.length; idx += 1) {
                  const res = pushResults[idx];
                  if (res.status === 'fulfilled' && res.value.ok) {
                    realtimePushedCount += 1;
                    if (res.value.delivered === 0) {
                      offlineWebPushRecipientIds.push(
                        entriesToPush[idx].recipientId,
                      );
                    }
                  } else {
                    realtimeFailedCount += 1;
                  }
                }
              }
            }

            if (
              offlineWebPushRecipientIds.length > 0 &&
              webPushBudget &&
              newPostWebPushPayload
            ) {
              const wpRes = await deliverOfflineWebPushBatch(env, {
                userIds: offlineWebPushRecipientIds,
                alertKey: 'new_post',
                payload: newPostWebPushPayload,
                budget: webPushBudget,
                fetchImpl: params.webPushFetchImpl,
                nowMs,
              });
              webPushSentCount += wpRes.sent;
              webPushExpiredCount += wpRes.expired;
              webPushFailedCount += wpRes.failed;
              webPushSkippedBudgetCount += wpRes.skippedBudget;
            }
          }
        }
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

  if (realtimeSkippedBudgetCount > 0 || realtimeFailedCount > 0) {
    console.warn(
      JSON.stringify({
        event: 'post_subscription_fanout_realtime_degraded',
        postId,
        authorId,
        notifiedCount,
        realtimePushedCount,
        realtimeSkippedOfflineCount,
        realtimeSkippedBudgetCount,
        realtimeFailedCount,
        budget: realtimeBudget?.getStats() ?? null,
      }),
    );
  }

  if (webPushSkippedBudgetCount > 0 || webPushFailedCount > 0) {
    console.warn(
      JSON.stringify({
        event: 'post_subscription_fanout_web_push_degraded',
        postId,
        authorId,
        notifiedCount,
        webPushSentCount,
        webPushExpiredCount,
        webPushFailedCount,
        webPushSkippedBudgetCount,
        webPushBudget: webPushBudget?.getStats() ?? null,
      }),
    );
  }

  return {
    notifiedCount,
    batchesProcessed,
    truncated,
    realtimePushedCount,
    realtimeSkippedOfflineCount,
    realtimeSkippedBudgetCount,
    realtimeFailedCount,
    webPushSentCount,
    webPushExpiredCount,
    webPushFailedCount,
    webPushSkippedBudgetCount,
  };
}
