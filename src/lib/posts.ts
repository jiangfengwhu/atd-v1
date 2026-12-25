import type { Bindings } from '../types';
import { type BackgroundContext, runInBackground } from './background';
import {
  getUnreadNotificationRecipientsForPost,
  pushNotificationReadSyncForUsers,
} from './notifications';
import { buildDeletePostPollStatements } from './polls';
import { buildDeletePostTagsStatements, TOPIC_HEAT_WEIGHTS } from './post-tags';

export async function deletePostCascade(
  env: Pick<Bindings, 'DB' | 'USER_REALTIME'>,
  postId: string,
  backgroundCtx?: BackgroundContext,
): Promise<void> {
  const affectedRecipients = await getUnreadNotificationRecipientsForPost(
    env.DB,
    postId,
  );
  const nowIso = new Date().toISOString();

  await env.DB.batch([
    ...buildDeletePostTagsStatements(env.DB, postId, nowIso),
    ...buildDeletePostPollStatements(env.DB, postId),
    env.DB.prepare('DELETE FROM notifications WHERE post_id = ?').bind(postId),
    env.DB.prepare(
      'DELETE FROM user_muted_threads WHERE root_post_id = ?',
    ).bind(postId),
    env.DB.prepare('DELETE FROM comment_ticket_events WHERE post_id = ?').bind(
      postId,
    ),
    env.DB.prepare('DELETE FROM feedback_tickets WHERE post_id = ?').bind(
      postId,
    ),
    env.DB.prepare('DELETE FROM comment_mentions WHERE post_id = ?').bind(
      postId,
    ),
    env.DB.prepare('DELETE FROM post_edit_history WHERE post_id = ?').bind(
      postId,
    ),
    env.DB.prepare('DELETE FROM post_mentions WHERE post_id = ?').bind(postId),
    env.DB.prepare(
      'DELETE FROM bookmark_collection_items WHERE post_id = ?',
    ).bind(postId),
    env.DB.prepare('DELETE FROM post_bookmarks WHERE post_id = ?').bind(postId),
    env.DB.prepare('DELETE FROM post_reposts WHERE post_id = ?').bind(postId),
    env.DB.prepare(
      'DELETE FROM detached_quotes WHERE quoted_post_id = ? OR quoting_post_id = ?',
    ).bind(postId, postId),
    env.DB.prepare(
      `UPDATE post_metrics
       SET quotes_count = MAX(0, quotes_count - 1), updated_at = ?
       WHERE post_id = (
         SELECT quoted_post_id FROM posts
         WHERE id = ? AND quoted_post_id IS NOT NULL
       )`,
    ).bind(nowIso, postId),
    env.DB.prepare('DELETE FROM post_metrics WHERE post_id = ?').bind(postId),
    env.DB.prepare('DELETE FROM post_likes WHERE post_id = ?').bind(postId),
    env.DB.prepare('DELETE FROM comment_replies WHERE post_id = ?').bind(
      postId,
    ),
    env.DB.prepare('DELETE FROM comments WHERE post_id = ?').bind(postId),
    env.DB.prepare(
      `UPDATE trend_topics
       SET status = 'removed', post_id = NULL, updated_at = ?
       WHERE post_id = ?`,
    ).bind(nowIso, postId),
    env.DB.prepare('DELETE FROM user_pinned_posts WHERE post_id = ?').bind(
      postId,
    ),
    env.DB.prepare(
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
       WHERE pinned_post_id = ?`,
    ).bind(nowIso, postId),
    env.DB.prepare(
      `UPDATE users
       SET posts_count = MAX(0, posts_count - 1)
       WHERE id = (SELECT author_id FROM posts WHERE id = ?)`,
    ).bind(postId),
    env.DB.prepare('DELETE FROM posts WHERE id = ?').bind(postId),
  ]);

  if (affectedRecipients.length > 0) {
    if (backgroundCtx) {
      runInBackground(
        backgroundCtx,
        () => pushNotificationReadSyncForUsers(env, affectedRecipients),
        'post-delete-notification-sync',
      );
    } else {
      await pushNotificationReadSyncForUsers(env, affectedRecipients);
    }
  }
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
       WHERE post_id = ? AND comment_id = ? AND is_read = 0`,
    )
      .bind(postId, commentId)
      .all<{ recipient_id: string }>(),
  ]);

  const affectedRecipients = (recipientRows.results ?? []).map(
    (r) => r.recipient_id,
  );
  const nowIso = new Date().toISOString();

  const [updatePostRes, , , , , , , delRepliesRes, delCommentRes] =
    await env.DB.batch([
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
        'DELETE FROM comment_ticket_events WHERE comment_id = ?',
      ).bind(commentId),
      env.DB.prepare(
        `UPDATE feedback_tickets
         SET last_reply_comment_id = NULL
         WHERE post_id = ? AND last_reply_comment_id = ?`,
      ).bind(postId, commentId),
      env.DB.prepare(
        'DELETE FROM notifications WHERE post_id = ? AND comment_id = ?',
      ).bind(postId, commentId),
      env.DB.prepare(
        'DELETE FROM comment_replies WHERE comment_id = ? AND post_id = ?',
      ).bind(commentId, postId),
      env.DB.prepare('DELETE FROM comments WHERE id = ? AND post_id = ?').bind(
        commentId,
        postId,
      ),
    ]);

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
       AND comment_id = ?
       AND actor_id = ?
       AND content_preview = ?
       AND type IN ('comment', 'mention')
       AND is_read = 0`,
  )
    .bind(postId, commentId, replyAuthorId, contentPreview)
    .all<{ recipient_id: string }>();

  const affectedRecipients = (recipientRows.results ?? []).map(
    (r) => r.recipient_id,
  );
  const nowIso = new Date().toISOString();

  const [updatePostRes, , , , delReplyRes] = await env.DB.batch([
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
    env.DB.prepare(
      `DELETE FROM notifications
       WHERE post_id = ?
         AND comment_id = ?
         AND actor_id = ?
         AND content_preview = ?
         AND type IN ('comment', 'mention')`,
    ).bind(postId, commentId, replyAuthorId, contentPreview),
    env.DB.prepare(
      'DELETE FROM comment_replies WHERE id = ? AND comment_id = ? AND post_id = ?',
    ).bind(replyId, commentId, postId),
  ]);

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
