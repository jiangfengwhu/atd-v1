import type {
  D1Database,
  D1PreparedStatement,
} from '@cloudflare/workers-types';
import {
  type HomePinnedTabType,
  MAX_HOME_PINNED_TABS,
  normalizeHomePinnedTargetId,
} from '../../shared/home-pinned-tabs';
import { formatSearchCriteriaSummary } from '../../shared/saved-searches';

export interface HomePinnedTabListMeta {
  id: string;
  name: string;
  visibility: 'private' | 'unlisted' | 'public';
  isOwner: boolean;
  ownerNickname: string;
  membersCount: number;
}

export interface HomePinnedTabTopicMeta {
  tag: string;
  postsCount: number;
  heatScore: number;
}

export interface HomePinnedTabSavedSearchMeta {
  id: string;
  query: string;
  author: string;
  since: string;
  until: string;
  lang: string;
  has: string;
  exclude: string;
  mentions: string;
  domain: string;
  label: string;
  normalizedKey: string;
  createdAt: string;
  updatedAt: string;
}

export interface HomePinnedTabDto {
  id: string;
  targetType: HomePinnedTabType;
  targetId: string;
  pinOrder: number;
  label: string;
  createdAt: string;
  updatedAt: string;
  list?: HomePinnedTabListMeta;
  topic?: HomePinnedTabTopicMeta;
  savedSearch?: HomePinnedTabSavedSearchMeta;
}

interface RawHomePinnedTabRow {
  id: string;
  user_id: string;
  target_type: HomePinnedTabType;
  target_id: string;
  pin_order: number;
  created_at: string;
  updated_at: string;
}

interface HydratedListRow {
  id: string;
  owner_id: string;
  name: string;
  visibility: string;
  owner_nickname: string | null;
  members_count: number;
  sub_list_id: string | null;
  is_blocked: number;
}

interface HydratedTopicRow {
  tag: string;
  posts_count: number;
  heat_score: number;
}

interface HydratedSavedSearchRow {
  id: string;
  query: string;
  author: string;
  since: string;
  until: string;
  lang: string;
  has_filter?: string;
  exclude_filter?: string;
  mentions_filter?: string;
  domain_filter?: string;
  label: string;
  normalized_key: string;
  created_at: string;
  updated_at: string;
}

function normalizeVisibility(
  raw: string | null | undefined,
): 'private' | 'unlisted' | 'public' {
  if (raw === 'public' || raw === 'unlisted' || raw === 'private') {
    return raw;
  }
  return 'private';
}

