import type { D1Database } from '@cloudflare/workers-types';
import { Hono } from 'hono';
import { hasBlockBetween } from '../lib/safety';
import type { AppEnv } from '../types';
import { getSessionUser } from './auth';

export const MAX_LISTS_PER_USER = 20;
export const MAX_PINNED_LISTS_PER_USER = 8;
export const MAX_MEMBERS_PER_LIST = 200;
export const MIN_LIST_NAME_LENGTH = 1;
export const MAX_LIST_NAME_LENGTH = 30;
export const MAX_LIST_DESCRIPTION_LENGTH = 120;

export type UserListRepliesPolicy = 'followed' | 'list' | 'none';
export const DEFAULT_LIST_REPLIES_POLICY: UserListRepliesPolicy = 'list';
const VALID_LIST_REPLIES_POLICIES = new Set<UserListRepliesPolicy>([
  'followed',
  'list',
  'none',
]);

export function normalizeListRepliesPolicy(
  raw: string | null | undefined,
): UserListRepliesPolicy {
  if (raw && VALID_LIST_REPLIES_POLICIES.has(raw as UserListRepliesPolicy)) {
    return raw as UserListRepliesPolicy;
  }
  return DEFAULT_LIST_REPLIES_POLICY;
}

interface UserListRow {
  id: string;
  owner_id: string;
  name: string;
  description: string;
  is_pinned: number;
  pin_order: number;
  is_exclusive: number;
  replies_policy: string;
  created_at: string;
  updated_at: string;
  members_count?: number;
  is_member?: number;
}

