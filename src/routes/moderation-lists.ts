import type { D1Database } from '@cloudflare/workers-types';
import { Hono } from 'hono';
import type { AppEnv } from '../types';
import { getSessionUser } from './auth';

export const MAX_MODERATION_LISTS_PER_USER = 10;
export const MAX_MODERATION_LIST_MEMBERS = 500;
export const MAX_MODERATION_LIST_SUBSCRIPTIONS_PER_USER = 20;
export const MIN_MODERATION_LIST_NAME_LENGTH = 1;
export const MAX_MODERATION_LIST_NAME_LENGTH = 40;
export const MAX_MODERATION_LIST_DESCRIPTION_LENGTH = 200;

export type ModerationListActionMode = 'mute' | 'block';

const VALID_ACTION_MODES = new Set<ModerationListActionMode>(['mute', 'block']);

export function isValidModerationListActionMode(
  value: unknown,
): value is ModerationListActionMode {
  return (
    typeof value === 'string' &&
    VALID_ACTION_MODES.has(value as ModerationListActionMode)
  );
}

interface ModerationListOwnerRow {
  id: string;
  owner_id: string;
  name: string;
  description: string;
  recommended_mode: string;
  created_at: string;
  updated_at: string;
  members_count: number;
  subscribers_count: number;
  owner_nickname: string;
  owner_avatar_seed: string;
  owner_avatar_url: string;
  owner_bio?: string;
  owner_is_official: number;
  owner_official_badge: string;
  subscription_action_mode?: string | null;
  subscription_created_at?: string | null;
  subscription_updated_at?: string | null;
}

interface ModerationListMemberRow {
  id: string;
  nickname: string;
  avatar_seed: string;
  avatar_url: string;
  bio: string;
  is_official: number;
  official_badge: string;
  added_at: string;
}

function charLength(value: string): number {
  return Array.from(value).length;
}

function validateModerationListName(
  raw: unknown,
): { ok: true; value: string } | { ok: false; error: string } {
  if (typeof raw !== 'string') {
    return { ok: false, error: '治理名单名称不能为空' };
  }
  const trimmed = raw.trim();
  const len = charLength(trimmed);
  if (
    len < MIN_MODERATION_LIST_NAME_LENGTH ||
    len > MAX_MODERATION_LIST_NAME_LENGTH
  ) {
    return {
      ok: false,
      error: `治理名单名称长度需在 ${MIN_MODERATION_LIST_NAME_LENGTH} 到 ${MAX_MODERATION_LIST_NAME_LENGTH} 个字符之间`,
    };
  }
  return { ok: true, value: trimmed };
}

function validateModerationListDescription(
  raw: unknown,
): { ok: true; value: string } | { ok: false; error: string } {
  if (raw === undefined || raw === null) {
    return { ok: true, value: '' };
  }
  if (typeof raw !== 'string') {
    return { ok: false, error: '治理名单简介格式无效' };
  }
  const trimmed = raw.trim();
  if (charLength(trimmed) > MAX_MODERATION_LIST_DESCRIPTION_LENGTH) {
    return {
      ok: false,
      error: `治理名单简介不能超过 ${MAX_MODERATION_LIST_DESCRIPTION_LENGTH} 个字符`,
    };
  }
  return { ok: true, value: trimmed };
}

function normalizeActionMode(
  raw: string | null | undefined,
): ModerationListActionMode {
  return raw === 'block' ? 'block' : 'mute';
}