export async function queryHomePinnedTabsForUser(
  db: D1Database,
  userId: string,
): Promise<{ tabs: HomePinnedTabDto[]; cleanedStaleCount: number }> {
  const rawRes = await db
    .prepare(
      `SELECT id, user_id, target_type, target_id, pin_order, created_at, updated_at
       FROM user_home_pinned_tabs
       WHERE user_id = ?
       ORDER BY pin_order ASC, created_at ASC, id ASC
       LIMIT ?`,
    )
    .bind(userId, MAX_HOME_PINNED_TABS * 3)
    .all<RawHomePinnedTabRow>();

  const rawRows = rawRes.results ?? [];
  if (rawRows.length === 0) {
    return { tabs: [], cleanedStaleCount: 0 };
  }

  const listIds: string[] = [];
  const topicKeys: string[] = [];
  const savedSearchIds: string[] = [];

  for (const row of rawRows) {
    if (row.target_type === 'list') {
      listIds.push(row.target_id);
    } else if (row.target_type === 'topic') {
      topicKeys.push(row.target_id.toLowerCase());
    } else if (row.target_type === 'saved_search') {
      savedSearchIds.push(row.target_id);
    }
  }

  const batchStmts: D1PreparedStatement[] = [];
  let listIdx = -1;
  let topicIdx = -1;
  let searchIdx = -1;

  if (listIds.length > 0) {
    listIdx = batchStmts.length;
    const placeholders = listIds.map(() => '?').join(', ');
    batchStmts.push(
      db
        .prepare(
          `SELECT ul.id, ul.owner_id, ul.name, ul.visibility,
                  u.nickname AS owner_nickname,
                  (SELECT COUNT(*) FROM user_list_members ulm WHERE ulm.list_id = ul.id) AS members_count,
                  sub.list_id AS sub_list_id,
                  CASE WHEN EXISTS (
                    SELECT 1 FROM user_blocks ub
                    WHERE (ub.blocker_id = ? AND ub.blocked_id = ul.owner_id)
                       OR (ub.blocker_id = ul.owner_id AND ub.blocked_id = ?)
                  ) THEN 1 ELSE 0 END AS is_blocked
           FROM user_lists ul
           JOIN users u ON u.id = ul.owner_id AND u.status = 'active'
           LEFT JOIN user_list_subscriptions sub
             ON sub.list_id = ul.id AND sub.subscriber_id = ?
           WHERE ul.id IN (${placeholders})`,
        )
        .bind(userId, userId, userId, ...listIds),
    );
  }

  if (topicKeys.length > 0) {
    topicIdx = batchStmts.length;
    const placeholders = topicKeys.map(() => '?').join(', ');
    batchStmts.push(
      db
        .prepare(
          `SELECT uft.tag,
                  COALESCE(ts.posts_count, 0) AS posts_count,
                  COALESCE(ts.heat_score, 0) AS heat_score
           FROM user_followed_tags uft
           LEFT JOIN topic_stats ts ON ts.tag = uft.tag
           WHERE uft.user_id = ? AND LOWER(uft.tag) IN (${placeholders})`,
        )
        .bind(userId, ...topicKeys),
    );
  }

  if (savedSearchIds.length > 0) {
    searchIdx = batchStmts.length;
    const placeholders = savedSearchIds.map(() => '?').join(', ');
    batchStmts.push(
      db
        .prepare(
          `SELECT id, query, author, since, until, lang, has_filter, exclude_filter, mentions_filter, domain_filter, label, normalized_key, created_at, updated_at
           FROM user_saved_searches
           WHERE user_id = ? AND id IN (${placeholders})`,
        )
        .bind(userId, ...savedSearchIds),
    );
  }

  const batchResults = batchStmts.length > 0 ? await db.batch(batchStmts) : [];

  const listMap = new Map<string, HydratedListRow>();
  if (listIdx >= 0) {
    for (const row of (batchResults[listIdx]?.results ??
      []) as HydratedListRow[]) {
      listMap.set(row.id, row);
    }
  }

  const topicMap = new Map<string, HydratedTopicRow>();
  if (topicIdx >= 0) {
    for (const row of (batchResults[topicIdx]?.results ??
      []) as HydratedTopicRow[]) {
      topicMap.set(row.tag.toLowerCase(), row);
    }
  }

  const searchMap = new Map<string, HydratedSavedSearchRow>();
  if (searchIdx >= 0) {
    for (const row of (batchResults[searchIdx]?.results ??
      []) as HydratedSavedSearchRow[]) {
      searchMap.set(row.id, row);
    }
  }

  const validTabs: HomePinnedTabDto[] = [];
  const staleIds: string[] = [];

  for (const row of rawRows) {
    if (row.target_type === 'list') {
      const list = listMap.get(row.target_id);
      if (!list) {
        staleIds.push(row.id);
        continue;
      }
      const isOwner = list.owner_id === userId;
      const visibility = normalizeVisibility(list.visibility);
      const isAccessibleSubscription =
        !isOwner &&
        Boolean(list.sub_list_id) &&
        (visibility === 'public' || visibility === 'unlisted') &&
        !list.is_blocked;
      if (!isOwner && !isAccessibleSubscription) {
        staleIds.push(row.id);
        continue;
      }
      validTabs.push({
        id: row.id,
        targetType: 'list',
        targetId: list.id,
        pinOrder: Number(row.pin_order ?? 0),
        label: list.name,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
        list: {
          id: list.id,
          name: list.name,
          visibility,
          isOwner,
          ownerNickname: list.owner_nickname ?? '',
          membersCount: Number(list.members_count ?? 0),
        },
      });
    } else if (row.target_type === 'topic') {
      const topic = topicMap.get(row.target_id.toLowerCase());
      if (!topic) {
        staleIds.push(row.id);
        continue;
      }
      validTabs.push({
        id: row.id,
        targetType: 'topic',
        targetId: topic.tag.toLowerCase(),
        pinOrder: Number(row.pin_order ?? 0),
        label: `#${topic.tag}`,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
        topic: {
          tag: topic.tag,
          postsCount: Number(topic.posts_count ?? 0),
          heatScore: Number(topic.heat_score ?? 0),
        },
      });
    } else if (row.target_type === 'saved_search') {
      const saved = searchMap.get(row.target_id);
      if (!saved) {
        staleIds.push(row.id);
        continue;
      }
      const savedMeta: HomePinnedTabSavedSearchMeta = {
        id: saved.id,
        query: saved.query ?? '',
        author: saved.author ?? '',
        since: saved.since ?? '',
        until: saved.until ?? '',
        lang: saved.lang ?? '',
        has: saved.has_filter ?? '',
        exclude: saved.exclude_filter ?? '',
        mentions: saved.mentions_filter ?? '',
        domain: saved.domain_filter ?? '',
        label: saved.label ?? '',
        normalizedKey: saved.normalized_key,
        createdAt: saved.created_at,
        updatedAt: saved.updated_at,
      };
      const displayLabel =
        savedMeta.label ||
        savedMeta.query ||
        formatSearchCriteriaSummary(savedMeta);
      validTabs.push({
        id: row.id,
        targetType: 'saved_search',
        targetId: saved.id,
        pinOrder: Number(row.pin_order ?? 0),
        label: displayLabel,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
        savedSearch: savedMeta,
      });
    }
  }

  if (staleIds.length > 0) {
    const placeholders = staleIds.map(() => '?').join(', ');
    await db
      .prepare(
        `DELETE FROM user_home_pinned_tabs
         WHERE user_id = ? AND id IN (${placeholders})`,
      )
      .bind(userId, ...staleIds)
      .run();
  }

  return {
    tabs: validTabs.slice(0, MAX_HOME_PINNED_TABS),
    cleanedStaleCount: staleIds.length,
  };
}

