import type {
  D1Database,
  D1PreparedStatement,
} from '@cloudflare/workers-types';

export const TOPIC_BASE_HEAT = 10;

export const TOPIC_HEAT_WEIGHTS = {
  like: 3,
  comment: 4,
  view: 1,
  bookmark: 3,
  share: 3,
} as const;

export function buildInsertPostTagsStatements(
  db: D1Database,
  postId: string,
  tags: readonly string[],
  createdAt: string,
): D1PreparedStatement[] {
  const uniqueTags: string[] = [];
  const seen = new Set<string>();
  for (const rawTag of tags) {
    const tag = rawTag.trim();
    if (!tag || seen.has(tag)) continue;
    seen.add(tag);
    uniqueTags.push(tag);
  }

  const statements: D1PreparedStatement[] = [];
  for (const tag of uniqueTags) {
    statements.push(
      db
        .prepare(
          `INSERT OR IGNORE INTO post_tags (post_id, tag, post_created_at)
           VALUES (?, ?, ?)`,
        )
        .bind(postId, tag, createdAt),
      db
        .prepare(
          `INSERT INTO topic_stats (tag, posts_count, heat_score, updated_at)
           VALUES (?, 1, ?, ?)
           ON CONFLICT(tag) DO UPDATE SET
             posts_count = topic_stats.posts_count + 1,
             heat_score = topic_stats.heat_score + excluded.heat_score,
             updated_at = excluded.updated_at`,
        )
        .bind(tag, TOPIC_BASE_HEAT, createdAt),
    );
  }
  return statements;
}

export function buildTopicHeatDeltaStatement(
  db: D1Database,
  postId: string,
  heatDelta: number,
  updatedAt: string,
): D1PreparedStatement {
  return db
    .prepare(
      `UPDATE topic_stats
       SET heat_score = MAX(0, heat_score + ?),
           updated_at = ?
       WHERE tag IN (SELECT tag FROM post_tags WHERE post_id = ?)`,
    )
    .bind(heatDelta, updatedAt, postId);
}

/**
 * Returns statements that atomically subtract a deleted post's count and heat_score
 * contribution from topic_stats, prune zero-post rows, and remove post_tags rows.
 * Must be placed BEFORE deleting from posts / post_metrics in the same D1 batch.
 */
export function buildDeletePostTagsStatements(
  db: D1Database,
  postId: string,
  updatedAt: string,
): D1PreparedStatement[] {
  return [
    db
      .prepare(
        `UPDATE topic_stats
         SET posts_count = MAX(0, posts_count - 1),
             heat_score = CASE
               WHEN posts_count <= 1 THEN 0
               ELSE MAX(
                 0,
                 heat_score - COALESCE(
                   (
                     SELECT
                       ${TOPIC_BASE_HEAT}
                       + COALESCE(p.likes_count, 0) * ${TOPIC_HEAT_WEIGHTS.like}
                       + COALESCE(p.comments_count, 0) * ${TOPIC_HEAT_WEIGHTS.comment}
                       + COALESCE(pm.views_count, 0) * ${TOPIC_HEAT_WEIGHTS.view}
                       + COALESCE(pm.bookmarks_count, 0) * ${TOPIC_HEAT_WEIGHTS.bookmark}
                       + COALESCE(pm.shares_count, 0) * ${TOPIC_HEAT_WEIGHTS.share}
                     FROM posts p
                     LEFT JOIN post_metrics pm ON pm.post_id = p.id
                     WHERE p.id = ?
                   ),
                   0
                 )
               )
             END,
             updated_at = ?
         WHERE tag IN (SELECT tag FROM post_tags WHERE post_id = ?)`,
      )
      .bind(postId, updatedAt, postId),
    db
      .prepare(
        `DELETE FROM topic_stats
         WHERE posts_count <= 0
           AND tag IN (SELECT tag FROM post_tags WHERE post_id = ?)`,
      )
      .bind(postId),
    db.prepare('DELETE FROM post_tags WHERE post_id = ?').bind(postId),
  ];
}

