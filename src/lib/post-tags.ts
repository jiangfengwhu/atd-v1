import type {
  D1Database,
  D1PreparedStatement,
} from '@cloudflare/workers-types';
import type { PostVisibility } from './post-visibility';

export const TOPIC_BASE_HEAT = 10;

export const TOPIC_HEAT_WEIGHTS = {
  like: 3,
  comment: 4,
  view: 1,
  bookmark: 3,
  share: 3,
  repost: 4,
  quote: 5,
} as const;

export interface InsertPostTagsOptions {
  visibility?: PostVisibility;
  authorId?: string;
}

export interface SyncPostTagsOptions {
  previousVisibility?: PostVisibility;
  nextVisibility?: PostVisibility;
  authorId?: string;
}

function isPublicOrUnlistedVisibility(visibility: PostVisibility): boolean {
  return visibility === 'public' || visibility === 'unlisted';
}

export function buildInsertPostTagsStatements(
  db: D1Database,
  postId: string,
  tags: readonly string[],
  createdAt: string,
  options?: InsertPostTagsOptions,
): D1PreparedStatement[] {
  const uniqueTags: string[] = [];
  const seen = new Set<string>();
  for (const rawTag of tags) {
    const tag = rawTag.trim();
    if (!tag || seen.has(tag)) continue;
    seen.add(tag);
    uniqueTags.push(tag);
  }

  const visibility = options?.visibility ?? 'public';
  const isPublic = visibility === 'public';
  const publicUnlistedDelta = isPublicOrUnlistedVisibility(visibility) ? 1 : 0;
  const authorId = options?.authorId?.trim() || '';
  const statements: D1PreparedStatement[] = [];
  for (const tag of uniqueTags) {
    statements.push(
      db
        .prepare(
          `INSERT OR IGNORE INTO post_tags (post_id, tag, post_created_at)
           VALUES (?, ?, ?)`,
        )
        .bind(postId, tag, createdAt),
    );
    if (authorId) {
      statements.push(
        db
          .prepare(
            `INSERT INTO user_tag_stats (
               author_id,
               tag,
               public_unlisted_posts_count,
               total_posts_count,
               last_used_at
             )
             VALUES (?, ?, ?, 1, ?)
             ON CONFLICT(author_id, tag) DO UPDATE SET
               public_unlisted_posts_count = user_tag_stats.public_unlisted_posts_count + excluded.public_unlisted_posts_count,
               total_posts_count = user_tag_stats.total_posts_count + 1,
               last_used_at = MAX(user_tag_stats.last_used_at, excluded.last_used_at)`,
          )
          .bind(authorId, tag, publicUnlistedDelta, createdAt),
      );
    } else {
      statements.push(
        db
          .prepare(
            `INSERT INTO user_tag_stats (
               author_id,
               tag,
               public_unlisted_posts_count,
               total_posts_count,
               last_used_at
             )
             SELECT p.author_id, ?, ?, 1, ?
             FROM posts p
             WHERE p.id = ?
             ON CONFLICT(author_id, tag) DO UPDATE SET
               public_unlisted_posts_count = user_tag_stats.public_unlisted_posts_count + excluded.public_unlisted_posts_count,
               total_posts_count = user_tag_stats.total_posts_count + 1,
               last_used_at = MAX(user_tag_stats.last_used_at, excluded.last_used_at)`,
          )
          .bind(tag, publicUnlistedDelta, createdAt, postId),
      );
    }
    if (isPublic) {
      statements.push(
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
       WHERE tag IN (
         SELECT pt.tag
         FROM post_tags pt
         JOIN posts p ON p.id = pt.post_id
         WHERE pt.post_id = ?
           AND p.visibility = 'public'
       )`,
    )
    .bind(heatDelta, updatedAt, postId);
}

/**
 * Returns statements that atomically subtract deleted posts' counts from topic_stats
 * (public posts only, with heat_score) and user_tag_stats (all visibilities, tracking
 * public_unlisted_posts_count and total_posts_count per author+tag), prune zero-post rows,
 * and remove post_tags rows.
 * Must be placed BEFORE deleting from posts / post_metrics in the same D1 batch.
 */
export function buildDeletePostsTagsStatements(
  db: D1Database,
  postIds: readonly string[],
  updatedAt: string,
): D1PreparedStatement[] {
  const uniqueIds = Array.from(
    new Set(postIds.filter((id) => typeof id === 'string' && id.length > 0)),
  );
  if (uniqueIds.length === 0) {
    return [];
  }

  const placeholders = uniqueIds.map(() => '?').join(', ');

  return [
    db
      .prepare(
        `UPDATE topic_stats
         SET posts_count = MAX(0, topic_stats.posts_count - agg.deleted_count),
             heat_score = CASE
               WHEN topic_stats.posts_count <= agg.deleted_count THEN 0
               ELSE MAX(0, topic_stats.heat_score - agg.deleted_heat)
             END,
             updated_at = ?
         FROM (
           SELECT
             pt.tag AS tag,
             COUNT(*) AS deleted_count,
             SUM(
               ${TOPIC_BASE_HEAT}
               + COALESCE(p.likes_count, 0) * ${TOPIC_HEAT_WEIGHTS.like}
               + COALESCE(p.comments_count, 0) * ${TOPIC_HEAT_WEIGHTS.comment}
               + COALESCE(pm.views_count, 0) * ${TOPIC_HEAT_WEIGHTS.view}
               + COALESCE(pm.bookmarks_count, 0) * ${TOPIC_HEAT_WEIGHTS.bookmark}
               + COALESCE(pm.shares_count, 0) * ${TOPIC_HEAT_WEIGHTS.share}
               + COALESCE(pm.reposts_count, 0) * ${TOPIC_HEAT_WEIGHTS.repost}
               + COALESCE(pm.quotes_count, 0) * ${TOPIC_HEAT_WEIGHTS.quote}
             ) AS deleted_heat
           FROM post_tags pt
           JOIN posts p ON p.id = pt.post_id
           LEFT JOIN post_metrics pm ON pm.post_id = p.id
           WHERE pt.post_id IN (${placeholders})
             AND p.visibility = 'public'
           GROUP BY pt.tag
         ) AS agg
         WHERE topic_stats.tag = agg.tag`,
      )
      .bind(updatedAt, ...uniqueIds),
    db
      .prepare(
        `DELETE FROM topic_stats
         WHERE posts_count <= 0
           AND tag IN (
             SELECT pt.tag
             FROM post_tags pt
             JOIN posts p ON p.id = pt.post_id
             WHERE pt.post_id IN (${placeholders})
               AND p.visibility = 'public'
           )`,
      )
      .bind(...uniqueIds),
    db
      .prepare(
        `UPDATE user_tag_stats
         SET public_unlisted_posts_count = MAX(0, user_tag_stats.public_unlisted_posts_count - agg.deleted_public_unlisted_count),
             total_posts_count = MAX(0, user_tag_stats.total_posts_count - agg.deleted_total_count)
         FROM (
           SELECT
             p.author_id AS author_id,
             pt.tag AS tag,
             SUM(CASE WHEN p.visibility IN ('public', 'unlisted') THEN 1 ELSE 0 END) AS deleted_public_unlisted_count,
             COUNT(*) AS deleted_total_count
           FROM post_tags pt
           JOIN posts p ON p.id = pt.post_id
           WHERE pt.post_id IN (${placeholders})
           GROUP BY p.author_id, pt.tag
         ) AS agg
         WHERE user_tag_stats.author_id = agg.author_id
           AND user_tag_stats.tag = agg.tag`,
      )
      .bind(...uniqueIds),
    db
      .prepare(
        `DELETE FROM user_tag_stats
         WHERE total_posts_count <= 0
           AND (author_id, tag) IN (
             SELECT p.author_id, pt.tag
             FROM post_tags pt
             JOIN posts p ON p.id = pt.post_id
             WHERE pt.post_id IN (${placeholders})
           )`,
      )
      .bind(...uniqueIds),
    db
      .prepare(`DELETE FROM post_tags WHERE post_id IN (${placeholders})`)
      .bind(...uniqueIds),
  ];
}

const POST_HEAT_SUBQUERY_SQL = `(
  SELECT
    ${TOPIC_BASE_HEAT}
    + COALESCE(p.likes_count, 0) * ${TOPIC_HEAT_WEIGHTS.like}
    + COALESCE(p.comments_count, 0) * ${TOPIC_HEAT_WEIGHTS.comment}
    + COALESCE(pm.views_count, 0) * ${TOPIC_HEAT_WEIGHTS.view}
    + COALESCE(pm.bookmarks_count, 0) * ${TOPIC_HEAT_WEIGHTS.bookmark}
    + COALESCE(pm.shares_count, 0) * ${TOPIC_HEAT_WEIGHTS.share}
    + COALESCE(pm.reposts_count, 0) * ${TOPIC_HEAT_WEIGHTS.repost}
    + COALESCE(pm.quotes_count, 0) * ${TOPIC_HEAT_WEIGHTS.quote}
  FROM posts p
  LEFT JOIN post_metrics pm ON pm.post_id = p.id
  WHERE p.id = ?
)`;

/**
 * Returns statements that differentially sync post_tags and topic_stats when a post's
 * tags or visibility are edited:
 * - post_tags is always synced to match nextTags (preserving postCreatedAt).
 * - topic_stats is only incremented/decremented for public posts (handling transitions
 *   between public and non-public visibility accurately).
 */
export function buildSyncPostTagsStatements(
  db: D1Database,
  postId: string,
  existingTags: readonly string[],
  nextTags: readonly string[],
  postCreatedAt: string,
  updatedAt: string,
  options?: SyncPostTagsOptions,
): D1PreparedStatement[] {
  const normalize = (list: readonly string[]): string[] => {
    const out: string[] = [];
    const seen = new Set<string>();
    for (const raw of list) {
      const t = raw.trim();
      if (!t || seen.has(t)) continue;
      seen.add(t);
      out.push(t);
    }
    return out;
  };

  const prevList = normalize(existingTags);
  const nextList = normalize(nextTags);
  const prevSet = new Set(prevList);
  const nextSet = new Set(nextList);

  const removedTags = prevList.filter((t) => !nextSet.has(t));
  const addedTags = nextList.filter((t) => !prevSet.has(t));
  const retainedTags = prevList.filter((t) => nextSet.has(t));

  const prevVisibility = options?.previousVisibility ?? 'public';
  const nextVisibility = options?.nextVisibility ?? 'public';
  const wasPublic = prevVisibility === 'public';
  const isPublic = nextVisibility === 'public';
  const wasPublicOrUnlisted = isPublicOrUnlistedVisibility(prevVisibility);
  const isPublicOrUnlisted = isPublicOrUnlistedVisibility(nextVisibility);
  const authorId = options?.authorId?.trim() || '';

  const statsRemovedTags = wasPublic ? (isPublic ? removedTags : prevList) : [];
  const statsAddedTags = isPublic ? (wasPublic ? addedTags : nextList) : [];

  const statements: D1PreparedStatement[] = [];

  for (const tag of statsRemovedTags) {
    statements.push(
      db
        .prepare(
          `UPDATE topic_stats
           SET posts_count = MAX(0, posts_count - 1),
               heat_score = CASE
                 WHEN posts_count <= 1 THEN 0
                 ELSE MAX(0, heat_score - COALESCE(${POST_HEAT_SUBQUERY_SQL}, 0))
               END,
               updated_at = ?
           WHERE tag = ?
             AND EXISTS (SELECT 1 FROM post_tags WHERE post_id = ? AND tag = ?)`,
        )
        .bind(postId, updatedAt, tag, postId, tag),
      db
        .prepare(
          `DELETE FROM topic_stats
           WHERE tag = ? AND posts_count <= 0`,
        )
        .bind(tag),
    );
  }

  const removedPublicUnlistedDelta = wasPublicOrUnlisted ? 1 : 0;
  for (const tag of removedTags) {
    if (authorId) {
      statements.push(
        db
          .prepare(
            `UPDATE user_tag_stats
             SET public_unlisted_posts_count = MAX(0, public_unlisted_posts_count - ?),
                 total_posts_count = MAX(0, total_posts_count - 1)
             WHERE author_id = ?
               AND tag = ?
               AND EXISTS (SELECT 1 FROM post_tags WHERE post_id = ? AND tag = ?)`,
          )
          .bind(removedPublicUnlistedDelta, authorId, tag, postId, tag),
        db
          .prepare(
            `DELETE FROM user_tag_stats
             WHERE author_id = ? AND tag = ? AND total_posts_count <= 0`,
          )
          .bind(authorId, tag),
      );
    } else {
      statements.push(
        db
          .prepare(
            `UPDATE user_tag_stats
             SET public_unlisted_posts_count = MAX(0, public_unlisted_posts_count - ?),
                 total_posts_count = MAX(0, total_posts_count - 1)
             WHERE author_id = (SELECT author_id FROM posts WHERE id = ?)
               AND tag = ?
               AND EXISTS (SELECT 1 FROM post_tags WHERE post_id = ? AND tag = ?)`,
          )
          .bind(removedPublicUnlistedDelta, postId, tag, postId, tag),
        db
          .prepare(
            `DELETE FROM user_tag_stats
             WHERE author_id = (SELECT author_id FROM posts WHERE id = ?)
               AND tag = ?
               AND total_posts_count <= 0`,
          )
          .bind(postId, tag),
      );
    }
  }

  if (wasPublicOrUnlisted !== isPublicOrUnlisted) {
    for (const tag of retainedTags) {
      const updateExpr = isPublicOrUnlisted
        ? 'MIN(total_posts_count, public_unlisted_posts_count + 1)'
        : 'MAX(0, public_unlisted_posts_count - 1)';
      if (authorId) {
        statements.push(
          db
            .prepare(
              `UPDATE user_tag_stats
               SET public_unlisted_posts_count = ${updateExpr}
               WHERE author_id = ?
                 AND tag = ?
                 AND EXISTS (SELECT 1 FROM post_tags WHERE post_id = ? AND tag = ?)`,
            )
            .bind(authorId, tag, postId, tag),
        );
      } else {
        statements.push(
          db
            .prepare(
              `UPDATE user_tag_stats
               SET public_unlisted_posts_count = ${updateExpr}
               WHERE author_id = (SELECT author_id FROM posts WHERE id = ?)
                 AND tag = ?
                 AND EXISTS (SELECT 1 FROM post_tags WHERE post_id = ? AND tag = ?)`,
            )
            .bind(postId, tag, postId, tag),
        );
      }
    }
  }

  for (const tag of removedTags) {
    statements.push(
      db
        .prepare('DELETE FROM post_tags WHERE post_id = ? AND tag = ?')
        .bind(postId, tag),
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
    );
  }

  const addedPublicUnlistedDelta = isPublicOrUnlisted ? 1 : 0;
  for (const tag of addedTags) {
    if (authorId) {
      statements.push(
        db
          .prepare(
            `INSERT INTO user_tag_stats (
               author_id,
               tag,
               public_unlisted_posts_count,
               total_posts_count,
               last_used_at
             )
             VALUES (?, ?, ?, 1, ?)
             ON CONFLICT(author_id, tag) DO UPDATE SET
               public_unlisted_posts_count = user_tag_stats.public_unlisted_posts_count + excluded.public_unlisted_posts_count,
               total_posts_count = user_tag_stats.total_posts_count + 1,
               last_used_at = MAX(user_tag_stats.last_used_at, excluded.last_used_at)`,
          )
          .bind(authorId, tag, addedPublicUnlistedDelta, postCreatedAt),
      );
    } else {
      statements.push(
        db
          .prepare(
            `INSERT INTO user_tag_stats (
               author_id,
               tag,
               public_unlisted_posts_count,
               total_posts_count,
               last_used_at
             )
             SELECT p.author_id, ?, ?, 1, ?
             FROM posts p
             WHERE p.id = ?
             ON CONFLICT(author_id, tag) DO UPDATE SET
               public_unlisted_posts_count = user_tag_stats.public_unlisted_posts_count + excluded.public_unlisted_posts_count,
               total_posts_count = user_tag_stats.total_posts_count + 1,
               last_used_at = MAX(user_tag_stats.last_used_at, excluded.last_used_at)`,
          )
          .bind(tag, addedPublicUnlistedDelta, postCreatedAt, postId),
      );
    }
  }

  for (const tag of statsAddedTags) {
    if (!wasPublic) {
      statements.push(
        db
          .prepare(
            `INSERT INTO topic_stats (tag, posts_count, heat_score, updated_at)
             VALUES (?, 1, COALESCE(${POST_HEAT_SUBQUERY_SQL}, ?), ?)
             ON CONFLICT(tag) DO UPDATE SET
               posts_count = topic_stats.posts_count + 1,
               heat_score = topic_stats.heat_score + excluded.heat_score,
               updated_at = excluded.updated_at`,
          )
          .bind(tag, postId, TOPIC_BASE_HEAT, updatedAt),
      );
    } else {
      statements.push(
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
  }

  return statements;
}