export async function canPinAdditionalHomeTab(
  db: D1Database,
  userId: string,
  targetType: HomePinnedTabType,
  rawTargetId: string,
): Promise<
  | { ok: true; alreadyPinned: boolean; currentCount: number; maxOrder: number }
  | { ok: false; error: string }
> {
  const targetId = normalizeHomePinnedTargetId(targetType, rawTargetId);
  const { tabs } = await queryHomePinnedTabsForUser(db, userId);
  const existing = tabs.find(
    (t) =>
      t.targetType === targetType &&
      normalizeHomePinnedTargetId(t.targetType, t.targetId) === targetId,
  );
  const maxOrder = tabs.reduce((max, t) => Math.max(max, t.pinOrder), 0);
  if (existing) {
    return {
      ok: true,
      alreadyPinned: true,
      currentCount: tabs.length,
      maxOrder,
    };
  }
  if (tabs.length >= MAX_HOME_PINNED_TABS) {
    return {
      ok: false,
      error: `最多只能固定 ${MAX_HOME_PINNED_TABS} 个首页标签，请先取消其他置顶项`,
    };
  }
  return {
    ok: true,
    alreadyPinned: false,
    currentCount: tabs.length,
    maxOrder,
  };
}

export async function syncListPinToHomeTabs(
  db: D1Database,
  userId: string,
  listId: string,
  isPinned: boolean,
  explicitPinOrder?: number,
): Promise<void> {
  const nowIso = new Date().toISOString();
  if (!isPinned) {
    await db
      .prepare(
        `DELETE FROM user_home_pinned_tabs
         WHERE user_id = ? AND target_type = 'list' AND target_id = ?`,
      )
      .bind(userId, listId)
      .run();
    return;
  }

  const existing = await db
    .prepare(
      `SELECT id, pin_order FROM user_home_pinned_tabs
       WHERE user_id = ? AND target_type = 'list' AND target_id = ?
       LIMIT 1`,
    )
    .bind(userId, listId)
    .first<{ id: string; pin_order: number }>();

  if (existing) {
    if (explicitPinOrder !== undefined && explicitPinOrder > 0) {
      await db
        .prepare(
          `UPDATE user_home_pinned_tabs
           SET pin_order = ?, updated_at = ?
           WHERE id = ? AND user_id = ?`,
        )
        .bind(explicitPinOrder, nowIso, existing.id, userId)
        .run();
    }
    return;
  }

  const maxRow = await db
    .prepare(
      `SELECT COALESCE(MAX(pin_order), 0) AS max_order
       FROM user_home_pinned_tabs
       WHERE user_id = ?`,
    )
    .bind(userId)
    .first<{ max_order: number }>();

  const nextOrder =
    explicitPinOrder !== undefined && explicitPinOrder > 0
      ? explicitPinOrder
      : Number(maxRow?.max_order ?? 0) + 1;

  await db
    .prepare(
      `INSERT OR IGNORE INTO user_home_pinned_tabs
         (id, user_id, target_type, target_id, pin_order, created_at, updated_at)
       VALUES (?, ?, 'list', ?, ?, ?, ?)`,
    )
    .bind(`list:${userId}:${listId}`, userId, listId, nextOrder, nowIso, nowIso)
    .run();
}

