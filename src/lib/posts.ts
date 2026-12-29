import type {
  D1Database,
  D1PreparedStatement,
} from '@cloudflare/workers-types';
import type { Bindings } from '../types';
import { type BackgroundContext, runInBackground } from './background';
import {
  getUnreadNotificationRecipientsForPosts,
  pushNotificationReadSyncForUsers,
} from './notifications';
import { buildDeletePostsPollsStatements } from './polls';
import {
  buildDeletePostsTagsStatements,
  TOPIC_HEAT_WEIGHTS,
} from './post-tags';
import type { RealtimePushBudget } from './realtime';

/**
 * Default chunk size for multi-post cascade deletion.
 * Kept at 20 so the widest statement (`detached_quotes` with two `IN (...)` clauses)
 * binds at most 40 SQL parameters, well below D1/SQLite's 100-bind safety limit.
 */
export const DELETE_POSTS_CASCADE_CHUNK_SIZE = 20;
export const MAX_DELETE_POSTS_CASCADE_CHUNK_SIZE = 25;

export interface DeletePostsCascadeBatchOptions {
  backgroundCtx?: BackgroundContext;
  chunkSize?: number;
  realtimeBudget?: RealtimePushBudget;
  fallbackToSingleOnError?: boolean;
}

export interface DeletePostsCascadeBatchResult {
  deletedPostIds: string[];
  failedPostIds: string[];
  chunksProcessed: number;
  fallbackSingleCount: number;
}

