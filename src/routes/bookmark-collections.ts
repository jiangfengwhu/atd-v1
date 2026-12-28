import type {
  D1Database,
  D1PreparedStatement,
} from '@cloudflare/workers-types';
import { Hono } from 'hono';
import {
  buildTopicHeatDeltaStatement,
  TOPIC_HEAT_WEIGHTS,
} from '../lib/post-tags';
import {
  canViewPostVisibility,
  normalizePostVisibility,
} from '../lib/post-visibility';
import { buildBidirectionalBlockFilter } from '../lib/safety';
import type { AppEnv } from '../types';
import { getSessionModerationListGate, getSessionUser } from './auth';

export const MAX_COLLECTIONS_PER_USER = 20;
export const MIN_COLLECTION_NAME_LENGTH = 1;
export const MAX_COLLECTION_NAME_LENGTH = 30;
export const MAX_COLLECTION_DESCRIPTION_LENGTH = 120;

const PRIVATE_CACHE_CONTROL = 'private, no-store';

const VALID_COLLECTION_ITEMS_FROM_SQL = `FROM bookmark_collection_items bci
  JOIN post_bookmarks pb ON pb.post_id = bci.post_id AND pb.user_id = bci.user_id
  JOIN posts p ON p.id = bci.post_id`;

const COLLECTION_ITEMS_COUNT_SUBQUERY = `(
  SELECT COUNT(*)
  ${VALID_COLLECTION_ITEMS_FROM_SQL}
  WHERE bci.collection_id = bc.id
) AS items_count`;

const COLLECTION_BASE_SELECT_COLUMNS = `bc.id, bc.owner_id, bc.name, bc.description, bc.created_at, bc.updated_at,
  ${COLLECTION_ITEMS_COUNT_SUBQUERY}`;

interface BookmarkCollectionRow {
  id: string;
  owner_id: string;
  name: string;
  description: string;
  created_at: string;
  updated_at: string;
  items_count?: number;
  has_post?: number;
}

function charLength(value: string): number {
  return Array.from(value).length;
}

function validateCollectionName(
  raw: unknown,
): { ok: true; value: string } | { ok: false; error: string } {
  if (typeof raw !== 'string') {
    return { ok: false, error: '收藏夹名称不能为空' };
  }
  const trimmed = raw.trim();
  const len = charLength(trimmed);
  if (len < MIN_COLLECTION_NAME_LENGTH || len > MAX_COLLECTION_NAME_LENGTH) {
    return {
      ok: false,
      error: `收藏夹名称长度需在 ${MIN_COLLECTION_NAME_LENGTH} 到 ${MAX_COLLECTION_NAME_LENGTH} 个字符之间`,
    };
  }
  return { ok: true, value: trimmed };
}

function validateCollectionDescription(
  raw: unknown,
): { ok: true; value: string } | { ok: false; error: string } {
  if (raw === undefined || raw === null) {
    return { ok: true, value: '' };
  }
  if (typeof raw !== 'string') {
    return { ok: false, error: '收藏夹简介格式无效' };
  }
  const trimmed = raw.trim();
  if (charLength(trimmed) > MAX_COLLECTION_DESCRIPTION_LENGTH) {
    return {
      ok: false,
      error: `收藏夹简介不能超过 ${MAX_COLLECTION_DESCRIPTION_LENGTH} 个字符`,
    };
  }
  return { ok: true, value: trimmed };
}

