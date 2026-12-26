import type {
  D1Database,
  D1PreparedStatement,
} from '@cloudflare/workers-types';
import { Hono } from 'hono';
import { hasBlockBetween } from '../lib/safety';
import type { AppEnv } from '../types';
import { getSessionUser } from './auth';

export const MAX_LISTS_PER_USER = 20;
export const MAX_PINNED_LISTS_PER_USER = 8;
export const MAX_MEMBERS_PER_LIST = 200;
export const MAX_SUBSCRIBED_LISTS_PER_USER = 50;
export const MIN_LIST_NAME_LENGTH = 1;
export const MAX_LIST_NAME_LENGTH = 30;
export const MAX_LIST_DESCRIPTION_LENGTH = 120;

export type UserListVisibility = 'private' | 'unlisted' | 'public';
export const DEFAULT_LIST_VISIBILITY: UserListVisibility = 'private';
const VALID_LIST_VISIBILITIES = new Set<UserListVisibility>([
  'private',
  'unlisted',
  'public',
]);

export function normalizeListVisibility(
  raw: string | null | undefined,
): UserListVisibility {
  if (raw && VALID_LIST_VISIBILITIES.has(raw as UserListVisibility)) {
    return raw as UserListVisibility;
  }
  return DEFAULT_LIST_VISIBILITY;
}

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
  visibility?: string;
  is_pinned: number;
  pin_order: number;
  is_exclusive: number;
  replies_policy: string;
  created_at: string;
  updated_at: string;
  members_count?: number;
  subscribers_count?: number;
  is_member?: number;
  owner_nickname?: string | null;
  owner_avatar_seed?: string | null;
  owner_avatar_url?: string | null;
  owner_bio?: string | null;
  owner_is_official?: number | null;
  owner_official_badge?: string | null;
  subscription_is_pinned?: number | null;
  subscription_pinned_order?: number | null;
  subscription_created_at?: string | null;
  subscription_updated_at?: string | null;
}