/**
 * Returns statements that differentially sync post_tags and topic_stats when a post's
 * tags are edited:
 * - Newly added tags are inserted into post_tags (preserving postCreatedAt) and
 *   increment topic_stats.posts_count (+1) and heat_score (+TOPIC_BASE_HEAT).
 * - Removed tags decrement topic_stats.posts_count (-1) and subtract this post's
 *   current heat contribution (clamped to >= 0), prune zero-post topic_stats rows,
 *   and delete the removed post_tags rows.
 */
export function buildSyncPostTagsStatements(
  db: D1Database,
  postId: string,
  existingTags: readonly string[],
  nextTags: readonly string[],
  postCreatedAt: string,
  updatedAt: string,
): D1PreparedStatement[] {
  const existingSet = new Set(
    existingTags.map((t) => t.trim()).filter(Boolean),
  );
  const nextUnique: string[] = [];
  const nextSet = new Set<string>();
  for (const raw of nextTags) {
    const tag = raw.trim();
    if (!tag || nextSet.has(tag)) continue;
    nextSet.add(tag);
    nextUnique.push(tag);
  }

  const addedTags = nextUnique.filter((t) => !existingSet.has(t));
  const removedTags = Array.from(existingSet).filter((t) => !nextSet.has(t));

  const statements: D1PreparedStatement[] = [];

  if (removedTags.length > 0) {
    const placeholders = removedTags.map(() => '?').join(', ');
    statements.push(
      db
        .prepare(
          `UPDATE topic_stats
           SET posts_count = MAX(0, posts_count - 1),
               heat_score = CASE
                 WHEN posts_count <= 1 THEN 0
                 ELSE MAX(
                   0,
                   heat_score - COALESCE(
                     (
                       SELECT
                         ${TOPIC_BASE_HEAT}
                         + COALESCE(p.likes_count, 0) * ${TOPIC_HEAT_WEIGHTS.like}
                         + COALESCE(p.comments_count, 0) * ${TOPIC_HEAT_WEIGHTS.comment}
                         + COALESCE(pm.views_count, 0) * ${TOPIC_HEAT_WEIGHTS.view}
                         + COALESCE(pm.bookmarks_count, 0) * ${TOPIC_HEAT_WEIGHTS.bookmark}
                         + COALESCE(pm.shares_count, 0) * ${TOPIC_HEAT_WEIGHTS.share}
                       FROM posts p
                       LEFT JOIN post_metrics pm ON pm.post_id = p.id
                       WHERE p.id = ?
                     ),
                     0
                   )
                 )
               END,
               updated_at = ?
           WHERE tag IN (${placeholders})
             AND tag IN (SELECT tag FROM post_tags WHERE post_id = ?)`,
        )
        .bind(postId, updatedAt, ...removedTags, postId),
      db
        .prepare(
          `DELETE FROM topic_stats
           WHERE posts_count <= 0
             AND tag IN (${placeholders})`,
        )
        .bind(...removedTags),
      db
        .prepare(
          `DELETE FROM post_tags
           WHERE post_id = ?
             AND tag IN (${placeholders})`,
        )
        .bind(postId, ...removedTags),
    );
  }

  for (const tag of addedTags) {
    statements.push(
      db
        .prepare(
          `INSERT OR IGNORE INTO post_tags (post_id, tag, post_created_at)
           VALUES (?, ?, ?)`,
        )
        .bind(postId, tag, postCreatedAt),
      db
        .prepare(
          `INSERT INTO topic_stats (tag, posts_count, heat_score, updated_at)
           VALUES (?, 1, ?, ?)
           ON CONFLICT(tag) DO UPDATE SET
             posts_count = topic_stats.posts_count + 1,
             heat_score = topic_stats.heat_score + excluded.heat_score,
             updated_at = excluded.updated_at`,
        )
        .bind(tag, TOPIC_BASE_HEAT, updatedAt),
    );
  }

  return statements;
}