function serializeCollection(row: BookmarkCollectionRow) {
  const base = {
    id: row.id,
    ownerId: row.owner_id,
    name: row.name,
    description: row.description ?? '',
    itemsCount: Number(row.items_count ?? 0),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
  if (row.has_post !== undefined) {
    return {
      ...base,
      hasPost: Boolean(row.has_post),
    };
  }
  return base;
}

function buildUserCollectionsStatement(
  db: D1Database,
  ownerId: string,
  postId?: string,
): D1PreparedStatement {
  if (postId) {
    return db
      .prepare(
        `SELECT ${COLLECTION_BASE_SELECT_COLUMNS},
                CASE WHEN EXISTS (
                  SELECT 1 FROM bookmark_collection_items bci2
                  WHERE bci2.collection_id = bc.id AND bci2.post_id = ? AND bci2.user_id = ?
                ) THEN 1 ELSE 0 END AS has_post
         FROM bookmark_collections bc
         WHERE bc.owner_id = ?
         ORDER BY bc.updated_at DESC, bc.created_at DESC`,
      )
      .bind(postId, ownerId, ownerId);
  }

  return db
    .prepare(
      `SELECT ${COLLECTION_BASE_SELECT_COLUMNS}
       FROM bookmark_collections bc
       WHERE bc.owner_id = ?
       ORDER BY bc.updated_at DESC, bc.created_at DESC`,
    )
    .bind(ownerId);
}

function buildTouchCollectionStatement(
  db: D1Database,
  collectionId: string,
  ownerId: string,
  updatedAt: string,
): D1PreparedStatement {
  return db
    .prepare(
      'UPDATE bookmark_collections SET updated_at = ? WHERE id = ? AND owner_id = ?',
    )
    .bind(updatedAt, collectionId, ownerId);
}

interface PostCollectionCheckRow {
  id: string;
  author_id: string;
  visibility?: string | null;
  already_bookmarked: number;
  already_in_collection: number;
  is_blocked: number;
  viewer_follows_author: number;
  viewer_is_mentioned: number;
}

function buildCountCollectionItemsStatement(
  db: D1Database,
  collectionId: string,
): D1PreparedStatement {
  return db
    .prepare(
      `SELECT COUNT(*) AS cnt
       ${VALID_COLLECTION_ITEMS_FROM_SQL}
       WHERE bci.collection_id = ?`,
    )
    .bind(collectionId);
}

async function getOwnedCollection(
  db: D1Database,
  collectionId: string,
  ownerId: string,
): Promise<
  | { ok: true; collection: BookmarkCollectionRow }
  | { ok: false; status: 403 | 404; error: string }
> {
  const row = await db
    .prepare(
      `SELECT ${COLLECTION_BASE_SELECT_COLUMNS}
       FROM bookmark_collections bc
       WHERE bc.id = ?
       LIMIT 1`,
    )
    .bind(collectionId)
    .first<BookmarkCollectionRow>();

  if (!row) {
    return { ok: false, status: 404, error: '收藏夹不存在' };
  }
  if (row.owner_id !== ownerId) {
    return { ok: false, status: 403, error: '无权访问或修改他人的私密收藏夹' };
  }
  return { ok: true, collection: row };
}

export const bookmarkCollectionRoutes = new Hono<AppEnv>();

bookmarkCollectionRoutes.use('*', async (c, next) => {
  await next();
  c.header('Vary', 'Cookie');
  c.header('Cache-Control', PRIVATE_CACHE_CONTROL);
});

// GET /api/bookmark-collections - list current user's private bookmark collections + counts
bookmarkCollectionRoutes.get('/', async (c) => {
  const user = await getSessionUser(c);
  if (!user) {
    return c.json({ error: '请先登录后再管理收藏夹' }, 401);
  }

  const postId = (c.req.query('postId') || '').trim();

  const collectionsStmt = buildUserCollectionsStatement(
    c.env.DB,
    user.id,
    postId || undefined,
  );

  const totalBookmarksStmt = c.env.DB.prepare(
    `SELECT COUNT(*) AS cnt
     FROM post_bookmarks pb
     JOIN posts p ON p.id = pb.post_id
     WHERE pb.user_id = ?`,
  ).bind(user.id);

  const uncategorizedStmt = c.env.DB.prepare(
    `SELECT COUNT(*) AS cnt
     FROM post_bookmarks pb
     JOIN posts p ON p.id = pb.post_id
     WHERE pb.user_id = ?
       AND NOT EXISTS (
         SELECT 1 FROM bookmark_collection_items bci
         WHERE bci.user_id = pb.user_id AND bci.post_id = pb.post_id
       )`,
  ).bind(user.id);

  const [collectionsRes, totalRes, uncategorizedRes] = await c.env.DB.batch([
    collectionsStmt,
    totalBookmarksStmt,
    uncategorizedStmt,
  ]);

  const rows = (collectionsRes.results ?? []) as BookmarkCollectionRow[];
  const totalBookmarks = Number(
    (totalRes.results?.[0] as { cnt: number } | undefined)?.cnt ?? 0,
  );
  const uncategorizedCount = Number(
    (uncategorizedRes.results?.[0] as { cnt: number } | undefined)?.cnt ?? 0,
  );

  return c.json({
    collections: rows.map(serializeCollection),
    totalBookmarks,
    uncategorizedCount,
  });
});

// GET /api/bookmark-collections/memberships/:postId - query which collections contain target postId
bookmarkCollectionRoutes.get('/memberships/:postId', async (c) => {
  const user = await getSessionUser(c);
  if (!user) {
    return c.json({ error: '请先登录后再查看收藏夹归属' }, 401);
  }

  const postId = c.req.param('postId').trim();
  if (!postId) {
    return c.json({ error: '动态 ID 无效' }, 400);
  }

  const [bookmarkedRes, collectionsRes] = await c.env.DB.batch([
    c.env.DB.prepare(
      'SELECT 1 AS ok FROM post_bookmarks WHERE post_id = ? AND user_id = ? LIMIT 1',
    ).bind(postId, user.id),
    buildUserCollectionsStatement(c.env.DB, user.id, postId),
  ]);

  const isBookmarked = Boolean(
    (bookmarkedRes.results?.[0] as { ok: number } | undefined)?.ok,
  );
  const rows = (collectionsRes.results ?? []) as BookmarkCollectionRow[];
  const collections = rows.map(serializeCollection);
  const collectionIds = rows
    .filter((row) => Boolean(row.has_post))
    .map((row) => row.id);

  return c.json({
    postId,
    isBookmarked,
    collectionIds,
    collections,
  });
});

// POST /api/bookmark-collections - create a private bookmark collection
bookmarkCollectionRoutes.post('/', async (c) => {
  const user = await getSessionUser(c);
  if (!user) {
    return c.json({ error: '请先登录后再创建收藏夹' }, 401);
  }

  const body = await c.req
    .json<{ name?: unknown; description?: unknown }>()
    .catch(() => null);
  if (!body || typeof body !== 'object') {
    return c.json({ error: '请求格式错误' }, 400);
  }

  const nameResult = validateCollectionName(body.name);
  if (!nameResult.ok) {
    return c.json({ error: nameResult.error }, 400);
  }

  const descResult = validateCollectionDescription(body.description);
  if (!descResult.ok) {
    return c.json({ error: descResult.error }, 400);
  }

  const countRow = await c.env.DB.prepare(
    'SELECT COUNT(*) AS cnt FROM bookmark_collections WHERE owner_id = ?',
  )
    .bind(user.id)
    .first<{ cnt: number }>();

  if (Number(countRow?.cnt ?? 0) >= MAX_COLLECTIONS_PER_USER) {
    return c.json(
      { error: `每位用户最多创建 ${MAX_COLLECTIONS_PER_USER} 个私密收藏夹` },
      400,
    );
  }

  const id = crypto.randomUUID();
  const now = new Date().toISOString();

  await c.env.DB.prepare(
    `INSERT INTO bookmark_collections (id, owner_id, name, description, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
  )
    .bind(id, user.id, nameResult.value, descResult.value, now, now)
    .run();

  return c.json(
    {
      ok: true,
      collection: serializeCollection({
        id,
        owner_id: user.id,
        name: nameResult.value,
        description: descResult.value,
        items_count: 0,
        created_at: now,
        updated_at: now,
      }),
    },
    201,
  );
});

// PATCH /api/bookmark-collections/:id - update collection name and/or description
bookmarkCollectionRoutes.patch('/:id', async (c) => {
  const user = await getSessionUser(c);
  if (!user) {
    return c.json({ error: '请先登录后再编辑收藏夹' }, 401);
  }

  const collectionId = c.req.param('id').trim();
  const owned = await getOwnedCollection(c.env.DB, collectionId, user.id);
  if (!owned.ok) {
    return c.json({ error: owned.error }, owned.status);
  }

  const body = await c.req
    .json<{ name?: unknown; description?: unknown }>()
    .catch(() => null);
  if (!body || typeof body !== 'object') {
    return c.json({ error: '请求格式错误' }, 400);
  }

  let nextName = owned.collection.name;
  let nextDescription = owned.collection.description ?? '';

  if (body.name !== undefined) {
    const nameResult = validateCollectionName(body.name);
    if (!nameResult.ok) {
      return c.json({ error: nameResult.error }, 400);
    }
    nextName = nameResult.value;
  }

  if (body.description !== undefined) {
    const descResult = validateCollectionDescription(body.description);
    if (!descResult.ok) {
      return c.json({ error: descResult.error }, 400);
    }
    nextDescription = descResult.value;
  }

  const now = new Date().toISOString();
  await c.env.DB.prepare(
    `UPDATE bookmark_collections
     SET name = ?, description = ?, updated_at = ?
     WHERE id = ? AND owner_id = ?`,
  )
    .bind(nextName, nextDescription, now, collectionId, user.id)
    .run();

  return c.json({
    ok: true,
    collection: serializeCollection({
      ...owned.collection,
      name: nextName,
      description: nextDescription,
      updated_at: now,
    }),
  });
});

// DELETE /api/bookmark-collections/:id - delete collection and its item mappings (preserves post_bookmarks)
bookmarkCollectionRoutes.delete('/:id', async (c) => {
  const user = await getSessionUser(c);
  if (!user) {
    return c.json({ error: '请先登录后再删除收藏夹' }, 401);
  }

  const collectionId = c.req.param('id').trim();
  const owned = await getOwnedCollection(c.env.DB, collectionId, user.id);
  if (!owned.ok) {
    return c.json({ error: owned.error }, owned.status);
  }

  await c.env.DB.batch([
    c.env.DB.prepare(
      'DELETE FROM bookmark_collection_items WHERE collection_id = ?',
    ).bind(collectionId),
    c.env.DB.prepare(
      'DELETE FROM bookmark_collections WHERE id = ? AND owner_id = ?',
    ).bind(collectionId, user.id),
  ]);

  return c.json({ ok: true });
});

// POST /api/bookmark-collections/:id/items - add a post to an owned collection (auto-bookmarks if needed)
bookmarkCollectionRoutes.post('/:id/items', async (c) => {
  const user = await getSessionUser(c);
  if (!user) {
    return c.json({ error: '请先登录后再整理收藏夹' }, 401);
  }

  const collectionId = c.req.param('id').trim();
  const body = await c.req.json<{ postId?: unknown }>().catch(() => null);
  const postId =
    body && typeof body.postId === 'string' ? body.postId.trim() : '';
  if (!postId) {
    const owned = await getOwnedCollection(c.env.DB, collectionId, user.id);
    if (!owned.ok) {
      return c.json({ error: owned.error }, owned.status);
    }
    return c.json({ error: '请提供有效的动态 ID' }, 400);
  }

  const blockFilter = buildBidirectionalBlockFilter(
    'p.author_id',
    user.id,
    getSessionModerationListGate(user),
  );
  const [collectionRes, postRes] = await c.env.DB.batch([
    c.env.DB.prepare(
      `SELECT ${COLLECTION_BASE_SELECT_COLUMNS}
       FROM bookmark_collections bc
       WHERE bc.id = ?
       LIMIT 1`,
    ).bind(collectionId),
    c.env.DB.prepare(
      `SELECT
         p.id,
         p.author_id,
         p.visibility,
         EXISTS (
           SELECT 1 FROM post_bookmarks pb
           WHERE pb.post_id = p.id AND pb.user_id = ?
         ) AS already_bookmarked,
         EXISTS (
           SELECT 1 FROM bookmark_collection_items bci
           WHERE bci.collection_id = ? AND bci.post_id = p.id
         ) AS already_in_collection,
         CASE
           WHEN p.author_id != ? AND NOT (${blockFilter.clauses.join(' AND ')})
           THEN 1 ELSE 0
         END AS is_blocked,
         CASE
           WHEN p.author_id != ? AND p.visibility = 'followers' THEN EXISTS (
             SELECT 1 FROM user_follows uf
             WHERE uf.follower_id = ? AND uf.following_id = p.author_id
           )
           ELSE 0
         END AS viewer_follows_author,
         CASE
           WHEN p.author_id != ? AND p.visibility = 'followers' THEN EXISTS (
             SELECT 1 FROM post_mentions pm
             WHERE pm.post_id = p.id AND pm.mentioned_user_id = ?
           )
           ELSE 0
         END AS viewer_is_mentioned
       FROM posts p
       WHERE p.id = ?
       LIMIT 1`,
    ).bind(
      user.id,
      collectionId,
      user.id,
      ...blockFilter.params,
      user.id,
      user.id,
      user.id,
      user.id,
      postId,
    ),
  ]);

  const collectionRow = collectionRes.results?.[0] as
    | BookmarkCollectionRow
    | undefined;
  if (!collectionRow) {
    return c.json({ error: '收藏夹不存在' }, 404);
  }
  if (collectionRow.owner_id !== user.id) {
    return c.json({ error: '无权访问或修改他人的私密收藏夹' }, 403);
  }

  const postRow = postRes.results?.[0] as PostCollectionCheckRow | undefined;
  if (!postRow) {
    return c.json({ error: '动态不存在' }, 404);
  }

  if (postRow.author_id !== user.id) {
    const visibility = normalizePostVisibility(postRow.visibility);
    const canView = canViewPostVisibility({
      visibility,
      postAuthorId: postRow.author_id,
      viewerId: user.id,
      viewerFollowsAuthor: Boolean(postRow.viewer_follows_author),
      viewerIsMentioned: Boolean(postRow.viewer_is_mentioned),
    });
    if (!canView) {
      return c.json({ error: '动态不存在' }, 404);
    }
    if (postRow.is_blocked) {
      return c.json({ error: '由于拉黑关系，无法收藏该动态' }, 403);
    }
  }

  const alreadyBookmarked = Boolean(postRow.already_bookmarked);
  const alreadyInCollection = Boolean(postRow.already_in_collection);

  if (alreadyInCollection && alreadyBookmarked) {
    return c.json({
      ok: true,
      added: false,
      autoBookmarked: false,
      itemsCount: Number(collectionRow.items_count ?? 0),
    });
  }

  const now = new Date().toISOString();
  const writeStatements: D1PreparedStatement[] = [];
  let bookmarkInsertIdx = -1;
  let bookmarkCountIdx = -1;

  if (!alreadyBookmarked) {
    bookmarkInsertIdx = writeStatements.length;
    writeStatements.push(
      c.env.DB.prepare(
        'INSERT OR IGNORE INTO post_bookmarks (post_id, user_id, created_at) VALUES (?, ?, ?)',
      ).bind(postId, user.id, now),
    );
  }

  if (!alreadyInCollection) {
    writeStatements.push(
      c.env.DB.prepare(
        `INSERT OR IGNORE INTO bookmark_collection_items (collection_id, post_id, user_id, added_at)
         VALUES (?, ?, ?, ?)`,
      ).bind(collectionId, postId, user.id, now),
      buildTouchCollectionStatement(c.env.DB, collectionId, user.id, now),
    );
  }

  if (!alreadyBookmarked) {
    bookmarkCountIdx = writeStatements.length;
    writeStatements.push(
      c.env.DB.prepare(
        'SELECT COUNT(*) AS cnt FROM post_bookmarks WHERE post_id = ?',
      ).bind(postId),
    );
  }

  const collectionCountIdx = writeStatements.length;
  writeStatements.push(
    buildCountCollectionItemsStatement(c.env.DB, collectionId),
  );

  const writeResults = await c.env.DB.batch(writeStatements);

  let autoBookmarked = false;
  let bookmarksCount: number | undefined;

  if (bookmarkInsertIdx >= 0) {
    const insBookmark = writeResults[bookmarkInsertIdx];
    if (insBookmark?.meta?.changes && insBookmark.meta.changes > 0) {
      autoBookmarked = true;
      const countRow = writeResults[bookmarkCountIdx]?.results?.[0] as
        | { cnt: number }
        | undefined;
      bookmarksCount = Math.max(0, Number(countRow?.cnt ?? 0));

      await c.env.DB.batch([
        c.env.DB.prepare(
          `INSERT INTO post_metrics (post_id, views_count, bookmarks_count, shares_count, updated_at)
           VALUES (?, 0, ?, 0, ?)
           ON CONFLICT(post_id) DO UPDATE SET
             bookmarks_count = excluded.bookmarks_count,
             updated_at = excluded.updated_at`,
        ).bind(postId, bookmarksCount, now),
        buildTopicHeatDeltaStatement(
          c.env.DB,
          postId,
          TOPIC_HEAT_WEIGHTS.bookmark,
          now,
        ),
      ]);
    }
  }

  const itemsCountRow = writeResults[collectionCountIdx]?.results?.[0] as
    | { cnt: number }
    | undefined;
  const itemsCount = Number(itemsCountRow?.cnt ?? 0);

  return c.json({
    ok: true,
    added: !alreadyInCollection,
    autoBookmarked,
    itemsCount,
    ...(bookmarksCount !== undefined ? { bookmarksCount } : {}),
  });
});

// DELETE /api/bookmark-collections/:id/items/:postId - remove a post from an owned collection (preserves post_bookmarks)
bookmarkCollectionRoutes.delete('/:id/items/:postId', async (c) => {
  const user = await getSessionUser(c);
  if (!user) {
    return c.json({ error: '请先登录后再整理收藏夹' }, 401);
  }

  const collectionId = c.req.param('id').trim();
  const postId = c.req.param('postId').trim();
  if (!postId) {
    return c.json({ error: '动态 ID 无效' }, 400);
  }

  const owned = await getOwnedCollection(c.env.DB, collectionId, user.id);
  if (!owned.ok) {
    return c.json({ error: owned.error }, owned.status);
  }

  const now = new Date().toISOString();
  const [deleteRes, , countRes] = await c.env.DB.batch([
    c.env.DB.prepare(
      'DELETE FROM bookmark_collection_items WHERE collection_id = ? AND post_id = ? AND user_id = ?',
    ).bind(collectionId, postId, user.id),
    buildTouchCollectionStatement(c.env.DB, collectionId, user.id, now),
    buildCountCollectionItemsStatement(c.env.DB, collectionId),
  ]);

  const removed = Number(deleteRes.meta?.changes ?? 0) > 0;
  const itemsCount = Number(
    (countRes.results?.[0] as { cnt: number } | undefined)?.cnt ?? 0,
  );

  return c.json({
    ok: true,
    removed,
    itemsCount,
  });
});