interface UserListMemberRow {
  id: string;
  nickname: string;
  avatar_seed: string;
  avatar_url: string;
  bio: string;
  is_private?: number;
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

function validateListVisibility(
  raw: unknown,
):
  | { ok: true; value: UserListVisibility | undefined }
  | { ok: false; error: string } {
  if (raw === undefined) {
    return { ok: true, value: undefined };
  }
  if (
    typeof raw !== 'string' ||
    !VALID_LIST_VISIBILITIES.has(raw as UserListVisibility)
  ) {
    return { ok: false, error: '列表可见性参数无效' };
  }
  return { ok: true, value: raw as UserListVisibility };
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

function serializeList(
  row: UserListRow,
  viewerId?: string | null,
  options?: { asSubscription?: boolean },
) {
  const isOwner = Boolean(viewerId && row.owner_id === viewerId);
  const hasSubscription = Boolean(row.subscription_created_at);
  const subscription = hasSubscription
    ? {
        isPinned: Boolean(row.subscription_is_pinned),
        pinOrder: Number(row.subscription_pinned_order ?? 0),
        createdAt: row.subscription_created_at ?? row.created_at,
        updatedAt: row.subscription_updated_at ?? row.updated_at,
      }
    : null;

  const isPinned = options?.asSubscription
    ? Boolean(row.subscription_is_pinned)
    : isOwner
      ? Boolean(row.is_pinned)
      : Boolean(row.subscription_is_pinned);
  const pinOrder = options?.asSubscription
    ? Number(row.subscription_pinned_order ?? 0)
    : isOwner
      ? Number(row.pin_order ?? 0)
      : Number(row.subscription_pinned_order ?? 0);

  const base = {
    id: row.id,
    ownerId: row.owner_id,
    name: row.name,
    description: row.description ?? '',
    visibility: normalizeListVisibility(row.visibility),
    isPinned,
    pinOrder,
    isExclusive: Boolean(row.is_exclusive),
    repliesPolicy: normalizeListRepliesPolicy(row.replies_policy),
    membersCount: Number(row.members_count ?? 0),
    subscribersCount: Number(row.subscribers_count ?? 0),
    sharePath: `/lists/${encodeURIComponent(row.id)}`,
    ...(viewerId !== undefined
      ? {
          isOwner,
          isSubscribed: hasSubscription,
          subscription,
        }
      : {}),
    ...(row.owner_nickname !== undefined && row.owner_nickname !== null
      ? {
          owner: {
            id: row.owner_id,
            nickname: row.owner_nickname || '社区用户',
            avatarSeed: row.owner_avatar_seed || row.owner_id,
            avatarUrl: row.owner_avatar_url || '',
            bio: row.owner_bio ?? '',
            isOfficial: Boolean(row.owner_is_official),
            officialBadge:
              row.owner_official_badge || (row.owner_is_official ? '官方' : ''),
          },
        }
      : {}),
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

const LIST_OWNER_JOIN_COLUMNS = `
  COALESCE(u.nickname, '社区用户') AS owner_nickname,
  COALESCE(u.avatar_seed, ul.owner_id) AS owner_avatar_seed,
  COALESCE(up.avatar_url, '') AS owner_avatar_url,
  COALESCE(up.bio, '') AS owner_bio,
  CASE WHEN oa.user_id IS NOT NULL THEN 1 ELSE 0 END AS owner_is_official,
  COALESCE(oa.badge_label, '') AS owner_official_badge`;

const LIST_OWNER_JOINS = `
  JOIN users u ON u.id = ul.owner_id AND u.status = 'active'
  LEFT JOIN user_profiles up ON up.user_id = ul.owner_id
  LEFT JOIN official_accounts oa ON oa.user_id = ul.owner_id`;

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
      `SELECT ul.id, ul.owner_id, ul.name, ul.description, ul.visibility, ul.is_pinned, ul.pin_order,
              ul.is_exclusive, ul.replies_policy, ul.created_at, ul.updated_at,
              (SELECT COUNT(*) FROM user_list_members ulm WHERE ulm.list_id = ul.id) AS members_count,
              (SELECT COUNT(*) FROM user_list_subscriptions uls WHERE uls.list_id = ul.id) AS subscribers_count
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

async function getAccessibleList(
  db: D1Database,
  listId: string,
  viewerId: string | null,
): Promise<
  | { ok: true; list: UserListRow; isOwner: boolean }
  | { ok: false; status: 403 | 404; error: string }
> {
  const row = viewerId
    ? await db
        .prepare(
          `SELECT ul.id, ul.owner_id, ul.name, ul.description, ul.visibility, ul.is_pinned, ul.pin_order,
                  ul.is_exclusive, ul.replies_policy, ul.created_at, ul.updated_at,
                  (SELECT COUNT(*) FROM user_list_members ulm WHERE ulm.list_id = ul.id) AS members_count,
                  (SELECT COUNT(*) FROM user_list_subscriptions uls WHERE uls.list_id = ul.id) AS subscribers_count,
                  ${LIST_OWNER_JOIN_COLUMNS},
                  sub.is_pinned AS subscription_is_pinned,
                  sub.pinned_order AS subscription_pinned_order,
                  sub.created_at AS subscription_created_at,
                  sub.updated_at AS subscription_updated_at
           FROM user_lists ul
           ${LIST_OWNER_JOINS}
           LEFT JOIN user_list_subscriptions sub
             ON sub.list_id = ul.id AND sub.subscriber_id = ?
           WHERE ul.id = ?
           LIMIT 1`,
        )
        .bind(viewerId, listId)
        .first<UserListRow>()
    : await db
        .prepare(
          `SELECT ul.id, ul.owner_id, ul.name, ul.description, ul.visibility, ul.is_pinned, ul.pin_order,
                  ul.is_exclusive, ul.replies_policy, ul.created_at, ul.updated_at,
                  (SELECT COUNT(*) FROM user_list_members ulm WHERE ulm.list_id = ul.id) AS members_count,
                  (SELECT COUNT(*) FROM user_list_subscriptions uls WHERE uls.list_id = ul.id) AS subscribers_count,
                  ${LIST_OWNER_JOIN_COLUMNS}
           FROM user_lists ul
           ${LIST_OWNER_JOINS}
           WHERE ul.id = ?
           LIMIT 1`,
        )
        .bind(listId)
        .first<UserListRow>();

  if (!row) {
    return { ok: false, status: 404, error: '列表不存在' };
  }

  const isOwner = Boolean(viewerId && row.owner_id === viewerId);
  if (isOwner) {
    return { ok: true, list: row, isOwner: true };
  }

  const visibility = normalizeListVisibility(row.visibility);
  if (visibility === 'private') {
    return { ok: false, status: 403, error: '无权访问该私密列表' };
  }

  if (viewerId) {
    const blocked = await hasBlockBetween(db, viewerId, row.owner_id);
    if (blocked) {
      return { ok: false, status: 403, error: '由于拉黑关系，无法访问该列表' };
    }
  }

  return { ok: true, list: row, isOwner: false };
}

async function querySubscribedListsForUser(
  db: D1Database,
  userId: string,
): Promise<UserListRow[]> {
  const res = await db
    .prepare(
      `SELECT ul.id, ul.owner_id, ul.name, ul.description, ul.visibility, ul.is_pinned, ul.pin_order,
              ul.is_exclusive, ul.replies_policy, ul.created_at, ul.updated_at,
              (SELECT COUNT(*) FROM user_list_members ulm WHERE ulm.list_id = ul.id) AS members_count,
              (SELECT COUNT(*) FROM user_list_subscriptions uls2 WHERE uls2.list_id = ul.id) AS subscribers_count,
              ${LIST_OWNER_JOIN_COLUMNS},
              sub.is_pinned AS subscription_is_pinned,
              sub.pinned_order AS subscription_pinned_order,
              sub.created_at AS subscription_created_at,
              sub.updated_at AS subscription_updated_at
       FROM user_list_subscriptions sub
       JOIN user_lists ul ON ul.id = sub.list_id
       ${LIST_OWNER_JOINS}
       WHERE sub.subscriber_id = ?
         AND ul.visibility IN ('public', 'unlisted')
         AND NOT EXISTS (
           SELECT 1 FROM user_blocks ub
           WHERE (ub.blocker_id = ? AND ub.blocked_id = ul.owner_id)
              OR (ub.blocker_id = ul.owner_id AND ub.blocked_id = ?)
         )
       ORDER BY sub.is_pinned DESC, sub.pinned_order ASC, sub.updated_at DESC, sub.created_at DESC`,
    )
    .bind(userId, userId, userId)
    .all<UserListRow>();

  return res.results ?? [];
}

async function getCombinedPinStats(
  db: D1Database,
  userId: string,
): Promise<{ pinnedCount: number; maxPinOrder: number }> {
  const [ownedRes, subRes] = await db.batch([
    db
      .prepare(
        `SELECT COUNT(*) AS pinned_count, COALESCE(MAX(pin_order), 0) AS max_pin_order
         FROM user_lists
         WHERE owner_id = ? AND is_pinned = 1`,
      )
      .bind(userId),
    db
      .prepare(
        `SELECT COUNT(*) AS pinned_count, COALESCE(MAX(sub.pinned_order), 0) AS max_pin_order
         FROM user_list_subscriptions sub
         JOIN user_lists ul ON ul.id = sub.list_id
         JOIN users u ON u.id = ul.owner_id AND u.status = 'active'
         WHERE sub.subscriber_id = ?
           AND sub.is_pinned = 1
           AND ul.visibility IN ('public', 'unlisted')
           AND NOT EXISTS (
             SELECT 1 FROM user_blocks ub
             WHERE (ub.blocker_id = ? AND ub.blocked_id = ul.owner_id)
                OR (ub.blocker_id = ul.owner_id AND ub.blocked_id = ?)
           )`,
      )
      .bind(userId, userId, userId),
  ]);

  const ownedRow = ownedRes?.results?.[0] as
    | { pinned_count?: number; max_pin_order?: number }
    | undefined;
  const subRow = subRes?.results?.[0] as
    | { pinned_count?: number; max_pin_order?: number }
    | undefined;

  const pinnedCount =
    Number(ownedRow?.pinned_count ?? 0) + Number(subRow?.pinned_count ?? 0);
  const maxPinOrder = Math.max(
    Number(ownedRow?.max_pin_order ?? 0),
    Number(subRow?.max_pin_order ?? 0),
  );

  return { pinnedCount, maxPinOrder };
}

export const listRoutes = new Hono<AppEnv>();

// GET /api/lists - list current user's lists (or public lists for ?userId=...)
listRoutes.get('/', async (c) => {
  const targetUserId = (c.req.query('userId') || '').trim();
  const user = await getSessionUser(c);

  // Public directory query for a specific user's public lists (guests & logged-in users allowed)
  if (targetUserId) {
    if (user && user.id !== targetUserId) {
      const blocked = await hasBlockBetween(c.env.DB, user.id, targetUserId);
      if (blocked) {
        return c.json({ lists: [] });
      }
    }

    const res = user
      ? await c.env.DB.prepare(
          `SELECT ul.id, ul.owner_id, ul.name, ul.description, ul.visibility, ul.is_pinned, ul.pin_order,
                  ul.is_exclusive, ul.replies_policy, ul.created_at, ul.updated_at,
                  (SELECT COUNT(*) FROM user_list_members ulm WHERE ulm.list_id = ul.id) AS members_count,
                  (SELECT COUNT(*) FROM user_list_subscriptions uls WHERE uls.list_id = ul.id) AS subscribers_count,
                  ${LIST_OWNER_JOIN_COLUMNS},
                  sub.is_pinned AS subscription_is_pinned,
                  sub.pinned_order AS subscription_pinned_order,
                  sub.created_at AS subscription_created_at,
                  sub.updated_at AS subscription_updated_at
           FROM user_lists ul
           ${LIST_OWNER_JOINS}
           LEFT JOIN user_list_subscriptions sub
             ON sub.list_id = ul.id AND sub.subscriber_id = ?
           WHERE ul.owner_id = ? AND ul.visibility = 'public'
           ORDER BY ul.updated_at DESC, ul.created_at DESC`,
        )
          .bind(user.id, targetUserId)
          .all<UserListRow>()
      : await c.env.DB.prepare(
          `SELECT ul.id, ul.owner_id, ul.name, ul.description, ul.visibility, ul.is_pinned, ul.pin_order,
                  ul.is_exclusive, ul.replies_policy, ul.created_at, ul.updated_at,
                  (SELECT COUNT(*) FROM user_list_members ulm WHERE ulm.list_id = ul.id) AS members_count,
                  (SELECT COUNT(*) FROM user_list_subscriptions uls WHERE uls.list_id = ul.id) AS subscribers_count,
                  ${LIST_OWNER_JOIN_COLUMNS}
           FROM user_lists ul
           ${LIST_OWNER_JOINS}
           WHERE ul.owner_id = ? AND ul.visibility = 'public'
           ORDER BY ul.updated_at DESC, ul.created_at DESC`,
        )
          .bind(targetUserId)
          .all<UserListRow>();

    return c.json({
      lists: (res.results ?? []).map((row) =>
        serializeList(row, user?.id ?? null),
      ),
    });
  }

  if (!user) {
    return c.json({ error: '请先登录后再管理个人列表' }, 401);
  }

  const memberUserId = (c.req.query('memberUserId') || '').trim();

  if (memberUserId) {
    const res = await c.env.DB.prepare(
      `SELECT ul.id, ul.owner_id, ul.name, ul.description, ul.visibility, ul.is_pinned, ul.pin_order,
              ul.is_exclusive, ul.replies_policy, ul.created_at, ul.updated_at,
              (SELECT COUNT(*) FROM user_list_members ulm WHERE ulm.list_id = ul.id) AS members_count,
              (SELECT COUNT(*) FROM user_list_subscriptions uls WHERE uls.list_id = ul.id) AS subscribers_count,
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
      lists: (res.results ?? []).map((row) => serializeList(row, user.id)),
    });
  }