interface UserListMemberRow {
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

function validateListName(
  raw: unknown,
): { ok: true; value: string } | { ok: false; error: string } {
  if (typeof raw !== 'string') {
    return { ok: false, error: '列表名称不能为空' };
  }
  const trimmed = raw.trim();
  const len = charLength(trimmed);
  if (len < MIN_LIST_NAME_LENGTH || len > MAX_LIST_NAME_LENGTH) {
    return {
      ok: false,
      error: `列表名称长度需在 ${MIN_LIST_NAME_LENGTH} 到 ${MAX_LIST_NAME_LENGTH} 个字符之间`,
    };
  }
  return { ok: true, value: trimmed };
}

function validateListDescription(
  raw: unknown,
): { ok: true; value: string } | { ok: false; error: string } {
  if (raw === undefined || raw === null) {
    return { ok: true, value: '' };
  }
  if (typeof raw !== 'string') {
    return { ok: false, error: '列表简介格式无效' };
  }
  const trimmed = raw.trim();
  if (charLength(trimmed) > MAX_LIST_DESCRIPTION_LENGTH) {
    return {
      ok: false,
      error: `列表简介不能超过 ${MAX_LIST_DESCRIPTION_LENGTH} 个字符`,
    };
  }
  return { ok: true, value: trimmed };
}

function validateListExclusive(
  raw: unknown,
): { ok: true; value: boolean | undefined } | { ok: false; error: string } {
  if (raw === undefined) {
    return { ok: true, value: undefined };
  }
  if (typeof raw !== 'boolean') {
    return { ok: false, error: '独占列表状态参数无效' };
  }
  return { ok: true, value: raw };
}

function validateListRepliesPolicy(
  raw: unknown,
):
  | { ok: true; value: UserListRepliesPolicy | undefined }
  | { ok: false; error: string } {
  if (raw === undefined) {
    return { ok: true, value: undefined };
  }
  if (
    typeof raw !== 'string' ||
    !VALID_LIST_REPLIES_POLICIES.has(raw as UserListRepliesPolicy)
  ) {
    return { ok: false, error: '列表回复显示策略参数无效' };
  }
  return { ok: true, value: raw as UserListRepliesPolicy };
}

function serializeList(row: UserListRow) {
  const base = {
    id: row.id,
    ownerId: row.owner_id,
    name: row.name,
    description: row.description ?? '',
    isPinned: Boolean(row.is_pinned),
    pinOrder: Number(row.pin_order ?? 0),
    isExclusive: Boolean(row.is_exclusive),
    repliesPolicy: normalizeListRepliesPolicy(row.replies_policy),
    membersCount: Number(row.members_count ?? 0),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
  if (row.is_member !== undefined) {
    return {
      ...base,
      isMember: Boolean(row.is_member),
    };
  }
  return base;
}

async function getOwnedList(
  db: D1Database,
  listId: string,
  ownerId: string,
): Promise<
  | { ok: true; list: UserListRow }
  | { ok: false; status: 403 | 404; error: string }
> {
  const row = await db
    .prepare(
      `SELECT ul.id, ul.owner_id, ul.name, ul.description, ul.is_pinned, ul.pin_order,
              ul.is_exclusive, ul.replies_policy, ul.created_at, ul.updated_at,
              (SELECT COUNT(*) FROM user_list_members ulm WHERE ulm.list_id = ul.id) AS members_count
       FROM user_lists ul
       WHERE ul.id = ?
       LIMIT 1`,
    )
    .bind(listId)
    .first<UserListRow>();

  if (!row) {
    return { ok: false, status: 404, error: '列表不存在' };
  }
  if (row.owner_id !== ownerId) {
    return { ok: false, status: 403, error: '无权访问或修改他人的私密列表' };
  }
  return { ok: true, list: row };
}

export const listRoutes = new Hono<AppEnv>();

// GET /api/lists - list current user's private lists (optionally annotated for a target memberUserId)
listRoutes.get('/', async (c) => {
  const user = await getSessionUser(c);
  if (!user) {
    return c.json({ error: '请先登录后再管理个人列表' }, 401);
  }

  const memberUserId = (c.req.query('memberUserId') || '').trim();

  if (memberUserId) {
    const res = await c.env.DB.prepare(
      `SELECT ul.id, ul.owner_id, ul.name, ul.description, ul.is_pinned, ul.pin_order,
              ul.is_exclusive, ul.replies_policy, ul.created_at, ul.updated_at,
              (SELECT COUNT(*) FROM user_list_members ulm WHERE ulm.list_id = ul.id) AS members_count,
              CASE WHEN EXISTS (
                SELECT 1 FROM user_list_members ulm2
                WHERE ulm2.list_id = ul.id AND ulm2.member_user_id = ?
              ) THEN 1 ELSE 0 END AS is_member
       FROM user_lists ul
       WHERE ul.owner_id = ?
       ORDER BY ul.is_pinned DESC, ul.pin_order ASC, ul.updated_at DESC, ul.created_at DESC`,
    )
      .bind(memberUserId, user.id)
      .all<UserListRow>();

    return c.json({
      lists: (res.results ?? []).map(serializeList),
    });
  }

  const res = await c.env.DB.prepare(
    `SELECT ul.id, ul.owner_id, ul.name, ul.description, ul.is_pinned, ul.pin_order,
            ul.is_exclusive, ul.replies_policy, ul.created_at, ul.updated_at,
            (SELECT COUNT(*) FROM user_list_members ulm WHERE ulm.list_id = ul.id) AS members_count
     FROM user_lists ul
     WHERE ul.owner_id = ?
     ORDER BY ul.is_pinned DESC, ul.pin_order ASC, ul.updated_at DESC, ul.created_at DESC`,
  )
    .bind(user.id)
    .all<UserListRow>();

  return c.json({
    lists: (res.results ?? []).map(serializeList),
  });
});

// GET /api/lists/memberships/:userId - query which of current user's lists contain target userId
listRoutes.get('/memberships/:userId', async (c) => {
  const user = await getSessionUser(c);
  if (!user) {
    return c.json({ error: '请先登录后再查看列表归属' }, 401);
  }

  const targetUserId = c.req.param('userId').trim();
  if (!targetUserId) {
    return c.json({ error: '目标用户 ID 无效' }, 400);
  }

  const res = await c.env.DB.prepare(
    `SELECT ul.id, ul.owner_id, ul.name, ul.description, ul.is_pinned, ul.pin_order,
            ul.is_exclusive, ul.replies_policy, ul.created_at, ul.updated_at,
            (SELECT COUNT(*) FROM user_list_members ulm WHERE ulm.list_id = ul.id) AS members_count,
            CASE WHEN EXISTS (
              SELECT 1 FROM user_list_members ulm2
              WHERE ulm2.list_id = ul.id AND ulm2.member_user_id = ?
            ) THEN 1 ELSE 0 END AS is_member
     FROM user_lists ul
     WHERE ul.owner_id = ?
     ORDER BY ul.is_pinned DESC, ul.pin_order ASC, ul.updated_at DESC, ul.created_at DESC`,
  )
    .bind(targetUserId, user.id)
    .all<UserListRow>();

  const rows = res.results ?? [];
  const lists = rows.map(serializeList);
  const listIds = rows
    .filter((row) => Boolean(row.is_member))
    .map((row) => row.id);

  return c.json({
    userId: targetUserId,
    listIds,
    lists,
  });
});

// POST /api/lists - create a private list
listRoutes.post('/', async (c) => {
  const user = await getSessionUser(c);
  if (!user) {
    return c.json({ error: '请先登录后再创建列表' }, 401);
  }

  const body = await c.req
    .json<{
      name?: unknown;
      description?: unknown;
      isExclusive?: unknown;
      repliesPolicy?: unknown;
    }>()
    .catch(() => null);
  if (!body || typeof body !== 'object') {
    return c.json({ error: '请求格式错误' }, 400);
  }

  const nameResult = validateListName(body.name);
  if (!nameResult.ok) {
    return c.json({ error: nameResult.error }, 400);
  }

  const descResult = validateListDescription(body.description);
  if (!descResult.ok) {
    return c.json({ error: descResult.error }, 400);
  }

  const exclusiveResult = validateListExclusive(body.isExclusive);
  if (!exclusiveResult.ok) {
    return c.json({ error: exclusiveResult.error }, 400);
  }

  const repliesPolicyResult = validateListRepliesPolicy(body.repliesPolicy);
  if (!repliesPolicyResult.ok) {
    return c.json({ error: repliesPolicyResult.error }, 400);
  }

  const isExclusive = exclusiveResult.value ?? false;
  const repliesPolicy =
    repliesPolicyResult.value ?? DEFAULT_LIST_REPLIES_POLICY;

  const countRow = await c.env.DB.prepare(
    'SELECT COUNT(*) AS cnt FROM user_lists WHERE owner_id = ?',
  )
    .bind(user.id)
    .first<{ cnt: number }>();

  if (Number(countRow?.cnt ?? 0) >= MAX_LISTS_PER_USER) {
    return c.json(
      { error: `每位用户最多创建 ${MAX_LISTS_PER_USER} 个私密列表` },
      400,
    );
  }

  const id = crypto.randomUUID();
  const now = new Date().toISOString();

  await c.env.DB.prepare(
    `INSERT INTO user_lists (id, owner_id, name, description, is_exclusive, replies_policy, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(
      id,
      user.id,
      nameResult.value,
      descResult.value,
      isExclusive ? 1 : 0,
      repliesPolicy,
      now,
      now,
    )
    .run();

  return c.json(
    {
      ok: true,
      list: {
        id,
        ownerId: user.id,
        name: nameResult.value,
        description: descResult.value,
        isPinned: false,
        pinOrder: 0,
        isExclusive,
        repliesPolicy,
        membersCount: 0,
        createdAt: now,
        updatedAt: now,
      },
    },
    201,
  );
});

// PUT /api/lists/pinned-order - atomically reorder pinned lists for current user
listRoutes.put('/pinned-order', async (c) => {
  const user = await getSessionUser(c);
  if (!user) {
    return c.json({ error: '请先登录后再调整固定列表顺序' }, 401);
  }

  const body = await c.req.json<{ listIds?: unknown }>().catch(() => null);
  if (!body || typeof body !== 'object' || !Array.isArray(body.listIds)) {
    return c.json({ error: '请求格式错误，请提供有序列表 ID 数组' }, 400);
  }

  const listIds: string[] = [];
  const seen = new Set<string>();
  for (const rawId of body.listIds) {
    if (typeof rawId !== 'string' || !rawId.trim()) {
      return c.json({ error: '列表 ID 格式无效' }, 400);
    }
    const id = rawId.trim();
    if (seen.has(id)) {
      return c.json({ error: '列表 ID 不能重复' }, 400);
    }
    seen.add(id);
    listIds.push(id);
  }

  if (listIds.length === 0) {
    return c.json({ error: '请至少提供一个需要排序的固定列表' }, 400);
  }

  if (listIds.length > MAX_PINNED_LISTS_PER_USER) {
    return c.json(
      { error: `最多同时固定 ${MAX_PINNED_LISTS_PER_USER} 个列表到首页顶栏` },
      400,
    );
  }

  const placeholders = listIds.map(() => '?').join(', ');
  const existingRes = await c.env.DB.prepare(
    `SELECT id, owner_id, is_pinned
     FROM user_lists
     WHERE id IN (${placeholders})`,
  )
    .bind(...listIds)
    .all<{ id: string; owner_id: string; is_pinned: number }>();

  const rows = existingRes.results ?? [];
  for (const row of rows) {
    if (row.owner_id !== user.id) {
      return c.json({ error: '无权访问或修改他人的私密列表' }, 403);
    }
  }
  if (rows.length !== listIds.length) {
    return c.json({ error: '部分列表不存在' }, 404);
  }
  for (const row of rows) {
    if (!row.is_pinned) {
      return c.json({ error: '仅支持对已固定到首页的列表进行排序' }, 400);
    }
  }

  await c.env.DB.batch(
    listIds.map((id, idx) =>
      c.env.DB.prepare(
        `UPDATE user_lists
         SET pin_order = ?
         WHERE id = ? AND owner_id = ? AND is_pinned = 1`,
      ).bind(idx + 1, id, user.id),
    ),
  );

  const updatedRes = await c.env.DB.prepare(
    `SELECT ul.id, ul.owner_id, ul.name, ul.description, ul.is_pinned, ul.pin_order,
            ul.is_exclusive, ul.replies_policy, ul.created_at, ul.updated_at,
            (SELECT COUNT(*) FROM user_list_members ulm WHERE ulm.list_id = ul.id) AS members_count
     FROM user_lists ul
     WHERE ul.owner_id = ?
     ORDER BY ul.is_pinned DESC, ul.pin_order ASC, ul.updated_at DESC, ul.created_at DESC`,
  )
    .bind(user.id)
    .all<UserListRow>();

  return c.json({
    ok: true,
    lists: (updatedRes.results ?? []).map(serializeList),
  });
});

// PATCH /api/lists/:id - update list name, description, isPinned, pinOrder, isExclusive, and/or repliesPolicy
listRoutes.patch('/:id', async (c) => {
  const user = await getSessionUser(c);
  if (!user) {
    return c.json({ error: '请先登录后再编辑列表' }, 401);
  }

  const listId = c.req.param('id').trim();
  const owned = await getOwnedList(c.env.DB, listId, user.id);
  if (!owned.ok) {
    return c.json({ error: owned.error }, owned.status);
  }

  const body = await c.req
    .json<{
      name?: unknown;
      description?: unknown;
      isPinned?: unknown;
      pinOrder?: unknown;
      isExclusive?: unknown;
      repliesPolicy?: unknown;
    }>()
    .catch(() => null);
  if (!body || typeof body !== 'object') {
    return c.json({ error: '请求格式错误' }, 400);
  }

  let nextName = owned.list.name;
  let nextDescription = owned.list.description ?? '';

  if (body.name !== undefined) {
    const nameResult = validateListName(body.name);
    if (!nameResult.ok) {
      return c.json({ error: nameResult.error }, 400);
    }
    nextName = nameResult.value;
  }

  if (body.description !== undefined) {
    const descResult = validateListDescription(body.description);
    if (!descResult.ok) {
      return c.json({ error: descResult.error }, 400);
    }
    nextDescription = descResult.value;
  }

  if (body.isPinned !== undefined && typeof body.isPinned !== 'boolean') {
    return c.json({ error: '固定状态参数无效' }, 400);
  }

  const exclusiveResult = validateListExclusive(body.isExclusive);
  if (!exclusiveResult.ok) {
    return c.json({ error: exclusiveResult.error }, 400);
  }

  const repliesPolicyResult = validateListRepliesPolicy(body.repliesPolicy);
  if (!repliesPolicyResult.ok) {
    return c.json({ error: repliesPolicyResult.error }, 400);
  }

  let explicitPinOrder: number | undefined;
  if (body.pinOrder !== undefined) {
    if (
      typeof body.pinOrder !== 'number' ||
      !Number.isInteger(body.pinOrder) ||
      body.pinOrder < 0
    ) {
      return c.json({ error: '固定排序值必须为非负整数' }, 400);
    }
    explicitPinOrder = body.pinOrder;
  }

  const wasPinned = Boolean(owned.list.is_pinned);
  const nextPinned = body.isPinned !== undefined ? body.isPinned : wasPinned;
  let nextPinOrder = Number(owned.list.pin_order ?? 0);
  const nextExclusive =
    exclusiveResult.value !== undefined
      ? exclusiveResult.value
      : Boolean(owned.list.is_exclusive);
  const nextRepliesPolicy =
    repliesPolicyResult.value !== undefined
      ? repliesPolicyResult.value
      : normalizeListRepliesPolicy(owned.list.replies_policy);

  if (!wasPinned && nextPinned) {
    const pinStats = await c.env.DB.prepare(
      `SELECT COUNT(*) AS pinned_count, COALESCE(MAX(pin_order), 0) AS max_pin_order
       FROM user_lists
       WHERE owner_id = ? AND is_pinned = 1`,
    )
      .bind(user.id)
      .first<{ pinned_count: number; max_pin_order: number }>();

    if (Number(pinStats?.pinned_count ?? 0) >= MAX_PINNED_LISTS_PER_USER) {
      return c.json(
        { error: `最多同时固定 ${MAX_PINNED_LISTS_PER_USER} 个列表到首页顶栏` },
        400,
      );
    }

    nextPinOrder =
      explicitPinOrder !== undefined
        ? explicitPinOrder
        : Number(pinStats?.max_pin_order ?? 0) + 1;
  } else if (!nextPinned) {
    nextPinOrder = 0;
  } else if (explicitPinOrder !== undefined) {
    nextPinOrder = explicitPinOrder;
  }

  const now = new Date().toISOString();
  await c.env.DB.prepare(
    `UPDATE user_lists
     SET name = ?, description = ?, is_pinned = ?, pin_order = ?, is_exclusive = ?, replies_policy = ?, updated_at = ?
     WHERE id = ? AND owner_id = ?`,
  )
    .bind(
      nextName,
      nextDescription,
      nextPinned ? 1 : 0,
      nextPinOrder,
      nextExclusive ? 1 : 0,
      nextRepliesPolicy,
      now,
      listId,
      user.id,
    )
    .run();

  return c.json({
    ok: true,
    list: {
      id: owned.list.id,
      ownerId: owned.list.owner_id,
      name: nextName,
      description: nextDescription,
      isPinned: nextPinned,
      pinOrder: nextPinOrder,
      isExclusive: nextExclusive,
      repliesPolicy: nextRepliesPolicy,
      membersCount: Number(owned.list.members_count ?? 0),
      createdAt: owned.list.created_at,
      updatedAt: now,
    },
  });
});

// DELETE /api/lists/:id - delete list and cascade-clean user_list_members (never touches user_follows)
listRoutes.delete('/:id', async (c) => {
  const user = await getSessionUser(c);
  if (!user) {
    return c.json({ error: '请先登录后再删除列表' }, 401);
  }

  const listId = c.req.param('id').trim();
  const owned = await getOwnedList(c.env.DB, listId, user.id);
  if (!owned.ok) {
    return c.json({ error: owned.error }, owned.status);
  }

  await c.env.DB.batch([
    c.env.DB.prepare('DELETE FROM user_list_members WHERE list_id = ?').bind(
      listId,
    ),
    c.env.DB.prepare(
      'DELETE FROM user_lists WHERE id = ? AND owner_id = ?',
    ).bind(listId, user.id),
  ]);

  return c.json({ ok: true });
});

// GET /api/lists/:id/members - list members of an owned list
listRoutes.get('/:id/members', async (c) => {
  const user = await getSessionUser(c);
  if (!user) {
    return c.json({ error: '请先登录后再查看列表成员' }, 401);
  }

  const listId = c.req.param('id').trim();
  const owned = await getOwnedList(c.env.DB, listId, user.id);
  if (!owned.ok) {
    return c.json({ error: owned.error }, owned.status);
  }

  const res = await c.env.DB.prepare(
    `SELECT u.id, u.nickname, u.avatar_seed,
            COALESCE(up.avatar_url, '') AS avatar_url,
            COALESCE(up.bio, '') AS bio,
            CASE WHEN oa.user_id IS NOT NULL THEN 1 ELSE 0 END AS is_official,
            COALESCE(oa.badge_label, '') AS official_badge,
            ulm.added_at
     FROM user_list_members ulm
     JOIN users u ON u.id = ulm.member_user_id
     LEFT JOIN user_profiles up ON up.user_id = u.id
     LEFT JOIN official_accounts oa ON oa.user_id = u.id
     WHERE ulm.list_id = ?
     ORDER BY ulm.added_at DESC`,
  )
    .bind(listId)
    .all<UserListMemberRow>();

  const members = (res.results ?? []).map((row) => ({
    id: row.id,
    nickname: row.nickname,
    avatarSeed: row.avatar_seed,
    avatarUrl: row.avatar_url || '',
    bio: row.bio || '',
    isOfficial: Boolean(row.is_official),
    officialBadge: row.official_badge || (row.is_official ? '官方' : ''),
    addedAt: row.added_at,
  }));

  return c.json({
    list: serializeList(owned.list),
    members,
  });
});

// POST /api/lists/:id/members - add a user to an owned list (no notification sent)
listRoutes.post('/:id/members', async (c) => {
  const user = await getSessionUser(c);
  if (!user) {
    return c.json({ error: '请先登录后再添加列表成员' }, 401);
  }

  const listId = c.req.param('id').trim();
  const owned = await getOwnedList(c.env.DB, listId, user.id);
  if (!owned.ok) {
    return c.json({ error: owned.error }, owned.status);
  }

  const body = await c.req.json<{ userId?: unknown }>().catch(() => null);
  const targetUserId =
    body && typeof body.userId === 'string' ? body.userId.trim() : '';
  if (!targetUserId) {
    return c.json({ error: '请提供有效的目标用户 ID' }, 400);
  }

  const targetUser = await c.env.DB.prepare(
    'SELECT id FROM users WHERE id = ? LIMIT 1',
  )
    .bind(targetUserId)
    .first<{ id: string }>();
  if (!targetUser) {
    return c.json({ error: '目标用户不存在' }, 404);
  }

  const blocked = await hasBlockBetween(c.env.DB, user.id, targetUserId);
  if (blocked) {
    return c.json({ error: '无法将已拉黑或拉黑您的用户加入列表' }, 403);
  }

  const existing = await c.env.DB.prepare(
    'SELECT 1 AS ok FROM user_list_members WHERE list_id = ? AND member_user_id = ? LIMIT 1',
  )
    .bind(listId, targetUserId)
    .first<{ ok: number }>();

  if (existing?.ok) {
    return c.json({
      ok: true,
      added: false,
      membersCount: Number(owned.list.members_count ?? 0),
    });
  }

  if (Number(owned.list.members_count ?? 0) >= MAX_MEMBERS_PER_LIST) {
    return c.json(
      { error: `单个列表最多包含 ${MAX_MEMBERS_PER_LIST} 名成员` },
      400,
    );
  }

  const now = new Date().toISOString();
  await c.env.DB.batch([
    c.env.DB.prepare(
      `INSERT OR IGNORE INTO user_list_members (list_id, member_user_id, added_at)
       VALUES (?, ?, ?)`,
    ).bind(listId, targetUserId, now),
    c.env.DB.prepare(
      'UPDATE user_lists SET updated_at = ? WHERE id = ? AND owner_id = ?',
    ).bind(now, listId, user.id),
  ]);

  const updatedCountRow = await c.env.DB.prepare(
    'SELECT COUNT(*) AS cnt FROM user_list_members WHERE list_id = ?',
  )
    .bind(listId)
    .first<{ cnt: number }>();

  return c.json({
    ok: true,
    added: true,
    membersCount: Number(updatedCountRow?.cnt ?? 0),
  });
});

// DELETE /api/lists/:id/members/:userId - remove a user from an owned list (no notification sent)
listRoutes.delete('/:id/members/:userId', async (c) => {
  const user = await getSessionUser(c);
  if (!user) {
    return c.json({ error: '请先登录后再移除列表成员' }, 401);
  }

  const listId = c.req.param('id').trim();
  const targetUserId = c.req.param('userId').trim();
  if (!targetUserId) {
    return c.json({ error: '目标用户 ID 无效' }, 400);
  }

  const owned = await getOwnedList(c.env.DB, listId, user.id);
  if (!owned.ok) {
    return c.json({ error: owned.error }, owned.status);
  }

  const now = new Date().toISOString();
  const [deleteRes] = await c.env.DB.batch([
    c.env.DB.prepare(
      'DELETE FROM user_list_members WHERE list_id = ? AND member_user_id = ?',
    ).bind(listId, targetUserId),
    c.env.DB.prepare(
      'UPDATE user_lists SET updated_at = ? WHERE id = ? AND owner_id = ?',
    ).bind(now, listId, user.id),
  ]);

  const removed = Number(deleteRes.meta?.changes ?? 0) > 0;
  const updatedCountRow = await c.env.DB.prepare(
    'SELECT COUNT(*) AS cnt FROM user_list_members WHERE list_id = ?',
  )
    .bind(listId)
    .first<{ cnt: number }>();

  return c.json({
    ok: true,
    removed,
    membersCount: Number(updatedCountRow?.cnt ?? 0),
  });
});