export function buildDeletePostsCascadeStatements(
  db: D1Database,
  postIds: readonly string[],
  nowIso: string,
): D1PreparedStatement[] {
  const uniqueIds = Array.from(
    new Set(postIds.filter((id) => typeof id === 'string' && id.length > 0)),
  );
  if (uniqueIds.length === 0) {
    return [];
  }

  const placeholders = uniqueIds.map(() => '?').join(', ');

  return [
    ...buildDeletePostsTagsStatements(db, uniqueIds, nowIso),
    ...buildDeletePostsPollsStatements(db, uniqueIds),
    db
      .prepare(`DELETE FROM notifications WHERE post_id IN (${placeholders})`)
      .bind(...uniqueIds),
    db
      .prepare(
        `DELETE FROM user_muted_threads WHERE root_post_id IN (${placeholders})`,
      )
      .bind(...uniqueIds),
    db
      .prepare(
        `DELETE FROM comment_ticket_events WHERE post_id IN (${placeholders})`,
      )
      .bind(...uniqueIds),
    db
      .prepare(
        `DELETE FROM feedback_tickets WHERE post_id IN (${placeholders})`,
      )
      .bind(...uniqueIds),
    db
      .prepare(
        `DELETE FROM comment_mentions WHERE post_id IN (${placeholders})`,
      )
      .bind(...uniqueIds),
    db
      .prepare(
        `DELETE FROM post_edit_history WHERE post_id IN (${placeholders})`,
      )
      .bind(...uniqueIds),
    db
      .prepare(
        `DELETE FROM post_translations WHERE post_id IN (${placeholders})`,
      )
      .bind(...uniqueIds),
    db
      .prepare(`DELETE FROM post_mentions WHERE post_id IN (${placeholders})`)
      .bind(...uniqueIds),
    db
      .prepare(`DELETE FROM post_links WHERE post_id IN (${placeholders})`)
      .bind(...uniqueIds),
    db
      .prepare(
        `DELETE FROM bookmark_collection_items WHERE post_id IN (${placeholders})`,
      )
      .bind(...uniqueIds),
    db
      .prepare(`DELETE FROM post_bookmarks WHERE post_id IN (${placeholders})`)
      .bind(...uniqueIds),
    db
      .prepare(`DELETE FROM post_reposts WHERE post_id IN (${placeholders})`)
      .bind(...uniqueIds),
    db
      .prepare(
        `DELETE FROM detached_quotes
         WHERE quoted_post_id IN (${placeholders})
            OR quoting_post_id IN (${placeholders})`,
      )
      .bind(...uniqueIds, ...uniqueIds),
    db
      .prepare(
        `UPDATE post_metrics
         SET quotes_count = MAX(0, post_metrics.quotes_count - agg.deleted_quotes),
             updated_at = ?
         FROM (
           SELECT quoted_post_id, COUNT(*) AS deleted_quotes
           FROM posts
           WHERE id IN (${placeholders})
             AND quoted_post_id IS NOT NULL
           GROUP BY quoted_post_id
         ) AS agg
         WHERE post_metrics.post_id = agg.quoted_post_id`,
      )
      .bind(nowIso, ...uniqueIds),
    db
      .prepare(`DELETE FROM post_metrics WHERE post_id IN (${placeholders})`)
      .bind(...uniqueIds),
    db
      .prepare(`DELETE FROM post_likes WHERE post_id IN (${placeholders})`)
      .bind(...uniqueIds),
    db
      .prepare(
        `DELETE FROM comment_reply_likes
         WHERE reply_id IN (
           SELECT id FROM comment_replies WHERE post_id IN (${placeholders})
         )`,
      )
      .bind(...uniqueIds),
    db
      .prepare(
        `DELETE FROM comment_likes
         WHERE comment_id IN (
           SELECT id FROM comments WHERE post_id IN (${placeholders})
         )`,
      )
      .bind(...uniqueIds),
    db
      .prepare(`DELETE FROM comment_replies WHERE post_id IN (${placeholders})`)
      .bind(...uniqueIds),
    db
      .prepare(`DELETE FROM comments WHERE post_id IN (${placeholders})`)
      .bind(...uniqueIds),
    db
      .prepare(
        `UPDATE trend_topics
         SET status = 'removed', post_id = NULL, updated_at = ?
         WHERE post_id IN (${placeholders})`,
      )
      .bind(nowIso, ...uniqueIds),
    db
      .prepare(
        `DELETE FROM user_pinned_posts WHERE post_id IN (${placeholders})`,
      )
      .bind(...uniqueIds),
    db
      .prepare(
        `UPDATE user_profiles
         SET pinned_post_id = (
           SELECT upp.post_id
           FROM user_pinned_posts upp
           JOIN posts p ON p.id = upp.post_id AND p.author_id = upp.user_id
           WHERE upp.user_id = user_profiles.user_id
           ORDER BY upp.pin_order ASC, upp.pinned_at DESC
           LIMIT 1
         ),
         updated_at = ?
         WHERE pinned_post_id IN (${placeholders})`,
      )
      .bind(nowIso, ...uniqueIds),
    db
      .prepare(
        `UPDATE users
         SET posts_count = MAX(0, users.posts_count - agg.deleted_posts)
         FROM (
           SELECT author_id, COUNT(*) AS deleted_posts
           FROM posts
           WHERE id IN (${placeholders})
           GROUP BY author_id
         ) AS agg
         WHERE users.id = agg.author_id`,
      )
      .bind(...uniqueIds),
    db
      .prepare(`DELETE FROM posts WHERE id IN (${placeholders})`)
      .bind(...uniqueIds),
  ];
}