  const [ownedRes, subscribedRows] = await Promise.all([
    c.env.DB.prepare(
      `SELECT ul.id, ul.owner_id, ul.name, ul.description, ul.visibility, ul.is_pinned, ul.pin_order,
              ul.is_exclusive, ul.replies_policy, ul.created_at, ul.updated_at,
              (SELECT COUNT(*) FROM user_list_members ulm WHERE ulm.list_id = ul.id) AS members_count,
              (SELECT COUNT(*) FROM user_list_subscriptions uls WHERE uls.list_id = ul.id) AS subscribers_count
       FROM user_lists ul
       WHERE ul.owner_id = ?
       ORDER BY ul.is_pinned DESC, ul.pin_order ASC, ul.updated_at DESC, ul.created_at DESC`,
    )
      .bind(user.id)
      .all<UserListRow>(),
    querySubscribedListsForUser(c.env.DB, user.id),
  ]);

  return c.json({
    lists: (ownedRes.results ?? []).map((row) => serializeList(row, user.id)),
    subscribedLists: subscribedRows.map((row) =>
      serializeList(row, user.id, { asSubscription: true }),
    ),
  });
});

// GET /api/lists/subscriptions - list current user's accessible subscribed lists
listRoutes.get('/subscriptions', async (c) => {
  const user = await getSessionUser(c);
  if (!user) {
    return c.json({ error: '请先登录后再查看已订阅列表' }, 401);
  }

  const rows = await querySubscribedListsForUser(c.env.DB, user.id);
  return c.json({
    lists: rows.map((row) =>
      serializeList(row, user.id, { asSubscription: true }),
    ),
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
    `SELECT ul.id, ul.owner_id, ul.name, ul.description, ul.visibility, ul.is_pinned, ul.pin_order,
            ul.is_exclusive, ul.replies_policy, ul.created_at, ul.updated_at,
            (SELECT COUNT(*) FROM user_list_members ulm WHERE ulm.list_id = ul.id) AS members_count,
            (SELECT COUNT(*) FROM user_list_subscriptions uls WHERE uls.list_id = ul.id) AS subscribers_count,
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
  const lists = rows.map((row) => serializeList(row, user.id));
  const listIds = rows
    .filter((row) => Boolean(row.is_member))
    .map((row) => row.id);

  return c.json({
    userId: targetUserId,
    listIds,
    lists,
  });
});

// POST /api/lists - create a user list (defaults to private)
listRoutes.post('/', async (c) => {
  const user = await getSessionUser(c);
  if (!user) {
    return c.json({ error: '请先登录后再创建列表' }, 401);
  }

  const body = await c.req
    .json<{
      name?: unknown;
      description?: unknown;
      visibility?: unknown;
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

  const visibilityResult = validateListVisibility(body.visibility);
  if (!visibilityResult.ok) {
    return c.json({ error: visibilityResult.error }, 400);
  }

  const exclusiveResult = validateListExclusive(body.isExclusive);
  if (!exclusiveResult.ok) {
    return c.json({ error: exclusiveResult.error }, 400);
  }

  const repliesPolicyResult = validateListRepliesPolicy(body.repliesPolicy);
  if (!repliesPolicyResult.ok) {
    return c.json({ error: repliesPolicyResult.error }, 400);
  }

  const visibility = visibilityResult.value ?? DEFAULT_LIST_VISIBILITY;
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
      { error: `每位用户最多创建 ${MAX_LISTS_PER_USER} 个列表` },
      400,
    );
  }

  const id = crypto.randomUUID();
  const now = new Date().toISOString();

  await c.env.DB.prepare(
    `INSERT INTO user_lists (id, owner_id, name, description, visibility, is_exclusive, replies_policy, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(
      id,
      user.id,
      nameResult.value,
      descResult.value,
      visibility,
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
        visibility,
        isPinned: false,
        pinOrder: 0,
        isExclusive,
        repliesPolicy,
        membersCount: 0,
        subscribersCount: 0,
        sharePath: `/lists/${encodeURIComponent(id)}`,
        isOwner: true,
        isSubscribed: false,
        subscription: null,
        createdAt: now,
        updatedAt: now,
      },
    },
    201,
  );
});

// PUT /api/lists/pinned-order - atomically reorder pinned lists (owned and/or subscribed) for current user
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
  const listsRes = await c.env.DB.prepare(
    `SELECT ul.id, ul.owner_id, ul.visibility, ul.is_pinned,
            uls.list_id AS sub_list_id, uls.is_pinned AS sub_is_pinned
     FROM user_lists ul
     LEFT JOIN user_list_subscriptions uls
       ON uls.list_id = ul.id AND uls.subscriber_id = ?
     WHERE ul.id IN (${placeholders})`,
  )
    .bind(user.id, ...listIds)
    .all<{
      id: string;
      owner_id: string;
      visibility: string;
      is_pinned: number;
      sub_list_id: string | null;
      sub_is_pinned: number | null;
    }>();

  const listRows = listsRes.results ?? [];
  const listById = new Map(listRows.map((row) => [row.id, row]));

  const ownedOrderIds = new Set<string>();
  const subOrderIds = new Set<string>();

  for (const id of listIds) {
    const row = listById.get(id);
    if (!row) {
      return c.json({ error: '部分列表不存在' }, 404);
    }
    if (row.owner_id === user.id) {
      if (!row.is_pinned) {
        return c.json({ error: '仅支持对已固定到首页的列表进行排序' }, 400);
      }
      ownedOrderIds.add(id);
    } else {
      if (!row.sub_list_id) {
        return c.json({ error: '无权访问或修改他人的私密列表' }, 403);
      }
      if (normalizeListVisibility(row.visibility) === 'private') {
        return c.json({ error: '无权访问该私密列表' }, 403);
      }
      if (!row.sub_is_pinned) {
        return c.json({ error: '仅支持对已固定到首页的列表进行排序' }, 400);
      }
      subOrderIds.add(id);
    }
  }

  const batchUpdates: D1PreparedStatement[] = listIds.map((id, idx) =>
    ownedOrderIds.has(id)
      ? c.env.DB.prepare(
          `UPDATE user_lists
           SET pin_order = ?
           WHERE id = ? AND owner_id = ? AND is_pinned = 1`,
        ).bind(idx + 1, id, user.id)
      : c.env.DB.prepare(
          `UPDATE user_list_subscriptions
           SET pinned_order = ?
           WHERE list_id = ? AND subscriber_id = ? AND is_pinned = 1`,
        ).bind(idx + 1, id, user.id),
  );

  await c.env.DB.batch(batchUpdates);

  const [updatedOwnedRes, updatedSubRows] = await Promise.all([
    c.env.DB.prepare(
      `SELECT ul.id, ul.owner_id, ul.name, ul.description, ul.visibility, ul.is_pinned, ul.pin_order,
              ul.is_exclusive, ul.replies_policy, ul.created_at, ul.updated_at,
              (SELECT COUNT(*) FROM user_list_members ulm WHERE ulm.list_id = ul.id) AS members_count,
              (SELECT COUNT(*) FROM user_list_subscriptions uls WHERE uls.list_id = ul.id) AS subscribers_count
       FROM user_lists ul
       WHERE ul.owner_id = ?
       ORDER BY ul.is_pinned DESC, ul.pin_order ASC, ul.updated_at DESC, ul.created_at DESC`,
    )
      .bind(user.id)
      .all<UserListRow>(),
    querySubscribedListsForUser(c.env.DB, user.id),
  ]);

  return c.json({
    ok: true,
    lists: (updatedOwnedRes.results ?? []).map((row) =>
      serializeList(row, user.id),
    ),
    subscribedLists: updatedSubRows.map((row) =>
      serializeList(row, user.id, { asSubscription: true }),
    ),
  });
});

