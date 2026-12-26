import type { D1Database } from '@cloudflare/workers-types';

export async function getOrderedUserPinnedPostIds(
  db: D1Database,
  userId: string,
): Promise<string[]> {
  const res = await db
    .prepare(
      `SELECT upp.post_id
       FROM user_pinned_posts upp
       JOIN posts p ON p.id = upp.post_id AND p.author_id = upp.user_id
       WHERE upp.user_id = ?
       ORDER BY upp.pin_order ASC, upp.pinned_at DESC`,
    )
    .bind(userId)
    .all<{ post_id: string }>();
  return (res.results ?? []).map((row) => row.post_id);
}