export async function deletePostsCascadeBatch(
  env: Pick<Bindings, 'DB' | 'USER_REALTIME'>,
  postIds: readonly string[],
  options?: DeletePostsCascadeBatchOptions,
): Promise<DeletePostsCascadeBatchResult> {
  const uniquePostIds = Array.from(
    new Set(postIds.filter((id) => typeof id === 'string' && id.length > 0)),
  );
  if (uniquePostIds.length === 0) {
    return {
      deletedPostIds: [],
      failedPostIds: [],
      chunksProcessed: 0,
      fallbackSingleCount: 0,
    };
  }

  const chunkSize = Math.max(
    1,
    Math.min(
      MAX_DELETE_POSTS_CASCADE_CHUNK_SIZE,
      Math.floor(options?.chunkSize ?? DELETE_POSTS_CASCADE_CHUNK_SIZE),
    ),
  );
  const fallbackToSingleOnError = options?.fallbackToSingleOnError ?? true;
  const nowIso = new Date().toISOString();

  const affectedRecipients = await getUnreadNotificationRecipientsForPosts(
    env.DB,
    uniquePostIds,
  );

  const deletedPostIds: string[] = [];
  const failedPostIds: string[] = [];
  let chunksProcessed = 0;
  let fallbackSingleCount = 0;

  for (let offset = 0; offset < uniquePostIds.length; offset += chunkSize) {
    const chunk = uniquePostIds.slice(offset, offset + chunkSize);
    chunksProcessed += 1;

    try {
      await env.DB.batch(
        buildDeletePostsCascadeStatements(env.DB, chunk, nowIso),
      );
      deletedPostIds.push(...chunk);
    } catch (chunkErr) {
      if (!fallbackToSingleOnError || chunk.length === 1) {
        throw chunkErr;
      }

      console.error(
        `Batch post cascade delete failed for chunk of ${chunk.length} posts; falling back to single-post isolation:`,
        chunkErr,
      );
      for (const postId of chunk) {
        try {
          await env.DB.batch(
            buildDeletePostsCascadeStatements(env.DB, [postId], nowIso),
          );
          deletedPostIds.push(postId);
          fallbackSingleCount += 1;
        } catch (singleErr) {
          console.error(
            `Fallback single-post cascade delete failed for post ${postId}:`,
            singleErr,
          );
          failedPostIds.push(postId);
        }
      }
    }
  }

  if (deletedPostIds.length > 0 && affectedRecipients.length > 0) {
    const syncTask = () =>
      pushNotificationReadSyncForUsers(env, affectedRecipients, {
        budget: options?.realtimeBudget,
        source:
          uniquePostIds.length > 1
            ? 'post-delete-batch-notification-sync'
            : 'post-delete-notification-sync',
      });
    if (options?.backgroundCtx) {
      runInBackground(
        options.backgroundCtx,
        syncTask,
        uniquePostIds.length > 1
          ? 'post-delete-batch-notification-sync'
          : 'post-delete-notification-sync',
      );
    } else {
      await syncTask();
    }
  }

  return {
    deletedPostIds,
    failedPostIds,
    chunksProcessed,
    fallbackSingleCount,
  };
}

export async function deletePostCascade(
  env: Pick<Bindings, 'DB' | 'USER_REALTIME'>,
  postId: string,
  backgroundCtx?: BackgroundContext,
  options?: { realtimeBudget?: RealtimePushBudget },
): Promise<void> {
  await deletePostsCascadeBatch(env, [postId], {
    backgroundCtx,
    realtimeBudget: options?.realtimeBudget,
    fallbackToSingleOnError: false,
  });
}