// GET /api/lists/:id - view list metadata (public/unlisted readable by guests and users; private owner-only)
listRoutes.get('/:id', async (c) => {
  const listId = c.req.param('id').trim();
  if (!listId) {
    return c.json({ error: '列表 ID 无效' }, 400);
  }

  const user = await getSessionUser(c);
  const accessible = await getAccessibleList(
    c.env.DB,
    listId,
    user?.id ?? null,
  );
  if (!accessible.ok) {
    return c.json({ error: accessible.error }, accessible.status);
  }

  return c.json({
    list: serializeList(accessible.list, user?.id ?? null),
  });
});

// PATCH /api/lists/:id - update list name, description, visibility, isPinned, pinOrder, isExclusive, and/or repliesPolicy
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
      visibility?: unknown;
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

  const visibilityResult = validateListVisibility(body.visibility);
  if (!visibilityResult.ok) {
    return c.json({ error: visibilityResult.error }, 400);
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

  const nextVisibility =
    visibilityResult.value !== undefined
      ? visibilityResult.value
      : normalizeListVisibility(owned.list.visibility);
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
    const pinStats = await getCombinedPinStats(c.env.DB, user.id);

    if (pinStats.pinnedCount >= MAX_PINNED_LISTS_PER_USER) {
      return c.json(
        { error: `最多同时固定 ${MAX_PINNED_LISTS_PER_USER} 个列表到首页顶栏` },
        400,
      );
    }

    nextPinOrder =
      explicitPinOrder !== undefined
        ? explicitPinOrder
        : pinStats.maxPinOrder + 1;
  } else if (!nextPinned) {
    nextPinOrder = 0;
  } else if (explicitPinOrder !== undefined) {
    nextPinOrder = explicitPinOrder;
  }

  const now = new Date().toISOString();
  await c.env.DB.prepare(
    `UPDATE user_lists
     SET name = ?, description = ?, visibility = ?, is_pinned = ?, pin_order = ?, is_exclusive = ?, replies_policy = ?, updated_at = ?
     WHERE id = ? AND owner_id = ?`,
  )
    .bind(
      nextName,
      nextDescription,
      nextVisibility,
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
      visibility: nextVisibility,
      isPinned: nextPinned,
      pinOrder: nextPinOrder,
      isExclusive: nextExclusive,
      repliesPolicy: nextRepliesPolicy,
      membersCount: Number(owned.list.members_count ?? 0),
      subscribersCount: Number(owned.list.subscribers_count ?? 0),
      sharePath: `/lists/${encodeURIComponent(owned.list.id)}`,
      isOwner: true,
      isSubscribed: false,
      subscription: null,
      createdAt: owned.list.created_at,
      updatedAt: now,
    },
  });
});