function serializeModerationList(
  row: ModerationListOwnerRow,
  viewerId: string | null,
) {
  const subscription =
    row.subscription_action_mode &&
    isValidModerationListActionMode(row.subscription_action_mode)
      ? {
          actionMode: row.subscription_action_mode,
          createdAt: row.subscription_created_at ?? row.created_at,
          updatedAt: row.subscription_updated_at ?? row.updated_at,
        }
      : null;

  return {
    id: row.id,
    ownerId: row.owner_id,
    name: row.name,
    description: row.description ?? '',
    recommendedMode: normalizeActionMode(row.recommended_mode),
    membersCount: Number(row.members_count ?? 0),
    subscribersCount: Number(row.subscribers_count ?? 0),
    sharePath: `/moderation-lists/${encodeURIComponent(row.id)}`,
    isOwner: Boolean(viewerId && row.owner_id === viewerId),
    owner: {
      id: row.owner_id,
      nickname: row.owner_nickname || '社区用户',
      avatarSeed: row.owner_avatar_seed || row.owner_id,
      avatarUrl: row.owner_avatar_url || '',
      bio: row.owner_bio ?? '',
      isOfficial: Boolean(row.owner_is_official),
      officialBadge: row.owner_official_badge || '',
    },
    subscription,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/**
 * Cascade-delete a moderation list along with its members and subscriptions.
 */
export async function deleteModerationListCascade(
  db: D1Database,
  listId: string,
): Promise<boolean> {
  const existing = await db
    .prepare('SELECT id FROM moderation_lists WHERE id = ? LIMIT 1')
    .bind(listId)
    .first<{ id: string }>();
  if (!existing) return false;

  await db.batch([
    db
      .prepare('DELETE FROM moderation_list_members WHERE list_id = ?')
      .bind(listId),
    db
      .prepare('DELETE FROM moderation_list_subscriptions WHERE list_id = ?')
      .bind(listId),
    db.prepare('DELETE FROM moderation_lists WHERE id = ?').bind(listId),
  ]);
  return true;
}

async function getOwnedModerationList(
  db: D1Database,
  listId: string,
  ownerId: string,
): Promise<
  | {
      ok: true;
      list: {
        id: string;
        owner_id: string;
        name: string;
        description: string;
        recommended_mode: string;
        created_at: string;
        updated_at: string;
      };
    }
  | { ok: false; status: 403 | 404; error: string }
> {
  const row = await db
    .prepare(
      `SELECT id, owner_id, name, description, recommended_mode, created_at, updated_at
       FROM moderation_lists
       WHERE id = ?
       LIMIT 1`,
    )
    .bind(listId)
    .first<{
      id: string;
      owner_id: string;
      name: string;
      description: string;
      recommended_mode: string;
      created_at: string;
      updated_at: string;
    }>();

  if (!row) {
    return { ok: false, status: 404, error: '治理名单不存在' };
  }
  if (row.owner_id !== ownerId) {
    return { ok: false, status: 403, error: '无权修改他人的治理名单' };
  }
  return { ok: true, list: row };
}

async function fetchModerationListDetailRow(
  db: D1Database,
  listId: string,
  viewerId: string | null,
): Promise<ModerationListOwnerRow | null> {
  if (viewerId) {
    return await db
      .prepare(
        `SELECT ml.id, ml.owner_id, ml.name, ml.description, ml.recommended_mode,
                ml.created_at, ml.updated_at,
                (SELECT COUNT(*) FROM moderation_list_members mlm WHERE mlm.list_id = ml.id) AS members_count,
                (SELECT COUNT(*) FROM moderation_list_subscriptions mls WHERE mls.list_id = ml.id) AS subscribers_count,
                COALESCE(u.nickname, '社区用户') AS owner_nickname,
                COALESCE(u.avatar_seed, ml.owner_id) AS owner_avatar_seed,
                COALESCE(up.avatar_url, '') AS owner_avatar_url,
                COALESCE(up.bio, '') AS owner_bio,
                CASE WHEN oa.user_id IS NOT NULL THEN 1 ELSE 0 END AS owner_is_official,
                COALESCE(oa.badge_label, '') AS owner_official_badge,
                sub.action_mode AS subscription_action_mode,
                sub.created_at AS subscription_created_at,
                sub.updated_at AS subscription_updated_at
         FROM moderation_lists ml
         LEFT JOIN users u ON u.id = ml.owner_id
         LEFT JOIN user_profiles up ON up.user_id = ml.owner_id
         LEFT JOIN official_accounts oa ON oa.user_id = ml.owner_id
         LEFT JOIN moderation_list_subscriptions sub
           ON sub.list_id = ml.id AND sub.subscriber_id = ?
         WHERE ml.id = ?
         LIMIT 1`,
      )
      .bind(viewerId, listId)
      .first<ModerationListOwnerRow>();
  }

  return await db
    .prepare(
      `SELECT ml.id, ml.owner_id, ml.name, ml.description, ml.recommended_mode,
              ml.created_at, ml.updated_at,
              (SELECT COUNT(*) FROM moderation_list_members mlm WHERE mlm.list_id = ml.id) AS members_count,
              (SELECT COUNT(*) FROM moderation_list_subscriptions mls WHERE mls.list_id = ml.id) AS subscribers_count,
              COALESCE(u.nickname, '社区用户') AS owner_nickname,
              COALESCE(u.avatar_seed, ml.owner_id) AS owner_avatar_seed,
              COALESCE(up.avatar_url, '') AS owner_avatar_url,
              COALESCE(up.bio, '') AS owner_bio,
              CASE WHEN oa.user_id IS NOT NULL THEN 1 ELSE 0 END AS owner_is_official,
              COALESCE(oa.badge_label, '') AS owner_official_badge,
              NULL AS subscription_action_mode,
              NULL AS subscription_created_at,
              NULL AS subscription_updated_at
       FROM moderation_lists ml
       LEFT JOIN users u ON u.id = ml.owner_id
       LEFT JOIN user_profiles up ON up.user_id = ml.owner_id
       LEFT JOIN official_accounts oa ON oa.user_id = ml.owner_id
       WHERE ml.id = ?
       LIMIT 1`,
    )
    .bind(listId)
    .first<ModerationListOwnerRow>();
}

export const moderationListRoutes = new Hono<AppEnv>();

// GET /api/moderation-lists/mine - lists owned by and subscribed by current user
moderationListRoutes.get('/mine', async (c) => {
  const user = await getSessionUser(c);
  if (!user) {
    return c.json({ error: '请先登录后再管理治理名单' }, 401);
  }

  const [ownedRes, subscribedRes] = await c.env.DB.batch([
    c.env.DB.prepare(
      `SELECT ml.id, ml.owner_id, ml.name, ml.description, ml.recommended_mode,
              ml.created_at, ml.updated_at,
              (SELECT COUNT(*) FROM moderation_list_members mlm WHERE mlm.list_id = ml.id) AS members_count,
              (SELECT COUNT(*) FROM moderation_list_subscriptions mls WHERE mls.list_id = ml.id) AS subscribers_count,
              COALESCE(u.nickname, '社区用户') AS owner_nickname,
              COALESCE(u.avatar_seed, ml.owner_id) AS owner_avatar_seed,
              COALESCE(up.avatar_url, '') AS owner_avatar_url,
              COALESCE(up.bio, '') AS owner_bio,
              CASE WHEN oa.user_id IS NOT NULL THEN 1 ELSE 0 END AS owner_is_official,
              COALESCE(oa.badge_label, '') AS owner_official_badge,
              sub.action_mode AS subscription_action_mode,
              sub.created_at AS subscription_created_at,
              sub.updated_at AS subscription_updated_at
       FROM moderation_lists ml
       LEFT JOIN users u ON u.id = ml.owner_id
       LEFT JOIN user_profiles up ON up.user_id = ml.owner_id
       LEFT JOIN official_accounts oa ON oa.user_id = ml.owner_id
       LEFT JOIN moderation_list_subscriptions sub
         ON sub.list_id = ml.id AND sub.subscriber_id = ?
       WHERE ml.owner_id = ?
       ORDER BY ml.updated_at DESC, ml.created_at DESC`,
    ).bind(user.id, user.id),
    c.env.DB.prepare(
      `SELECT ml.id, ml.owner_id, ml.name, ml.description, ml.recommended_mode,
              ml.created_at, ml.updated_at,
              (SELECT COUNT(*) FROM moderation_list_members mlm WHERE mlm.list_id = ml.id) AS members_count,
              (SELECT COUNT(*) FROM moderation_list_subscriptions mls WHERE mls.list_id = ml.id) AS subscribers_count,
              COALESCE(u.nickname, '社区用户') AS owner_nickname,
              COALESCE(u.avatar_seed, ml.owner_id) AS owner_avatar_seed,
              COALESCE(up.avatar_url, '') AS owner_avatar_url,
              COALESCE(up.bio, '') AS owner_bio,
              CASE WHEN oa.user_id IS NOT NULL THEN 1 ELSE 0 END AS owner_is_official,
              COALESCE(oa.badge_label, '') AS owner_official_badge,
              sub.action_mode AS subscription_action_mode,
              sub.created_at AS subscription_created_at,
              sub.updated_at AS subscription_updated_at
       FROM moderation_list_subscriptions sub
       JOIN moderation_lists ml ON ml.id = sub.list_id
       LEFT JOIN users u ON u.id = ml.owner_id
       LEFT JOIN user_profiles up ON up.user_id = ml.owner_id
       LEFT JOIN official_accounts oa ON oa.user_id = ml.owner_id
       WHERE sub.subscriber_id = ?
       ORDER BY sub.updated_at DESC, sub.created_at DESC`,
    ).bind(user.id),
  ]);

  const ownedLists = ((ownedRes.results ?? []) as ModerationListOwnerRow[]).map(
    (row) => serializeModerationList(row, user.id),
  );

  const subscriptions = (
    (subscribedRes.results ?? []) as ModerationListOwnerRow[]
  ).map((row) => serializeModerationList(row, user.id));

  return c.json({
    ownedLists,
    subscriptions,
    limits: {
      maxOwnedLists: MAX_MODERATION_LISTS_PER_USER,
      maxMembersPerList: MAX_MODERATION_LIST_MEMBERS,
      maxSubscriptions: MAX_MODERATION_LIST_SUBSCRIPTIONS_PER_USER,
    },
  });
});

// POST /api/moderation-lists - create a public moderation list
moderationListRoutes.post('/', async (c) => {
  const user = await getSessionUser(c);
  if (!user) {
    return c.json({ error: '请先登录后再创建治理名单' }, 401);
  }

  const body = await c.req
    .json<{
      name?: unknown;
      description?: unknown;
      recommendedMode?: unknown;
    }>()
    .catch(() => null);
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return c.json({ error: '请求格式错误' }, 400);
  }

  const nameResult = validateModerationListName(body.name);
  if (!nameResult.ok) {
    return c.json({ error: nameResult.error }, 400);
  }

  const descResult = validateModerationListDescription(body.description);
  if (!descResult.ok) {
    return c.json({ error: descResult.error }, 400);
  }

  let recommendedMode: ModerationListActionMode = 'mute';
  if (body.recommendedMode !== undefined && body.recommendedMode !== null) {
    if (!isValidModerationListActionMode(body.recommendedMode)) {
      return c.json(
        { error: '推荐用途仅支持 mute（静音）或 block（拉黑）' },
        400,
      );
    }
    recommendedMode = body.recommendedMode;
  }

  const countRow = await c.env.DB.prepare(
    'SELECT COUNT(*) AS cnt FROM moderation_lists WHERE owner_id = ?',
  )
    .bind(user.id)
    .first<{ cnt: number }>();

  if (Number(countRow?.cnt ?? 0) >= MAX_MODERATION_LISTS_PER_USER) {
    return c.json(
      {
        error: `每位用户最多创建 ${MAX_MODERATION_LISTS_PER_USER} 个治理名单`,
      },
      400,
    );
  }

  const id = crypto.randomUUID();
  const nowIso = new Date().toISOString();

  await c.env.DB.prepare(
    `INSERT INTO moderation_lists (id, owner_id, name, description, recommended_mode, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(
      id,
      user.id,
      nameResult.value,
      descResult.value,
      recommendedMode,
      nowIso,
      nowIso,
    )
    .run();

  const detail = await fetchModerationListDetailRow(c.env.DB, id, user.id);
  if (!detail) {
    return c.json({ error: '创建治理名单失败，请稍后重试' }, 500);
  }

  return c.json(
    {
      ok: true,
      list: serializeModerationList(detail, user.id),
    },
    201,
  );
});

// GET /api/moderation-lists/:id - public read-only detail (guest or logged-in)
moderationListRoutes.get('/:id', async (c) => {
  const listId = c.req.param('id').trim();
  if (!listId) {
    return c.json({ error: '治理名单 ID 无效' }, 400);
  }

  const viewer = await getSessionUser(c);
  const row = await fetchModerationListDetailRow(
    c.env.DB,
    listId,
    viewer?.id ?? null,
  );

  if (!row) {
    return c.json({ error: '治理名单不存在或已被删除' }, 404);
  }

  return c.json({
    list: serializeModerationList(row, viewer?.id ?? null),
  });
});

// PATCH /api/moderation-lists/:id - edit moderation list metadata (owner only)
moderationListRoutes.patch('/:id', async (c) => {
  const user = await getSessionUser(c);
  if (!user) {
    return c.json({ error: '请先登录后再编辑治理名单' }, 401);
  }

  const listId = c.req.param('id').trim();
  const owned = await getOwnedModerationList(c.env.DB, listId, user.id);
  if (!owned.ok) {
    return c.json({ error: owned.error }, owned.status);
  }

  const body = await c.req
    .json<{
      name?: unknown;
      description?: unknown;
      recommendedMode?: unknown;
    }>()
    .catch(() => null);
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return c.json({ error: '请求格式错误' }, 400);
  }

  let nextName = owned.list.name;
  if (body.name !== undefined) {
    const nameResult = validateModerationListName(body.name);
    if (!nameResult.ok) {
      return c.json({ error: nameResult.error }, 400);
    }
    nextName = nameResult.value;
  }

  let nextDescription = owned.list.description;
  if (body.description !== undefined) {
    const descResult = validateModerationListDescription(body.description);
    if (!descResult.ok) {
      return c.json({ error: descResult.error }, 400);
    }
    nextDescription = descResult.value;
  }

  let nextRecommendedMode = normalizeActionMode(owned.list.recommended_mode);
  if (body.recommendedMode !== undefined) {
    if (!isValidModerationListActionMode(body.recommendedMode)) {
      return c.json(
        { error: '推荐用途仅支持 mute（静音）或 block（拉黑）' },
        400,
      );
    }
    nextRecommendedMode = body.recommendedMode;
  }

  const nowIso = new Date().toISOString();
  await c.env.DB.prepare(
    `UPDATE moderation_lists
     SET name = ?, description = ?, recommended_mode = ?, updated_at = ?
     WHERE id = ? AND owner_id = ?`,
  )
    .bind(
      nextName,
      nextDescription,
      nextRecommendedMode,
      nowIso,
      listId,
      user.id,
    )
    .run();

  const updated = await fetchModerationListDetailRow(c.env.DB, listId, user.id);
  if (!updated) {
    return c.json({ error: '治理名单不存在' }, 404);
  }

  return c.json({
    ok: true,
    list: serializeModerationList(updated, user.id),
  });
});

// DELETE /api/moderation-lists/:id - cascade delete list, members, and subscriptions (owner only)
moderationListRoutes.delete('/:id', async (c) => {
  const user = await getSessionUser(c);
  if (!user) {
    return c.json({ error: '请先登录后再删除治理名单' }, 401);
  }

  const listId = c.req.param('id').trim();
  const owned = await getOwnedModerationList(c.env.DB, listId, user.id);
  if (!owned.ok) {
    return c.json({ error: owned.error }, owned.status);
  }

  await deleteModerationListCascade(c.env.DB, listId);
  return c.json({ ok: true, id: listId });
});

// GET /api/moderation-lists/:id/members - public paginated member list
moderationListRoutes.get('/:id/members', async (c) => {
  const listId = c.req.param('id').trim();
  if (!listId) {
    return c.json({ error: '治理名单 ID 无效' }, 400);
  }

  const existing = await c.env.DB.prepare(
    'SELECT id FROM moderation_lists WHERE id = ? LIMIT 1',
  )
    .bind(listId)
    .first<{ id: string }>();
  if (!existing) {
    return c.json({ error: '治理名单不存在或已被删除' }, 404);
  }

  const rawLimit = Number(c.req.query('limit') ?? 20);
  const rawOffset = Number(c.req.query('offset') ?? 0);
  const limit = Number.isFinite(rawLimit)
    ? Math.min(50, Math.max(1, Math.floor(rawLimit)))
    : 20;
  const offset = Number.isFinite(rawOffset)
    ? Math.max(0, Math.floor(rawOffset))
    : 0;

  const [countRes, membersRes] = await c.env.DB.batch([
    c.env.DB.prepare(
      'SELECT COUNT(*) AS total FROM moderation_list_members WHERE list_id = ?',
    ).bind(listId),
    c.env.DB.prepare(
      `SELECT u.id, u.nickname, u.avatar_seed, COALESCE(up.avatar_url, '') AS avatar_url,
              COALESCE(up.bio, '') AS bio,
              CASE WHEN oa.user_id IS NOT NULL THEN 1 ELSE 0 END AS is_official,
              COALESCE(oa.badge_label, '') AS official_badge,
              mlm.added_at
       FROM moderation_list_members mlm
       JOIN users u ON u.id = mlm.member_user_id
       LEFT JOIN user_profiles up ON up.user_id = u.id
       LEFT JOIN official_accounts oa ON oa.user_id = u.id
       WHERE mlm.list_id = ?
       ORDER BY mlm.added_at DESC
       LIMIT ? OFFSET ?`,
    ).bind(listId, limit, offset),
  ]);

  const total = Number(
    (countRes.results?.[0] as { total: number } | undefined)?.total ?? 0,
  );
  const members = ((membersRes.results ?? []) as ModerationListMemberRow[]).map(
    (row) => ({
      id: row.id,
      nickname: row.nickname,
      avatarSeed: row.avatar_seed,
      avatarUrl: row.avatar_url,
      bio: row.bio,
      isOfficial: Boolean(row.is_official),
      officialBadge: row.official_badge,
      addedAt: row.added_at,
    }),
  );

  return c.json({
    listId,
    members,
    total,
    hasMore: offset + members.length < total,
    limit,
    offset,
  });
});

// GET /api/moderation-lists/:id/members/check - lightweight batch membership check by candidate user IDs
moderationListRoutes.get('/:id/members/check', async (c) => {
  const listId = c.req.param('id').trim();
  if (!listId) {
    return c.json({ error: '治理名单 ID 无效' }, 400);
  }

  const existing = await c.env.DB.prepare(
    'SELECT id FROM moderation_lists WHERE id = ? LIMIT 1',
  )
    .bind(listId)
    .first<{ id: string }>();
  if (!existing) {
    return c.json({ error: '治理名单不存在或已被删除' }, 404);
  }

  const rawUserIds = c.req.query('userIds') ?? '';
  const uniqueIds = Array.from(
    new Set(
      rawUserIds
        .split(',')
        .map((id) => id.trim())
        .filter(Boolean),
    ),
  ).slice(0, 50);

  if (uniqueIds.length === 0) {
    return c.json({ listId, memberIds: [] as string[] });
  }

  const placeholders = uniqueIds.map(() => '?').join(', ');
  const rows = await c.env.DB.prepare(
    `SELECT member_user_id
     FROM moderation_list_members
     WHERE list_id = ?
       AND member_user_id IN (${placeholders})`,
  )
    .bind(listId, ...uniqueIds)
    .all<{ member_user_id: string }>();

  return c.json({
    listId,
    memberIds: (rows.results ?? []).map((r) => r.member_user_id),
  });
});

// POST /api/moderation-lists/:id/members - add a member (owner only, no notification sent)
moderationListRoutes.post('/:id/members', async (c) => {
  const user = await getSessionUser(c);
  if (!user) {
    return c.json({ error: '请先登录后再管理治理名单成员' }, 401);
  }

  const listId = c.req.param('id').trim();
  const owned = await getOwnedModerationList(c.env.DB, listId, user.id);
  if (!owned.ok) {
    return c.json({ error: owned.error }, owned.status);
  }

  const body = await c.req.json<{ userId?: unknown }>().catch(() => null);
  const targetUserId =
    typeof body?.userId === 'string' ? body.userId.trim() : '';
  if (!targetUserId) {
    return c.json({ error: '请提供有效的目标用户 ID' }, 400);
  }

  const [targetUserRes, existingMemberRes, countRes] = await c.env.DB.batch([
    c.env.DB.prepare(
      `SELECT u.id, u.nickname, u.avatar_seed, COALESCE(up.avatar_url, '') AS avatar_url,
              COALESCE(up.bio, '') AS bio,
              CASE WHEN oa.user_id IS NOT NULL THEN 1 ELSE 0 END AS is_official,
              COALESCE(oa.badge_label, '') AS official_badge
       FROM users u
       LEFT JOIN user_profiles up ON up.user_id = u.id
       LEFT JOIN official_accounts oa ON oa.user_id = u.id
       WHERE u.id = ?
       LIMIT 1`,
    ).bind(targetUserId),
    c.env.DB.prepare(
      `SELECT added_at FROM moderation_list_members
       WHERE list_id = ? AND member_user_id = ?
       LIMIT 1`,
    ).bind(listId, targetUserId),
    c.env.DB.prepare(
      'SELECT COUNT(*) AS cnt FROM moderation_list_members WHERE list_id = ?',
    ).bind(listId),
  ]);

  const targetUser = targetUserRes.results?.[0] as
    | Omit<ModerationListMemberRow, 'added_at'>
    | undefined;
  if (!targetUser) {
    return c.json({ error: '目标用户不存在' }, 404);
  }

  const existingMember = existingMemberRes.results?.[0] as
    | { added_at: string }
    | undefined;
  const currentCount = Number(
    (countRes.results?.[0] as { cnt: number } | undefined)?.cnt ?? 0,
  );

  if (existingMember) {
    return c.json({
      ok: true,
      alreadyMember: true,
      listId,
      membersCount: currentCount,
      member: {
        id: targetUser.id,
        nickname: targetUser.nickname,
        avatarSeed: targetUser.avatar_seed,
        avatarUrl: targetUser.avatar_url,
        bio: targetUser.bio,
        isOfficial: Boolean(targetUser.is_official),
        officialBadge: targetUser.official_badge,
        addedAt: existingMember.added_at,
      },
    });
  }

  if (currentCount >= MAX_MODERATION_LIST_MEMBERS) {
    return c.json(
      {
        error: `单份治理名单最多包含 ${MAX_MODERATION_LIST_MEMBERS} 名成员`,
      },
      400,
    );
  }

  const nowIso = new Date().toISOString();
  // Intentionally do NOT send any notification to the added user.
  await c.env.DB.batch([
    c.env.DB.prepare(
      `INSERT OR IGNORE INTO moderation_list_members (list_id, member_user_id, added_at)
       VALUES (?, ?, ?)`,
    ).bind(listId, targetUserId, nowIso),
    c.env.DB.prepare(
      'UPDATE moderation_lists SET updated_at = ? WHERE id = ?',
    ).bind(nowIso, listId),
  ]);

  return c.json(
    {
      ok: true,
      alreadyMember: false,
      listId,
      membersCount: currentCount + 1,
      member: {
        id: targetUser.id,
        nickname: targetUser.nickname,
        avatarSeed: targetUser.avatar_seed,
        avatarUrl: targetUser.avatar_url,
        bio: targetUser.bio,
        isOfficial: Boolean(targetUser.is_official),
        officialBadge: targetUser.official_badge,
        addedAt: nowIso,
      },
    },
    201,
  );
});

// DELETE /api/moderation-lists/:id/members/:userId - remove a member (owner only)
moderationListRoutes.delete('/:id/members/:userId', async (c) => {
  const user = await getSessionUser(c);
  if (!user) {
    return c.json({ error: '请先登录后再管理治理名单成员' }, 401);
  }

  const listId = c.req.param('id').trim();
  const targetUserId = c.req.param('userId').trim();
  if (!targetUserId) {
    return c.json({ error: '目标用户 ID 无效' }, 400);
  }

  const owned = await getOwnedModerationList(c.env.DB, listId, user.id);
  if (!owned.ok) {
    return c.json({ error: owned.error }, owned.status);
  }

  const nowIso = new Date().toISOString();
  await c.env.DB.batch([
    c.env.DB.prepare(
      'DELETE FROM moderation_list_members WHERE list_id = ? AND member_user_id = ?',
    ).bind(listId, targetUserId),
    c.env.DB.prepare(
      'UPDATE moderation_lists SET updated_at = ? WHERE id = ?',
    ).bind(nowIso, listId),
  ]);

  const countRow = await c.env.DB.prepare(
    'SELECT COUNT(*) AS cnt FROM moderation_list_members WHERE list_id = ?',
  )
    .bind(listId)
    .first<{ cnt: number }>();

  return c.json({
    ok: true,
    listId,
    userId: targetUserId,
    membersCount: Number(countRow?.cnt ?? 0),
  });
});

// PUT /api/moderation-lists/:id/subscription - subscribe or update actionMode (mute | block)
moderationListRoutes.put('/:id/subscription', async (c) => {
  const user = await getSessionUser(c);
  if (!user) {
    return c.json({ error: '请先登录后再订阅治理名单' }, 401);
  }

  const listId = c.req.param('id').trim();
  if (!listId) {
    return c.json({ error: '治理名单 ID 无效' }, 400);
  }

  const body = await c.req.json<{ actionMode?: unknown }>().catch(() => null);
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return c.json({ error: '请求格式错误' }, 400);
  }

  if (!isValidModerationListActionMode(body.actionMode)) {
    return c.json(
      { error: '订阅模式仅支持 mute（静音）或 block（拉黑）' },
      400,
    );
  }
  const actionMode = body.actionMode;

  const [listRes, existingSubRes, subCountRes] = await c.env.DB.batch([
    c.env.DB.prepare(
      'SELECT id FROM moderation_lists WHERE id = ? LIMIT 1',
    ).bind(listId),
    c.env.DB.prepare(
      `SELECT action_mode, created_at FROM moderation_list_subscriptions
       WHERE subscriber_id = ? AND list_id = ?
       LIMIT 1`,
    ).bind(user.id, listId),
    c.env.DB.prepare(
      'SELECT COUNT(*) AS cnt FROM moderation_list_subscriptions WHERE subscriber_id = ?',
    ).bind(user.id),
  ]);

  const listRow = listRes.results?.[0] as { id: string } | undefined;
  if (!listRow) {
    return c.json({ error: '治理名单不存在或已被删除' }, 404);
  }

  const existingSub = existingSubRes.results?.[0] as
    | { action_mode: string; created_at: string }
    | undefined;
  const currentSubCount = Number(
    (subCountRes.results?.[0] as { cnt: number } | undefined)?.cnt ?? 0,
  );

  if (
    !existingSub &&
    currentSubCount >= MAX_MODERATION_LIST_SUBSCRIPTIONS_PER_USER
  ) {
    return c.json(
      {
        error: `每位用户最多同时订阅 ${MAX_MODERATION_LIST_SUBSCRIPTIONS_PER_USER} 个治理名单`,
      },
      400,
    );
  }

  const nowIso = new Date().toISOString();
  // Pure dynamic overlay: never mutates user_blocks, user_mutes, or user_follows.
  await c.env.DB.prepare(
    `INSERT INTO moderation_list_subscriptions (subscriber_id, list_id, action_mode, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(subscriber_id, list_id) DO UPDATE SET
       action_mode = excluded.action_mode,
       updated_at = excluded.updated_at`,
  )
    .bind(user.id, listId, actionMode, nowIso, nowIso)
    .run();

  const subscribersRow = await c.env.DB.prepare(
    'SELECT COUNT(*) AS cnt FROM moderation_list_subscriptions WHERE list_id = ?',
  )
    .bind(listId)
    .first<{ cnt: number }>();

  return c.json({
    ok: true,
    listId,
    subscribed: true,
    actionMode,
    subscribersCount: Number(subscribersRow?.cnt ?? 0),
    createdAt: existingSub?.created_at ?? nowIso,
    updatedAt: nowIso,
  });
});

// DELETE /api/moderation-lists/:id/subscription - unsubscribe from a moderation list
moderationListRoutes.delete('/:id/subscription', async (c) => {
  const user = await getSessionUser(c);
  if (!user) {
    return c.json({ error: '请先登录后再取消订阅' }, 401);
  }

  const listId = c.req.param('id').trim();
  if (!listId) {
    return c.json({ error: '治理名单 ID 无效' }, 400);
  }

  await c.env.DB.prepare(
    'DELETE FROM moderation_list_subscriptions WHERE subscriber_id = ? AND list_id = ?',
  )
    .bind(user.id, listId)
    .run();

  const subscribersRow = await c.env.DB.prepare(
    'SELECT COUNT(*) AS cnt FROM moderation_list_subscriptions WHERE list_id = ?',
  )
    .bind(listId)
    .first<{ cnt: number }>();

  return c.json({
    ok: true,
    listId,
    subscribed: false,
    subscribersCount: Number(subscribersRow?.cnt ?? 0),
  });
});