export async function deleteCommentCascade(
  env: Pick<Bindings, 'DB' | 'USER_REALTIME'>,
  postId: string,
  commentId: string,
  backgroundCtx?: BackgroundContext,
): Promise<{
  deletedCount: number;
  deletedRepliesCount: number;
  commentsCount: number;
}> {
  const [replyCountRow, recipientRows] = await Promise.all([
    env.DB.prepare(
      'SELECT COUNT(*) AS cnt FROM comment_replies WHERE comment_id = ? AND post_id = ?',
    )
      .bind(commentId, postId)
      .first<{ cnt: number }>(),
    env.DB.prepare(
      `SELECT DISTINCT recipient_id
       FROM notifications
       WHERE post_id = ?
         AND is_read = 0
         AND (
           comment_id = ?
           OR comment_id IN (
             SELECT id FROM comment_replies WHERE comment_id = ? AND post_id = ?
           )
         )`,
    )
      .bind(postId, commentId, commentId, postId)
      .all<{ recipient_id: string }>(),
  ]);

  const affectedRecipients = (recipientRows.results ?? []).map(
    (r) => r.recipient_id,
  );
  const nowIso = new Date().toISOString();

  const batchResults = await env.DB.batch([
    env.DB.prepare(
      `UPDATE posts
       SET comments_count = MAX(
         0,
         comments_count - (
           1 + (SELECT COUNT(*) FROM comment_replies WHERE comment_id = ? AND post_id = ?)
         )
       )
       WHERE id = ?
         AND EXISTS (SELECT 1 FROM comments WHERE id = ? AND post_id = ?)
       RETURNING comments_count`,
    ).bind(commentId, postId, postId, commentId, postId),
    env.DB.prepare(
      `UPDATE topic_stats
       SET heat_score = MAX(
             0,
             heat_score - (
               ? * (
                 1 + (SELECT COUNT(*) FROM comment_replies WHERE comment_id = ? AND post_id = ?)
               )
             )
           ),
           updated_at = ?
       WHERE tag IN (
         SELECT pt.tag
         FROM post_tags pt
         JOIN posts p ON p.id = pt.post_id
         WHERE pt.post_id = ?
           AND p.visibility = 'public'
       )
         AND EXISTS (SELECT 1 FROM comments WHERE id = ? AND post_id = ?)`,
    ).bind(
      TOPIC_HEAT_WEIGHTS.comment,
      commentId,
      postId,
      nowIso,
      postId,
      commentId,
      postId,
    ),
    env.DB.prepare(
      `DELETE FROM comment_mentions
       WHERE target_type = 'reply'
         AND target_id IN (
           SELECT id FROM comment_replies WHERE comment_id = ? AND post_id = ?
         )`,
    ).bind(commentId, postId),
    env.DB.prepare(
      `DELETE FROM comment_mentions
       WHERE target_type = 'comment' AND target_id = ?`,
    ).bind(commentId),
    env.DB.prepare(
      `DELETE FROM comment_reply_likes
       WHERE reply_id IN (
         SELECT id FROM comment_replies WHERE comment_id = ? AND post_id = ?
       )`,
    ).bind(commentId, postId),
    env.DB.prepare('DELETE FROM comment_likes WHERE comment_id = ?').bind(
      commentId,
    ),
    env.DB.prepare(
      'DELETE FROM comment_ticket_events WHERE comment_id = ?',
    ).bind(commentId),
    env.DB.prepare(
      `UPDATE feedback_tickets
       SET last_reply_comment_id = NULL
       WHERE post_id = ? AND last_reply_comment_id = ?`,
    ).bind(postId, commentId),
    env.DB.prepare(
      `DELETE FROM notifications
       WHERE post_id = ?
         AND (
           comment_id = ?
           OR comment_id IN (
             SELECT id FROM comment_replies WHERE comment_id = ? AND post_id = ?
           )
         )`,
    ).bind(postId, commentId, commentId, postId),
    env.DB.prepare(
      'DELETE FROM comment_replies WHERE comment_id = ? AND post_id = ?',
    ).bind(commentId, postId),
    env.DB.prepare('DELETE FROM comments WHERE id = ? AND post_id = ?').bind(
      commentId,
      postId,
    ),
  ]);

  const updatePostRes = batchResults[0];
  const delRepliesRes = batchResults[batchResults.length - 2];
  const delCommentRes = batchResults[batchResults.length - 1];

  const deletedComments = Number(delCommentRes.meta.changes ?? 0);
  const deletedReplies = Number(
    delRepliesRes.meta.changes ?? replyCountRow?.cnt ?? 0,
  );
  const deletedCount =
    deletedComments > 0 ? deletedComments + deletedReplies : 0;

  let commentsCount = Number(
    (updatePostRes.results?.[0] as { comments_count: number } | undefined)
      ?.comments_count ?? -1,
  );
  if (commentsCount < 0) {
    const postRow = await env.DB.prepare(
      'SELECT comments_count FROM posts WHERE id = ? LIMIT 1',
    )
      .bind(postId)
      .first<{ comments_count: number }>();
    commentsCount = Number(postRow?.comments_count ?? 0);
  }

  if (affectedRecipients.length > 0 && deletedCount > 0) {
    if (backgroundCtx) {
      runInBackground(
        backgroundCtx,
        () => pushNotificationReadSyncForUsers(env, affectedRecipients),
        'comment-delete-notification-sync',
      );
    } else {
      await pushNotificationReadSyncForUsers(env, affectedRecipients);
    }
  }

  return {
    deletedCount,
    deletedRepliesCount: deletedComments > 0 ? deletedReplies : 0,
    commentsCount,
  };
}