export async function buildSyncListPinOrderToHomeTabsStatements(
  db: D1Database,
  userId: string,
  orderedListIds: readonly string[],
): Promise<D1PreparedStatement[]> {
  if (orderedListIds.length === 0) return [];

  const existingRes = await db
    .prepare(
      `SELECT id, target_id, pin_order
       FROM user_home_pinned_tabs
       WHERE user_id = ? AND target_type = 'list'
       ORDER BY pin_order ASC, created_at ASC, id ASC`,
    )
    .bind(userId)
    .all<{ id: string; target_id: string; pin_order: number }>();

  const existingListRows = existingRes.results ?? [];
  const existingByTargetId = new Map(
    existingListRows.map((r) => [r.target_id, r]),
  );

  // Preserve the global slot positions currently occupied by these list tabs
  const matchingSlots = existingListRows
    .filter((r) => orderedListIds.includes(r.target_id))
    .map((r) => Number(r.pin_order ?? 0))
    .sort((a, b) => a - b);

  const nowIso = new Date().toISOString();
  const stmts: D1PreparedStatement[] = [];
  let fallbackOrder =
    matchingSlots.length > 0 ? matchingSlots[matchingSlots.length - 1] : 0;

  orderedListIds.forEach((listId, idx) => {
    const slotOrder =
      idx < matchingSlots.length ? matchingSlots[idx] : ++fallbackOrder;
    const existing = existingByTargetId.get(listId);
    if (existing) {
      stmts.push(
        db
          .prepare(
            `UPDATE user_home_pinned_tabs
             SET pin_order = ?, updated_at = ?
             WHERE id = ? AND user_id = ?`,
          )
          .bind(slotOrder, nowIso, existing.id, userId),
      );
    } else {
      stmts.push(
        db
          .prepare(
            `INSERT OR IGNORE INTO user_home_pinned_tabs
               (id, user_id, target_type, target_id, pin_order, created_at, updated_at)
             VALUES (?, ?, 'list', ?, ?, ?, ?)`,
          )
          .bind(
            `list:${userId}:${listId}`,
            userId,
            listId,
            slotOrder,
            nowIso,
            nowIso,
          ),
      );
    }
  });

  return stmts;
}

export function buildHomePinnedTabsQuotaSummaryStatement(
  db: D1Database,
  userId: string,
  targetType: HomePinnedTabType,
  rawTargetId: string,
): D1PreparedStatement {
  const targetId = normalizeHomePinnedTargetId(targetType, rawTargetId);
  return db
    .prepare(
      `SELECT COUNT(*) AS cnt,
              COALESCE(MAX(pin_order), 0) AS max_order,
              COALESCE(MAX(CASE WHEN target_type = ? AND target_id = ? THEN 1 ELSE 0 END), 0) AS already_pinned
       FROM user_home_pinned_tabs
       WHERE user_id = ?`,
    )
    .bind(targetType, targetId, userId);
}

export function parseHomePinnedTabsQuotaSummary(result?: D1Result): {
  count: number;
  maxOrder: number;
  alreadyPinned: boolean;
} {
  const row = result?.results?.[0] as
    | { cnt?: number; max_order?: number; already_pinned?: number }
    | undefined;
  return {
    count: Number(row?.cnt ?? 0),
    maxOrder: Number(row?.max_order ?? 0),
    alreadyPinned: Number(row?.already_pinned ?? 0) === 1,
  };
}

export function buildUpsertListHomePinnedTabStatement(
  db: D1Database,
  userId: string,
  listId: string,
  pinOrder: number,
  nowIso: string,
): D1PreparedStatement {
  return db
    .prepare(
      `INSERT INTO user_home_pinned_tabs
         (id, user_id, target_type, target_id, pin_order, created_at, updated_at)
       VALUES (?, ?, 'list', ?, ?, ?, ?)
       ON CONFLICT(user_id, target_type, target_id)
       DO UPDATE SET pin_order = excluded.pin_order, updated_at = excluded.updated_at`,
    )
    .bind(`list:${userId}:${listId}`, userId, listId, pinOrder, nowIso, nowIso);
}

export function buildRemoveHomePinnedTabStatement(
  db: D1Database,
  userId: string,
  targetType: HomePinnedTabType,
  rawTargetId: string,
): D1PreparedStatement {
  const targetId = normalizeHomePinnedTargetId(targetType, rawTargetId);
  if (targetType === 'topic') {
    return db
      .prepare(
        `DELETE FROM user_home_pinned_tabs
         WHERE user_id = ? AND target_type = 'topic' AND LOWER(target_id) = LOWER(?)`,
      )
      .bind(userId, targetId);
  }
  return db
    .prepare(
      `DELETE FROM user_home_pinned_tabs
       WHERE user_id = ? AND target_type = ? AND target_id = ?`,
    )
    .bind(userId, targetType, targetId);
}

export function buildRemoveHomePinnedTabsForListStatement(
  db: D1Database,
  listId: string,
  exceptUserId?: string,
): D1PreparedStatement {
  if (exceptUserId) {
    return db
      .prepare(
        `DELETE FROM user_home_pinned_tabs
         WHERE target_type = 'list' AND target_id = ? AND user_id != ?`,
      )
      .bind(listId, exceptUserId);
  }
  return db
    .prepare(
      `DELETE FROM user_home_pinned_tabs
       WHERE target_type = 'list' AND target_id = ?`,
    )
    .bind(listId);
}