// DELETE /api/lists/:id - delete list and cascade-clean user_list_members & user_list_subscriptions (never touches user_follows)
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
    c.env.DB.prepare(
      'DELETE FROM user_list_subscriptions WHERE list_id = ?',
    ).bind(listId),
    c.env.DB.prepare('DELETE FROM user_list_members WHERE list_id = ?').bind(
      listId,
    ),
    c.env.DB.prepare(
      'DELETE FROM user_lists WHERE id = ? AND owner_id = ?',
    ).bind(listId, user.id),
  ]);

  return c.json({ ok: true });
});

// GET /api/lists/:id/members - list members of an accessible list (paginated, supports guests for public/unlisted)
listRoutes.get('/:id/members', async (c) => {
  const listId = c.req.param('id').trim();
  if (!listId) {
    return c.json({ error: '列表 ID 无效' }, 400);
  }

  const user = await getSessionUser(c);
  const accessible = await getAccessibleList(
    c.env.DB,
    listId,
    user?.id ?? null,
  );
  if (!accessible.ok) {
    if (!user && accessible.status === 403) {
      return c.json({ error: '请先登录后再查看列表成员' }, 401);
    }
    return c.json({ error: accessible.error }, accessible.status);
  }

  const rawLimit = Number.parseInt(c.req.query('limit') || '', 10);
  const limit =
    Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(rawLimit, 100) : 50;
  const rawOffset = Number.parseInt(c.req.query('offset') || '', 10);
  const offset = Number.isFinite(rawOffset) && rawOffset >= 0 ? rawOffset : 0;

  const res = await c.env.DB.prepare(
    `SELECT u.id, u.nickname, u.avatar_seed,
            COALESCE(up.avatar_url, '') AS avatar_url,
            COALESCE(up.bio, '') AS bio,
            COALESCE(u.is_private, 0) AS is_private,
            CASE WHEN oa.user_id IS NOT NULL THEN 1 ELSE 0 END AS is_official,
            COALESCE(oa.badge_label, '') AS official_badge,
            ulm.added_at
     FROM user_list_members ulm
     JOIN users u ON u.id = ulm.member_user_id AND u.status = 'active'
     LEFT JOIN user_profiles up ON up.user_id = u.id
     LEFT JOIN official_accounts oa ON oa.user_id = u.id
     WHERE ulm.list_id = ?
     ORDER BY ulm.added_at DESC, u.id ASC
     LIMIT ? OFFSET ?`,
  )
    .bind(listId, limit + 1, offset)
    .all<UserListMemberRow>();

  const rows = res.results ?? [];
  const hasMore = rows.length > limit;
  const pageRows = hasMore ? rows.slice(0, limit) : rows;
  const total = Number(accessible.list.members_count ?? pageRows.length);

  const members = pageRows.map((row) => ({
    id: row.id,
    nickname: row.nickname,
    avatarSeed: row.avatar_seed,
    avatarUrl: row.avatar_url || '',
    bio: row.bio || '',
    isPrivate: Boolean(row.is_private),
    isOfficial: Boolean(row.is_official),
    officialBadge: row.official_badge || (row.is_official ? '官方' : ''),
    addedAt: row.added_at,
  }));

  return c.json({
    list: serializeList(accessible.list, user?.id ?? null),
    members,
    total,
    limit,
    offset,
    hasMore,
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

// POST /api/lists/:id/subscribe - subscribe to a public/unlisted list (optionally pin to home)
listRoutes.post('/:id/subscribe', async (c) => {
  const user = await getSessionUser(c);
  if (!user) {
    return c.json({ error: '请先登录后再订阅列表' }, 401);
  }

  const listId = c.req.param('id').trim();
  if (!listId) {
    return c.json({ error: '列表 ID 无效' }, 400);
  }

  const accessible = await getAccessibleList(c.env.DB, listId, user.id);
  if (!accessible.ok) {
    return c.json({ error: accessible.error }, accessible.status);
  }
  if (accessible.isOwner) {
    return c.json({ error: '无需订阅自己创建的列表，可直接固定到首页' }, 400);
  }

  const rawBody = await c.req
    .json<{ isPinned?: unknown }>()
    .catch(() => ({}) as { isPinned?: unknown });
  if (
    rawBody &&
    typeof rawBody === 'object' &&
    rawBody.isPinned !== undefined &&
    typeof rawBody.isPinned !== 'boolean'
  ) {
    return c.json({ error: '固定状态参数无效' }, 400);
  }

  const existingSub = await c.env.DB.prepare(
    `SELECT is_pinned, pinned_order, created_at, updated_at
     FROM user_list_subscriptions
     WHERE subscriber_id = ? AND list_id = ?
     LIMIT 1`,
  )
    .bind(user.id, listId)
    .first<{
      is_pinned: number;
      pinned_order: number;
      created_at: string;
      updated_at: string;
    }>();

  if (!existingSub) {
    const countRow = await c.env.DB.prepare(
      'SELECT COUNT(*) AS cnt FROM user_list_subscriptions WHERE subscriber_id = ?',
    )
      .bind(user.id)
      .first<{ cnt: number }>();
    if (Number(countRow?.cnt ?? 0) >= MAX_SUBSCRIBED_LISTS_PER_USER) {
      return c.json(
        { error: `每位用户最多订阅 ${MAX_SUBSCRIBED_LISTS_PER_USER} 个列表` },
        400,
      );
    }
  }

  const wasPinned = Boolean(existingSub?.is_pinned);
  const requestedPinned =
    rawBody && typeof rawBody.isPinned === 'boolean'
      ? rawBody.isPinned
      : wasPinned;
  let nextPinOrder = Number(existingSub?.pinned_order ?? 0);

  if (!wasPinned && requestedPinned) {
    const pinStats = await getCombinedPinStats(c.env.DB, user.id);
    if (pinStats.pinnedCount >= MAX_PINNED_LISTS_PER_USER) {
      return c.json(
        { error: `最多同时固定 ${MAX_PINNED_LISTS_PER_USER} 个列表到首页顶栏` },
        400,
      );
    }
    nextPinOrder = pinStats.maxPinOrder + 1;
  } else if (!requestedPinned) {
    nextPinOrder = 0;
  }

  const now = new Date().toISOString();
  const createdAt = existingSub?.created_at ?? now;

  if (existingSub) {
    await c.env.DB.prepare(
      `UPDATE user_list_subscriptions
       SET is_pinned = ?, pinned_order = ?, updated_at = ?
       WHERE subscriber_id = ? AND list_id = ?`,
    )
      .bind(requestedPinned ? 1 : 0, nextPinOrder, now, user.id, listId)
      .run();
  } else {
    await c.env.DB.prepare(
      `INSERT INTO user_list_subscriptions (subscriber_id, list_id, is_pinned, pinned_order, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
    )
      .bind(
        user.id,
        listId,
        requestedPinned ? 1 : 0,
        nextPinOrder,
        createdAt,
        now,
      )
      .run();
  }

  const updated = await getAccessibleList(c.env.DB, listId, user.id);
  const serialized = updated.ok
    ? serializeList(updated.list, user.id, { asSubscription: true })
    : null;

  return c.json({
    ok: true,
    subscribed: true,
    subscription: {
      isPinned: requestedPinned,
      pinOrder: nextPinOrder,
      createdAt,
      updatedAt: now,
    },
    subscribersCount: updated.ok
      ? Number(updated.list.subscribers_count ?? 0)
      : Number(accessible.list.subscribers_count ?? 0) + (existingSub ? 0 : 1),
    list: serialized,
  });
});

// PATCH /api/lists/:id/subscription - toggle pin status or order for an existing list subscription
listRoutes.patch('/:id/subscription', async (c) => {
  const user = await getSessionUser(c);
  if (!user) {
    return c.json({ error: '请先登录后再管理列表订阅' }, 401);
  }

  const listId = c.req.param('id').trim();
  if (!listId) {
    return c.json({ error: '列表 ID 无效' }, 400);
  }

  const body = await c.req
    .json<{ isPinned?: unknown; pinOrder?: unknown }>()
    .catch(() => null);
  if (!body || typeof body !== 'object') {
    return c.json({ error: '请求格式错误' }, 400);
  }
  if (body.isPinned !== undefined && typeof body.isPinned !== 'boolean') {
    return c.json({ error: '固定状态参数无效' }, 400);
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

  const existingSub = await c.env.DB.prepare(
    `SELECT is_pinned, pinned_order, created_at, updated_at
     FROM user_list_subscriptions
     WHERE subscriber_id = ? AND list_id = ?
     LIMIT 1`,
  )
    .bind(user.id, listId)
    .first<{
      is_pinned: number;
      pinned_order: number;
      created_at: string;
      updated_at: string;
    }>();

  if (!existingSub) {
    return c.json({ error: '尚未订阅该列表' }, 404);
  }

  const wasPinned = Boolean(existingSub.is_pinned);
  const nextPinned = body.isPinned !== undefined ? body.isPinned : wasPinned;
  let nextPinOrder = Number(existingSub.pinned_order ?? 0);

  if (nextPinned) {
    const accessible = await getAccessibleList(c.env.DB, listId, user.id);
    if (!accessible.ok) {
      return c.json({ error: accessible.error }, accessible.status);
    }
    if (!wasPinned) {
      const pinStats = await getCombinedPinStats(c.env.DB, user.id);
      if (pinStats.pinnedCount >= MAX_PINNED_LISTS_PER_USER) {
        return c.json(
          {
            error: `最多同时固定 ${MAX_PINNED_LISTS_PER_USER} 个列表到首页顶栏`,
          },
          400,
        );
      }
      nextPinOrder =
        explicitPinOrder !== undefined
          ? explicitPinOrder
          : pinStats.maxPinOrder + 1;
    } else if (explicitPinOrder !== undefined) {
      nextPinOrder = explicitPinOrder;
    }
  } else {
    nextPinOrder = 0;
  }

  const now = new Date().toISOString();
  await c.env.DB.prepare(
    `UPDATE user_list_subscriptions
     SET is_pinned = ?, pinned_order = ?, updated_at = ?
     WHERE subscriber_id = ? AND list_id = ?`,
  )
    .bind(nextPinned ? 1 : 0, nextPinOrder, now, user.id, listId)
    .run();

  const updated = await getAccessibleList(c.env.DB, listId, user.id);
  return c.json({
    ok: true,
    subscription: {
      isPinned: nextPinned,
      pinOrder: nextPinOrder,
      createdAt: existingSub.created_at,
      updatedAt: now,
    },
    list: updated.ok
      ? serializeList(updated.list, user.id, { asSubscription: true })
      : null,
  });
});

// DELETE /api/lists/:id/subscribe - unsubscribe from a list
listRoutes.delete('/:id/subscribe', async (c) => {
  const user = await getSessionUser(c);
  if (!user) {
    return c.json({ error: '请先登录后再取消订阅列表' }, 401);
  }

  const listId = c.req.param('id').trim();
  if (!listId) {
    return c.json({ error: '列表 ID 无效' }, 400);
  }

  await c.env.DB.prepare(
    'DELETE FROM user_list_subscriptions WHERE subscriber_id = ? AND list_id = ?',
  )
    .bind(user.id, listId)
    .run();

  const countRow = await c.env.DB.prepare(
    'SELECT COUNT(*) AS cnt FROM user_list_subscriptions WHERE list_id = ?',
  )
    .bind(listId)
    .first<{ cnt: number }>();

  return c.json({
    ok: true,
    subscribed: false,
    subscribersCount: Number(countRow?.cnt ?? 0),
  });
});