export async function deleteCommentReplyCascade(
  env: Pick<Bindings, 'DB' | 'USER_REALTIME'>,
  params: {
    postId: string;
    commentId: string;
    replyId: string;
    replyAuthorId: string;
    replyContent: string;
  },
  backgroundCtx?: BackgroundContext,
): Promise<{ deletedCount: number; commentsCount: number }> {
  const { postId, commentId, replyId, replyAuthorId, replyContent } = params;
  const contentPreview = replyContent.slice(0, 160);

  const recipientRows = await env.DB.prepare(
    `SELECT DISTINCT recipient_id
     FROM notifications
     WHERE post_id = ?
       AND is_read = 0
       AND (
         (
           comment_id = ?
           AND actor_id = ?
           AND content_preview = ?
           AND type IN ('comment', 'mention')
         )
         OR (
           comment_id = ?
           AND type = 'like'
         )
       )`,
  )
    .bind(postId, commentId, replyAuthorId, contentPreview, replyId)
    .all<{ recipient_id: string }>();

  const affectedRecipients = (recipientRows.results ?? []).map(
    (r) => r.recipient_id,
  );
  const nowIso = new Date().toISOString();

  const batchResults = await env.DB.batch([
    env.DB.prepare(
      `UPDATE posts
       SET comments_count = MAX(0, comments_count - 1)
       WHERE id = ?
         AND EXISTS (
           SELECT 1 FROM comment_replies
           WHERE id = ? AND comment_id = ? AND post_id = ?
         )
       RETURNING comments_count`,
    ).bind(postId, replyId, commentId, postId),
    env.DB.prepare(
      `UPDATE topic_stats
       SET heat_score = MAX(0, heat_score - ?),
           updated_at = ?
       WHERE tag IN (
         SELECT pt.tag
         FROM post_tags pt
         JOIN posts p ON p.id = pt.post_id
         WHERE pt.post_id = ?
           AND p.visibility = 'public'
       )
         AND EXISTS (
           SELECT 1 FROM comment_replies
           WHERE id = ? AND comment_id = ? AND post_id = ?
         )`,
    ).bind(
      TOPIC_HEAT_WEIGHTS.comment,
      nowIso,
      postId,
      replyId,
      commentId,
      postId,
    ),
    env.DB.prepare(
      `DELETE FROM comment_mentions
       WHERE target_type = 'reply' AND target_id = ?`,
    ).bind(replyId),
    env.DB.prepare('DELETE FROM comment_reply_likes WHERE reply_id = ?').bind(
      replyId,
    ),
    env.DB.prepare(
      `DELETE FROM notifications
       WHERE post_id = ?
         AND (
           (
             comment_id = ?
             AND actor_id = ?
             AND content_preview = ?
             AND type IN ('comment', 'mention')
           )
           OR (
             comment_id = ?
             AND type = 'like'
           )
         )`,
    ).bind(postId, commentId, replyAuthorId, contentPreview, replyId),
    env.DB.prepare(
      'DELETE FROM comment_replies WHERE id = ? AND comment_id = ? AND post_id = ?',
    ).bind(replyId, commentId, postId),
  ]);

  const updatePostRes = batchResults[0];
  const delReplyRes = batchResults[batchResults.length - 1];

  const deletedCount = Number(delReplyRes.meta.changes ?? 0);
  let commentsCount = Number(
    (updatePostRes.results?.[0] as { comments_count: number } | undefined)
      ?.comments_count ?? -1,
  );
  if (commentsCount < 0) {
    const postRow = await env.DB.prepare(
      'SELECT comments_count FROM posts WHERE id = ? LIMIT 1',
    )
      .bind(postId)
      .first<{ comments_count: number }>();
    commentsCount = Number(postRow?.comments_count ?? 0);
  }

  if (affectedRecipients.length > 0 && deletedCount > 0) {
    if (backgroundCtx) {
      runInBackground(
        backgroundCtx,
        () => pushNotificationReadSyncForUsers(env, affectedRecipients),
        'reply-delete-notification-sync',
      );
    } else {
      await pushNotificationReadSyncForUsers(env, affectedRecipients);
    }
  }

  return { deletedCount, commentsCount };
}
