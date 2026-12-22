import type { Bindings } from '../types';
import { type BackgroundContext, runInBackground } from './background';
import {
  getUnreadNotificationRecipientsForPost,
  pushNotificationReadSyncForUsers,
} from './notifications';
import { buildDeletePostTagsStatements } from './post-tags';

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
    env.DB.prepare('DELETE FROM notifications WHERE post_id = ?').bind(postId),
    env.DB.prepare('DELETE FROM comment_ticket_events WHERE post_id = ?').bind(
      postId,
    ),
    env.DB.prepare('DELETE FROM feedback_tickets WHERE post_id = ?').bind(
      postId,
    ),
    env.DB.prepare('DELETE FROM comment_mentions WHERE post_id = ?').bind(
      postId,
    ),
    env.DB.prepare('DELETE FROM post_mentions WHERE post_id = ?').bind(postId),
    env.DB.prepare('DELETE FROM post_bookmarks WHERE post_id = ?').bind(postId),
    env.DB.prepare('DELETE FROM post_reposts WHERE post_id = ?').bind(postId),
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
