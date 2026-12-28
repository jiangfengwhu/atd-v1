import type {
  D1Database,
  D1PreparedStatement,
} from '@cloudflare/workers-types';
import { type Context, Hono } from 'hono';
import { executeBatchFollow } from '../lib/follow-batch';
import { buildHasBlockBetweenStatement, hasBlockBetween } from '../lib/safety';
import type { AppEnv, AuthUser } from '../types';
import { getSessionUser } from './auth';

export const MAX_STARTER_PACKS_PER_USER = 20;
export const MAX_MEMBERS_PER_STARTER_PACK = 50;
const MAX_PREVIEW_MEMBERS_PER_PACK = 5;
export const DEFAULT_STARTER_PACKS_DIRECTORY_LIMIT = 24;
export const MAX_STARTER_PACKS_DIRECTORY_LIMIT = 50;
export const MIN_STARTER_PACK_TITLE_LENGTH = 1;
export const MAX_STARTER_PACK_TITLE_LENGTH = 50;
export const MAX_STARTER_PACK_DESCRIPTION_LENGTH = 200;

export interface StarterPackRow {
  id: string;
  owner_id: string;
  title: string;
  description: string;
  created_at: string;
  updated_at: string;
  members_count?: number;
  creator_nickname: string;
  creator_avatar_seed: string;
  creator_avatar_url: string;
  creator_bio: string;
  creator_is_private?: number;
  creator_noindex?: number;
  creator_hide_from_logged_out?: number;
  creator_is_official: number;
  creator_official_badge: string;
}

interface StarterPackMemberRow {
  id: string;
  nickname: string;
  avatar_seed: string;
  avatar_url: string;
  bio: string;
  followers_count: number;
  is_private: number;
  is_official: number;
  official_badge: string;
  added_at: string;
  is_following?: number;
  has_requested_follow?: number;
  follows_you?: number;
}

export interface StarterPackPreviewMemberRow {
  pack_id: string;
  id: string;
  nickname: string;
  avatar_seed: string;
  avatar_url: string;
}

export interface StarterPackPreviewMember {
  id: string;
  nickname: string;
  avatarSeed: string;
  avatarUrl: string;
}

function charLength(value: string): number {
  return Array.from(value).length;
}

function validateTitle(
  raw: unknown,
): { ok: true; value: string } | { ok: false; error: string } {
  if (typeof raw !== 'string') {
    return { ok: false, error: '关注包标题不能为空' };
  }
  const trimmed = raw.trim();
  const len = charLength(trimmed);
  if (
    len < MIN_STARTER_PACK_TITLE_LENGTH ||
    len > MAX_STARTER_PACK_TITLE_LENGTH
  ) {
    return {
      ok: false,
      error: `关注包标题长度需在 ${MIN_STARTER_PACK_TITLE_LENGTH} 到 ${MAX_STARTER_PACK_TITLE_LENGTH} 个字符之间`,
    };
  }
  return { ok: true, value: trimmed };
}

function validateDescription(
  raw: unknown,
): { ok: true; value: string } | { ok: false; error: string } {
  if (raw === undefined || raw === null) {
    return { ok: true, value: '' };
  }
  if (typeof raw !== 'string') {
    return { ok: false, error: '关注包简介格式无效' };
  }
  const trimmed = raw.trim();
  if (charLength(trimmed) > MAX_STARTER_PACK_DESCRIPTION_LENGTH) {
    return {
      ok: false,
      error: `关注包简介不能超过 ${MAX_STARTER_PACK_DESCRIPTION_LENGTH} 个字符`,
    };
  }
  return { ok: true, value: trimmed };
}

function parseMemberUserIdsInput(
  raw: unknown,
): { ok: true; userIds: string[] } | { ok: false; error: string } {
  if (raw === undefined || raw === null) {
    return { ok: true, userIds: [] };
  }
  if (!Array.isArray(raw)) {
    return { ok: false, error: '成员列表格式无效' };
  }
  const seen = new Set<string>();
  const userIds: string[] = [];
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const trimmed = item.trim();
    if (!trimmed || seen.has(trimmed)) continue;
    seen.add(trimmed);
    userIds.push(trimmed);
  }
  if (userIds.length > MAX_MEMBERS_PER_STARTER_PACK) {
    return {
      ok: false,
      error: `单个关注包最多包含 ${MAX_MEMBERS_PER_STARTER_PACK} 位成员`,
    };
  }
  return { ok: true, userIds };
}

function serializeCreator(row: StarterPackRow) {
  const isOfficial = Boolean(row.creator_is_official);
  return {
    id: row.owner_id,
    nickname: row.creator_nickname,
    avatarSeed: row.creator_avatar_seed,
    avatarUrl: row.creator_avatar_url ?? '',
    bio: row.creator_bio ?? '',
    isPrivate: Boolean(row.creator_is_private),
    noindex: Boolean(row.creator_noindex),
    isOfficial,
    ...(isOfficial
      ? { officialBadge: row.creator_official_badge || '官方' }
      : {}),
  };
}

export function serializePack(
  row: StarterPackRow,
  viewerId: string | null,
  options?: {
    membersCount?: number;
    previewMembers?: StarterPackPreviewMember[];
  },
) {
  return {
    id: row.id,
    ownerId: row.owner_id,
    title: row.title,
    description: row.description ?? '',
    membersCount:
      options?.membersCount !== undefined
        ? options.membersCount
        : Number(row.members_count ?? 0),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    isOwner: Boolean(viewerId && viewerId === row.owner_id),
    creator: serializeCreator(row),
    ...(options?.previewMembers !== undefined
      ? { previewMembers: options.previewMembers }
      : {}),
  };
}

function serializeMember(row: StarterPackMemberRow, viewerId: string | null) {
  const isOfficial = Boolean(row.is_official);
  const isSelf = Boolean(viewerId && viewerId === row.id);
  return {
    id: row.id,
    nickname: row.nickname,
    avatarSeed: row.avatar_seed,
    avatarUrl: row.avatar_url ?? '',
    bio: row.bio ?? '',
    followersCount: Number(row.followers_count ?? 0),
    isPrivate: Boolean(row.is_private),
    isOfficial,
    ...(isOfficial ? { officialBadge: row.official_badge || '官方' } : {}),
    addedAt: row.added_at,
    isSelf,
    isFollowing: isSelf ? false : Boolean(row.is_following),
    hasRequestedFollow: isSelf ? false : Boolean(row.has_requested_follow),
    followsYou: isSelf ? false : Boolean(row.follows_you),
  };
}

export const STARTER_PACK_SELECT_COLUMNS = `sp.id, sp.owner_id, sp.title, sp.description, sp.created_at, sp.updated_at,
              u.nickname AS creator_nickname,
              u.avatar_seed AS creator_avatar_seed,
              COALESCE(up.avatar_url, '') AS creator_avatar_url,
              COALESCE(up.bio, '') AS creator_bio,
              u.is_private AS creator_is_private,
              u.noindex AS creator_noindex,
              COALESCE(u.hide_from_logged_out, 0) AS creator_hide_from_logged_out,
              CASE WHEN oa.user_id IS NOT NULL THEN 1 ELSE 0 END AS creator_is_official,
              COALESCE(oa.badge_label, '') AS creator_official_badge,
              (SELECT COUNT(*)
               FROM starter_pack_members spm
               CROSS JOIN users mu ON mu.id = spm.member_user_id AND mu.status = 'active'
               WHERE spm.pack_id = sp.id) AS members_count`;

export const STARTER_PACK_CREATOR_JOINS = `CROSS JOIN users u ON u.id = sp.owner_id
       LEFT JOIN user_profiles up ON up.user_id = u.id
       LEFT JOIN official_accounts oa ON oa.user_id = u.id`;

export function buildBidirectionalUserBlockFilterSql(
  userAlias: string,
): string {
  return `AND NOT EXISTS (
         SELECT 1
         FROM user_blocks ub
         WHERE ub.blocker_id = ? AND ub.blocked_id = ${userAlias}.id
       )
       AND NOT EXISTS (
         SELECT 1
         FROM user_blocks ub
         WHERE ub.blocked_id = ? AND ub.blocker_id = ${userAlias}.id
       )`;
}

function setStarterPackCacheHeaders(
  c: Context<AppEnv>,
  viewerId: string | null,
): void {
  c.header('Vary', 'Cookie');
  c.header(
    'Cache-Control',
    viewerId
      ? 'private, no-store'
      : 'public, max-age=30, stale-while-revalidate=60',
  );
}

interface OwnedStarterPackSummary {
  id: string;
  owner_id: string;
}

interface RequireOwnedStarterPackMessages {
  unauthenticated: string;
  forbidden: string;
  invalidId?: string;
}

async function requireOwnedStarterPack(
  c: Context<AppEnv>,
  messages: RequireOwnedStarterPackMessages,
  options: { loadFullPack: true; extraRequiredParam?: string },
): Promise<
  | { ok: true; user: AuthUser; packId: string; pack: StarterPackRow }
  | { ok: false; response: Response }
>;
async function requireOwnedStarterPack(
  c: Context<AppEnv>,
  messages: RequireOwnedStarterPackMessages,
  options?: { loadFullPack?: false; extraRequiredParam?: string },
): Promise<
  | {
      ok: true;
      user: AuthUser;
      packId: string;
      pack: OwnedStarterPackSummary;
    }
  | { ok: false; response: Response }
>;
async function requireOwnedStarterPack(
  c: Context<AppEnv>,
  messages: RequireOwnedStarterPackMessages,
  options?: { loadFullPack?: boolean; extraRequiredParam?: string },
): Promise<
  | {
      ok: true;
      user: AuthUser;
      packId: string;
      pack: StarterPackRow | OwnedStarterPackSummary;
    }
  | { ok: false; response: Response }
> {
  const user = await getSessionUser(c);
  if (!user) {
    return {
      ok: false,
      response: c.json({ error: messages.unauthenticated }, 401),
    };
  }

  const packId = (c.req.param('id') ?? '').trim();
  const extraParamMissing =
    options?.extraRequiredParam !== undefined &&
    !(c.req.param(options.extraRequiredParam) ?? '').trim();
  if (!packId || extraParamMissing) {
    return {
      ok: false,
      response: c.json({ error: messages.invalidId ?? '关注包 ID 无效' }, 400),
    };
  }

  const existing = options?.loadFullPack
    ? await fetchPackById(c.env.DB, packId)
    : await c.env.DB.prepare(
        'SELECT id, owner_id FROM starter_packs WHERE id = ? LIMIT 1',
      )
        .bind(packId)
        .first<OwnedStarterPackSummary>();

  if (!existing) {
    return { ok: false, response: c.json({ error: '关注包不存在' }, 404) };
  }
  if (existing.owner_id !== user.id) {
    return { ok: false, response: c.json({ error: messages.forbidden }, 403) };
  }

  return { ok: true, user, packId, pack: existing };
}

function buildFetchPackByIdStatement(
  db: D1Database,
  packId: string,
): D1PreparedStatement {
  return db
    .prepare(
      `SELECT ${STARTER_PACK_SELECT_COLUMNS}
       FROM starter_packs sp
       ${STARTER_PACK_CREATOR_JOINS}
       WHERE sp.id = ?
         AND u.status = 'active'
       LIMIT 1`,
    )
    .bind(packId);
}

async function fetchPackById(
  db: D1Database,
  packId: string,
): Promise<StarterPackRow | null> {
  const row = await buildFetchPackByIdStatement(
    db,
    packId,
  ).first<StarterPackRow>();
  return row ?? null;
}

function buildPackMembersStatement(
  db: D1Database,
  packId: string,
  viewerId: string | null,
  memberUserId?: string,
): D1PreparedStatement {
  const viewerSelectColumns = viewerId
    ? `,
                CASE WHEN uf.follower_id IS NOT NULL THEN 1 ELSE 0 END AS is_following,
                CASE WHEN fr.requester_id IS NOT NULL THEN 1 ELSE 0 END AS has_requested_follow,
                CASE WHEN uf_rev.follower_id IS NOT NULL THEN 1 ELSE 0 END AS follows_you`
    : '';
  const viewerJoins = viewerId
    ? `LEFT JOIN user_follows uf
           ON uf.follower_id = ? AND uf.following_id = u.id
         LEFT JOIN follow_requests fr
           ON fr.requester_id = ? AND fr.target_id = u.id
         LEFT JOIN user_follows uf_rev
           ON uf_rev.follower_id = u.id AND uf_rev.following_id = ?`
    : '';
  const blockFilterClause = viewerId
    ? buildBidirectionalUserBlockFilterSql('u')
    : '';
  const guestHiddenFilter = viewerId
    ? ''
    : 'AND COALESCE(u.hide_from_logged_out, 0) = 0';
  const memberFilterClause = memberUserId ? 'AND spm.member_user_id = ?' : '';
  const tailClause = memberUserId
    ? 'LIMIT 1'
    : 'ORDER BY spm.added_at ASC, u.id ASC';

  const params: unknown[] = [];
  if (viewerId) {
    params.push(viewerId, viewerId, viewerId);
  }
  params.push(packId);
  if (memberUserId) {
    params.push(memberUserId);
  }
  if (viewerId) {
    params.push(viewerId, viewerId);
  }

  return db
    .prepare(
      `SELECT u.id, u.nickname, u.avatar_seed,
              COALESCE(up.avatar_url, '') AS avatar_url,
              COALESCE(up.bio, '') AS bio,
              COALESCE(u.followers_count, 0) AS followers_count,
              COALESCE(u.is_private, 0) AS is_private,
              CASE WHEN oa.user_id IS NOT NULL THEN 1 ELSE 0 END AS is_official,
              COALESCE(oa.badge_label, '') AS official_badge,
              spm.added_at${viewerSelectColumns}
       FROM starter_pack_members spm
       JOIN users u ON u.id = spm.member_user_id AND u.status = 'active'
       LEFT JOIN user_profiles up ON up.user_id = u.id
       LEFT JOIN official_accounts oa ON oa.user_id = u.id
       ${viewerJoins}
       WHERE spm.pack_id = ?
         ${memberFilterClause}
         ${guestHiddenFilter}
         ${blockFilterClause}
       ${tailClause}`,
    )
    .bind(...params);
}

function buildFetchPackMembersStatement(
  db: D1Database,
  packId: string,
  viewerId: string | null,
): D1PreparedStatement {
  return buildPackMembersStatement(db, packId, viewerId);
}

function buildFetchPackMemberStatement(
  db: D1Database,
  packId: string,
  memberUserId: string,
  viewerId: string | null,
): D1PreparedStatement {
  return buildPackMembersStatement(db, packId, viewerId, memberUserId);
}

function buildCountActivePackMembersStatement(
  db: D1Database,
  packId: string,
  viewerId: string | null = null,
): D1PreparedStatement {
  const blockFilterClause = viewerId
    ? buildBidirectionalUserBlockFilterSql('u')
    : '';
  const params = viewerId ? [packId, viewerId, viewerId] : [packId];
  return db
    .prepare(
      `SELECT COUNT(*) AS cnt
       FROM starter_pack_members spm
       JOIN users u ON u.id = spm.member_user_id AND u.status = 'active'
       WHERE spm.pack_id = ?
         ${blockFilterClause}`,
    )
    .bind(...params);
}

async function fetchPackMembers(
  db: D1Database,
  packId: string,
  viewerId: string | null,
): Promise<StarterPackMemberRow[]> {
  const res = await buildFetchPackMembersStatement(
    db,
    packId,
    viewerId,
  ).all<StarterPackMemberRow>();
  return res.results ?? [];
}

async function validateMembersForOwner(
  db: D1Database,
  ownerId: string,
  userIds: string[],
): Promise<
  | { ok: true; validUserIds: string[] }
  | { ok: false; status: 400 | 403; error: string }
> {
  if (userIds.length === 0) {
    return { ok: true, validUserIds: [] };
  }

  const placeholders = userIds.map(() => '?').join(', ');
  const [activeUsersRes, blockedByOwnerRes, blockedOwnerRes] = await db.batch([
    db
      .prepare(
        `SELECT id FROM users WHERE id IN (${placeholders}) AND status = 'active'`,
      )
      .bind(...userIds),
    db
      .prepare(
        `SELECT blocked_id AS other_id
         FROM user_blocks
         WHERE blocker_id = ? AND blocked_id IN (${placeholders})`,
      )
      .bind(ownerId, ...userIds),
    db
      .prepare(
        `SELECT blocker_id AS other_id
         FROM user_blocks
         WHERE blocked_id = ? AND blocker_id IN (${placeholders})`,
      )
      .bind(ownerId, ...userIds),
  ]);

  const activeSet = new Set(
    ((activeUsersRes.results ?? []) as Array<{ id: string }>).map((r) => r.id),
  );
  const blockedSet = new Set<string>();
  for (const r of (blockedByOwnerRes.results ?? []) as Array<{
    other_id: string;
  }>) {
    blockedSet.add(r.other_id);
  }
  for (const r of (blockedOwnerRes.results ?? []) as Array<{
    other_id: string;
  }>) {
    blockedSet.add(r.other_id);
  }

  for (const id of userIds) {
    if (!activeSet.has(id)) {
      return { ok: false, status: 400, error: '包含不存在或已停用的用户账号' };
    }
    if (id !== ownerId && blockedSet.has(id)) {
      return {
        ok: false,
        status: 403,
        error: '存在拉黑关系，无法将该用户加入关注包',
      };
    }
  }

  return { ok: true, validUserIds: userIds };
}

export function buildPreviewMembersStatement(
  db: D1Database,
  packIds: string[],
  viewerId: string | null,
): D1PreparedStatement | null {
  if (packIds.length === 0) {
    return null;
  }

  const placeholders = packIds.map(() => '?').join(', ');
  const blockFilterClause = viewerId
    ? buildBidirectionalUserBlockFilterSql('u')
    : '';
  const guestHiddenFilter = viewerId
    ? ''
    : 'AND COALESCE(u.hide_from_logged_out, 0) = 0';
  const params = viewerId ? [...packIds, viewerId, viewerId] : packIds;

  return db
    .prepare(
      `WITH ranked_members AS (
         SELECT spm.pack_id,
                u.id,
                u.nickname,
                u.avatar_seed,
                ROW_NUMBER() OVER (
                  PARTITION BY spm.pack_id
                  ORDER BY spm.added_at ASC, u.id ASC
                ) AS rn
         FROM starter_pack_members spm
         CROSS JOIN users u
           ON u.id = spm.member_user_id AND u.status = 'active'
         WHERE spm.pack_id IN (${placeholders})
           ${guestHiddenFilter}
           ${blockFilterClause}
       )
       SELECT ranked.pack_id,
              ranked.id,
              ranked.nickname,
              ranked.avatar_seed,
              COALESCE(up.avatar_url, '') AS avatar_url
       FROM ranked_members ranked
       LEFT JOIN user_profiles up ON up.user_id = ranked.id
       WHERE ranked.rn <= ${MAX_PREVIEW_MEMBERS_PER_PACK}
       ORDER BY ranked.pack_id ASC, ranked.rn ASC`,
    )
    .bind(...params);
}

export function groupPreviewMembersByPackId(
  rows: StarterPackPreviewMemberRow[],
): Map<string, StarterPackPreviewMember[]> {
  const previewMap = new Map<string, StarterPackPreviewMember[]>();

  for (const member of rows) {
    const list = previewMap.get(member.pack_id) ?? [];
    if (list.length < MAX_PREVIEW_MEMBERS_PER_PACK) {
      list.push({
        id: member.id,
        nickname: member.nickname,
        avatarSeed: member.avatar_seed,
        avatarUrl: member.avatar_url ?? '',
      });
      previewMap.set(member.pack_id, list);
    }
  }

  return previewMap;
}

export async function loadPreviewMembersMap(
  db: D1Database,
  packIds: string[],
  viewerId: string | null,
): Promise<Map<string, StarterPackPreviewMember[]>> {
  const stmt = buildPreviewMembersStatement(db, packIds, viewerId);
  if (!stmt) {
    return new Map<string, StarterPackPreviewMember[]>();
  }

  const previewRes = await stmt.all<StarterPackPreviewMemberRow>();
  return groupPreviewMembersByPackId(previewRes.results ?? []);
}

async function hydrateStarterPacksWithPreviewsAndHeaders(
  c: Context<AppEnv>,
  rows: StarterPackRow[],
  viewerId: string | null,
) {
  const previewMap = await loadPreviewMembersMap(
    c.env.DB,
    rows.map((r) => r.id),
    viewerId,
  );
  const packs = rows.map((row) =>
    serializePack(row, viewerId, {
      previewMembers: previewMap.get(row.id) ?? [],
    }),
  );
  setStarterPackCacheHeaders(c, viewerId);
  return packs;
}

export const starterPackRoutes = new Hono<AppEnv>();

// GET /api/starter-packs/directory?page=1&limit=24 - public paginated directory of active starter packs
starterPackRoutes.get('/directory', async (c) => {
  const viewer = await getSessionUser(c);
  const viewerId = viewer?.id ?? null;

  const rawPage = (c.req.query('page') || '').trim();
  const parsedPage = /^\d+$/.test(rawPage) ? Number.parseInt(rawPage, 10) : 1;
  const page =
    Number.isSafeInteger(parsedPage) && parsedPage >= 1 ? parsedPage : 1;

  const rawLimit = (c.req.query('limit') || '').trim();
  const parsedLimit = /^\d+$/.test(rawLimit)
    ? Number.parseInt(rawLimit, 10)
    : DEFAULT_STARTER_PACKS_DIRECTORY_LIMIT;
  const limit = Number.isSafeInteger(parsedLimit)
    ? Math.min(MAX_STARTER_PACKS_DIRECTORY_LIMIT, Math.max(1, parsedLimit))
    : DEFAULT_STARTER_PACKS_DIRECTORY_LIMIT;
  const offset = (page - 1) * limit;

  const blockFilterClause = viewerId
    ? buildBidirectionalUserBlockFilterSql('u')
    : '';
  const guestHiddenCreatorFilter = viewerId
    ? ''
    : 'AND COALESCE(u.hide_from_logged_out, 0) = 0';
  const guestHiddenMemberFilter = viewerId
    ? ''
    : 'AND COALESCE(mu.hide_from_logged_out, 0) = 0';
  const blockParams = viewerId ? [viewerId, viewerId] : [];

  const [countRes, packsRes] = await c.env.DB.batch([
    c.env.DB.prepare(
      `SELECT COUNT(*) AS cnt
       FROM starter_packs sp
       CROSS JOIN users u ON u.id = sp.owner_id
       WHERE u.status = 'active'
         AND u.is_private = 0
         ${guestHiddenCreatorFilter}
         ${blockFilterClause}
         AND EXISTS (
           SELECT 1
           FROM starter_pack_members spm
           JOIN users mu ON mu.id = spm.member_user_id AND mu.status = 'active'
           WHERE spm.pack_id = sp.id
             ${guestHiddenMemberFilter}
         )`,
    ).bind(...blockParams),
    c.env.DB.prepare(
      `SELECT ${STARTER_PACK_SELECT_COLUMNS}
       FROM starter_packs sp
       ${STARTER_PACK_CREATOR_JOINS}
       WHERE u.status = 'active'
         AND u.is_private = 0
         ${guestHiddenCreatorFilter}
         ${blockFilterClause}
         AND EXISTS (
           SELECT 1
           FROM starter_pack_members spm
           JOIN users mu ON mu.id = spm.member_user_id AND mu.status = 'active'
           WHERE spm.pack_id = sp.id
             ${guestHiddenMemberFilter}
         )
       ORDER BY sp.updated_at DESC, sp.created_at DESC, sp.id DESC
       LIMIT ? OFFSET ?`,
    ).bind(...blockParams, limit, offset),
  ]);

  const total = Math.max(
    0,
    Number(
      (countRes?.results?.[0] as { cnt?: number | string } | undefined)?.cnt ??
        0,
    ),
  );
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const rows =
    page > totalPages ? [] : ((packsRes?.results ?? []) as StarterPackRow[]);

  const packs = await hydrateStarterPacksWithPreviewsAndHeaders(
    c,
    rows,
    viewerId,
  );
  return c.json({
    packs,
    pagination: {
      page,
      limit,
      total,
      totalPages,
      hasPrev: page > 1 && page <= totalPages,
      hasNext: page < totalPages,
    },
  });
});

// GET /api/starter-packs?userId=<id> - list public starter packs for a user
starterPackRoutes.get('/', async (c) => {
  const viewer = await getSessionUser(c);
  const viewerId = viewer?.id ?? null;
  const rawUserId = (c.req.query('userId') || '').trim();
  const targetUserId = rawUserId || viewerId || '';

  if (!targetUserId) {
    return c.json({ error: '请指定要查询的用户 ID 或先登录' }, 400);
  }

  if (viewerId && viewerId !== targetUserId) {
    const blocked = await hasBlockBetween(c.env.DB, viewerId, targetUserId);
    if (blocked) {
      setStarterPackCacheHeaders(c, viewerId);
      return c.json({
        packs: [],
        total: 0,
        maxPacksPerUser: MAX_STARTER_PACKS_PER_USER,
      });
    }
  }

  const guestHiddenCreatorFilter = viewerId
    ? ''
    : 'AND COALESCE(u.hide_from_logged_out, 0) = 0';

  const packsRes = await c.env.DB.prepare(
    `SELECT ${STARTER_PACK_SELECT_COLUMNS}
     FROM starter_packs sp
     ${STARTER_PACK_CREATOR_JOINS}
     WHERE sp.owner_id = ?
       AND u.status = 'active'
       ${guestHiddenCreatorFilter}
     ORDER BY sp.updated_at DESC, sp.created_at DESC
     LIMIT ?`,
  )
    .bind(targetUserId, MAX_STARTER_PACKS_PER_USER)
    .all<StarterPackRow>();

  const rows = packsRes.results ?? [];
  const packs = await hydrateStarterPacksWithPreviewsAndHeaders(
    c,
    rows,
    viewerId,
  );
  return c.json({
    packs,
    total: packs.length,
    maxPacksPerUser: MAX_STARTER_PACKS_PER_USER,
  });
});

// POST /api/starter-packs - create a new user starter pack
starterPackRoutes.post('/', async (c) => {
  const user = await getSessionUser(c);
  if (!user) {
    return c.json({ error: '请先登录后再创建关注包' }, 401);
  }

  const body = await c.req
    .json<{
      title?: unknown;
      description?: unknown;
      memberUserIds?: unknown;
    }>()
    .catch(() => null);
  if (!body || typeof body !== 'object') {
    return c.json({ error: '请求格式错误' }, 400);
  }

  const titleResult = validateTitle(body.title);
  if (!titleResult.ok) {
    return c.json({ error: titleResult.error }, 400);
  }

  const descResult = validateDescription(body.description);
  if (!descResult.ok) {
    return c.json({ error: descResult.error }, 400);
  }

  const membersInput = parseMemberUserIdsInput(body.memberUserIds);
  if (!membersInput.ok) {
    return c.json({ error: membersInput.error }, 400);
  }

  const countRow = await c.env.DB.prepare(
    'SELECT COUNT(*) AS cnt FROM starter_packs WHERE owner_id = ?',
  )
    .bind(user.id)
    .first<{ cnt: number }>();

  if (Number(countRow?.cnt ?? 0) >= MAX_STARTER_PACKS_PER_USER) {
    return c.json(
      { error: `每位用户最多创建 ${MAX_STARTER_PACKS_PER_USER} 个关注包` },
      400,
    );
  }

  const membersCheck = await validateMembersForOwner(
    c.env.DB,
    user.id,
    membersInput.userIds,
  );
  if (!membersCheck.ok) {
    return c.json({ error: membersCheck.error }, membersCheck.status);
  }

  const packId = crypto.randomUUID();
  const nowIso = new Date().toISOString();

  const statements = [
    c.env.DB.prepare(
      `INSERT INTO starter_packs (id, owner_id, title, description, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
    ).bind(
      packId,
      user.id,
      titleResult.value,
      descResult.value,
      nowIso,
      nowIso,
    ),
    ...membersCheck.validUserIds.map((memberId, index) => {
      const addedAt = new Date(Date.now() + index).toISOString();
      return c.env.DB.prepare(
        `INSERT OR IGNORE INTO starter_pack_members (pack_id, member_user_id, added_at)
         VALUES (?, ?, ?)`,
      ).bind(packId, memberId, addedAt);
    }),
  ];

  await c.env.DB.batch(statements);

  const [packRow, memberRows] = await Promise.all([
    fetchPackById(c.env.DB, packId),
    fetchPackMembers(c.env.DB, packId, user.id),
  ]);

  if (!packRow) {
    return c.json({ error: '创建关注包失败，请重试' }, 500);
  }

  return c.json(
    {
      pack: serializePack(packRow, user.id, {
        membersCount: memberRows.length,
      }),
      members: memberRows.map((m) => serializeMember(m, user.id)),
    },
    201,
  );
});

// GET /api/starter-packs/:id - public starter pack detail & member list
starterPackRoutes.get('/:id', async (c) => {
  const packId = c.req.param('id').trim();
  if (!packId) {
    return c.json({ error: '关注包 ID 无效' }, 400);
  }

  const viewer = await getSessionUser(c);
  const viewerId = viewer?.id ?? null;

  const [packRes, membersRes] = await c.env.DB.batch([
    buildFetchPackByIdStatement(c.env.DB, packId),
    buildFetchPackMembersStatement(c.env.DB, packId, viewerId),
  ]);

  const packRow = (packRes?.results?.[0] as StarterPackRow | undefined) ?? null;
  if (!packRow) {
    return c.json({ error: '关注包不存在' }, 404);
  }

  if (!viewerId && packRow.creator_hide_from_logged_out) {
    c.header('Vary', 'Cookie');
    c.header('Cache-Control', 'private, no-store');
    return c.json(
      {
        error: '该关注包创建者已设置对未登录访客隐藏主页与动态，请登录后查看',
        requiresAuth: true,
        restrictedForLoggedOut: true,
      },
      403,
    );
  }

  const memberRows = (membersRes?.results ?? []) as StarterPackMemberRow[];

  setStarterPackCacheHeaders(c, viewerId);
  return c.json({
    pack: serializePack(packRow, viewerId, {
      membersCount: memberRows.length,
    }),
    members: memberRows.map((m) => serializeMember(m, viewerId)),
  });
});

// PATCH /api/starter-packs/:id - update starter pack metadata and/or members
starterPackRoutes.patch('/:id', async (c) => {
  const guard = await requireOwnedStarterPack(
    c,
    {
      unauthenticated: '请先登录后再编辑关注包',
      forbidden: '无权编辑他人的关注包',
    },
    { loadFullPack: true },
  );
  if (!guard.ok) return guard.response;
  const { user, packId, pack: existing } = guard;

  const body = await c.req
    .json<{
      title?: unknown;
      description?: unknown;
      memberUserIds?: unknown;
    }>()
    .catch(() => null);
  if (!body || typeof body !== 'object') {
    return c.json({ error: '请求格式错误' }, 400);
  }

  let nextTitle = existing.title;
  if (body.title !== undefined) {
    const titleResult = validateTitle(body.title);
    if (!titleResult.ok) {
      return c.json({ error: titleResult.error }, 400);
    }
    nextTitle = titleResult.value;
  }

  let nextDescription = existing.description;
  if (body.description !== undefined) {
    const descResult = validateDescription(body.description);
    if (!descResult.ok) {
      return c.json({ error: descResult.error }, 400);
    }
    nextDescription = descResult.value;
  }

  let replaceMembers: string[] | null = null;
  if (body.memberUserIds !== undefined) {
    const membersInput = parseMemberUserIdsInput(body.memberUserIds);
    if (!membersInput.ok) {
      return c.json({ error: membersInput.error }, 400);
    }
    const membersCheck = await validateMembersForOwner(
      c.env.DB,
      user.id,
      membersInput.userIds,
    );
    if (!membersCheck.ok) {
      return c.json({ error: membersCheck.error }, membersCheck.status);
    }
    replaceMembers = membersCheck.validUserIds;
  }

  const nowIso = new Date().toISOString();
  const statements = [
    c.env.DB.prepare(
      `UPDATE starter_packs
       SET title = ?, description = ?, updated_at = ?
       WHERE id = ? AND owner_id = ?`,
    ).bind(nextTitle, nextDescription, nowIso, packId, user.id),
  ];

  if (replaceMembers !== null) {
    statements.push(
      c.env.DB.prepare(
        'DELETE FROM starter_pack_members WHERE pack_id = ?',
      ).bind(packId),
    );
    for (let i = 0; i < replaceMembers.length; i += 1) {
      const addedAt = new Date(Date.now() + i).toISOString();
      statements.push(
        c.env.DB.prepare(
          `INSERT OR IGNORE INTO starter_pack_members (pack_id, member_user_id, added_at)
           VALUES (?, ?, ?)`,
        ).bind(packId, replaceMembers[i], addedAt),
      );
    }
  }

  await c.env.DB.batch(statements);

  const [updatedPack, memberRows] = await Promise.all([
    fetchPackById(c.env.DB, packId),
    fetchPackMembers(c.env.DB, packId, user.id),
  ]);

  if (!updatedPack) {
    return c.json({ error: '关注包不存在' }, 404);
  }

  return c.json({
    pack: serializePack(updatedPack, user.id, {
      membersCount: memberRows.length,
    }),
    members: memberRows.map((m) => serializeMember(m, user.id)),
  });
});

// DELETE /api/starter-packs/:id - delete starter pack
starterPackRoutes.delete('/:id', async (c) => {
  const guard = await requireOwnedStarterPack(c, {
    unauthenticated: '请先登录后再删除关注包',
    forbidden: '无权删除他人的关注包',
  });
  if (!guard.ok) return guard.response;
  const { user, packId } = guard;

  await c.env.DB.batch([
    c.env.DB.prepare('DELETE FROM starter_pack_members WHERE pack_id = ?').bind(
      packId,
    ),
    c.env.DB.prepare(
      'DELETE FROM starter_packs WHERE id = ? AND owner_id = ?',
    ).bind(packId, user.id),
  ]);

  return c.json({ ok: true, id: packId });
});

// POST /api/starter-packs/:id/members - add a single member to starter pack
starterPackRoutes.post('/:id/members', async (c) => {
  const guard = await requireOwnedStarterPack(c, {
    unauthenticated: '请先登录后再管理关注包成员',
    forbidden: '无权修改他人的关注包成员',
  });
  if (!guard.ok) return guard.response;
  const { user, packId } = guard;

  const body = await c.req.json<{ userId?: unknown }>().catch(() => null);
  const targetUserId =
    typeof body?.userId === 'string' ? body.userId.trim() : '';
  if (!targetUserId) {
    return c.json({ error: '请提供有效的成员用户 ID' }, 400);
  }

  const checkBlock = targetUserId !== user.id;
  const precheckStatements: D1PreparedStatement[] = [
    c.env.DB.prepare(
      `SELECT id FROM users WHERE id = ? AND status = 'active' LIMIT 1`,
    ).bind(targetUserId),
    c.env.DB.prepare(
      'SELECT 1 AS present FROM starter_pack_members WHERE pack_id = ? AND member_user_id = ? LIMIT 1',
    ).bind(packId, targetUserId),
    c.env.DB.prepare(
      'SELECT COUNT(*) AS cnt FROM starter_pack_members WHERE pack_id = ?',
    ).bind(packId),
  ];
  if (checkBlock) {
    precheckStatements.push(
      buildHasBlockBetweenStatement(c.env.DB, user.id, targetUserId),
    );
  }

  const precheckResults = await c.env.DB.batch(precheckStatements);
  const targetUser =
    (precheckResults[0]?.results?.[0] as { id?: string } | undefined) ?? null;
  if (!targetUser) {
    return c.json({ error: '目标用户不存在' }, 404);
  }

  if (checkBlock) {
    const blocked = Boolean(
      (precheckResults[3]?.results?.[0] as { ok?: number } | undefined)?.ok,
    );
    if (blocked) {
      return c.json({ error: '存在拉黑关系，无法将该用户加入关注包' }, 403);
    }
  }

  const alreadyMember = Boolean(precheckResults[1]?.results?.[0]);
  const currentCount = Number(
    (precheckResults[2]?.results?.[0] as { cnt?: number } | undefined)?.cnt ??
      0,
  );

  if (alreadyMember) {
    const [memberRes, activeCountRes] = await c.env.DB.batch([
      buildFetchPackMemberStatement(c.env.DB, packId, targetUserId, user.id),
      buildCountActivePackMembersStatement(c.env.DB, packId, user.id),
    ]);
    const member =
      (memberRes?.results?.[0] as StarterPackMemberRow | undefined) ?? null;
    const membersCount = Number(
      (activeCountRes?.results?.[0] as { cnt?: number } | undefined)?.cnt ?? 0,
    );
    return c.json({
      ok: true,
      added: false,
      member: member ? serializeMember(member, user.id) : null,
      membersCount,
    });
  }

  if (currentCount >= MAX_MEMBERS_PER_STARTER_PACK) {
    return c.json(
      { error: `单个关注包最多包含 ${MAX_MEMBERS_PER_STARTER_PACK} 位成员` },
      400,
    );
  }

  const nowIso = new Date().toISOString();
  const [, , memberRes, activeCountRes] = await c.env.DB.batch([
    c.env.DB.prepare(
      `INSERT OR IGNORE INTO starter_pack_members (pack_id, member_user_id, added_at)
       VALUES (?, ?, ?)`,
    ).bind(packId, targetUserId, nowIso),
    c.env.DB.prepare(
      'UPDATE starter_packs SET updated_at = ? WHERE id = ?',
    ).bind(nowIso, packId),
    buildFetchPackMemberStatement(c.env.DB, packId, targetUserId, user.id),
    buildCountActivePackMembersStatement(c.env.DB, packId, user.id),
  ]);

  const member =
    (memberRes?.results?.[0] as StarterPackMemberRow | undefined) ?? null;
  const membersCount = Number(
    (activeCountRes?.results?.[0] as { cnt?: number } | undefined)?.cnt ?? 0,
  );

  return c.json(
    {
      ok: true,
      added: true,
      member: member ? serializeMember(member, user.id) : null,
      membersCount,
    },
    201,
  );
});

// DELETE /api/starter-packs/:id/members/:userId - remove member from starter pack
starterPackRoutes.delete('/:id/members/:userId', async (c) => {
  const guard = await requireOwnedStarterPack(
    c,
    {
      unauthenticated: '请先登录后再管理关注包成员',
      forbidden: '无权修改他人的关注包成员',
      invalidId: '参数无效',
    },
    { extraRequiredParam: 'userId' },
  );
  if (!guard.ok) return guard.response;
  const { packId } = guard;
  const targetUserId = c.req.param('userId').trim();

  const nowIso = new Date().toISOString();
  const [delRes, , countRes] = await c.env.DB.batch([
    c.env.DB.prepare(
      'DELETE FROM starter_pack_members WHERE pack_id = ? AND member_user_id = ?',
    ).bind(packId, targetUserId),
    c.env.DB.prepare(
      'UPDATE starter_packs SET updated_at = ? WHERE id = ?',
    ).bind(nowIso, packId),
    buildCountActivePackMembersStatement(c.env.DB, packId),
  ]);
  const countRow =
    (countRes?.results?.[0] as { cnt?: number } | undefined) ?? null;

  return c.json({
    ok: true,
    removed: Boolean((delRes.meta?.changes ?? 0) > 0),
    membersCount: Number(countRow?.cnt ?? 0),
  });
});

// POST /api/starter-packs/:id/follow-all - batch follow all eligible members in a starter pack
starterPackRoutes.post('/:id/follow-all', async (c) => {
  const sessionUser = await getSessionUser(c);
  if (!sessionUser) {
    return c.json({ error: '请先登录后再一键关注' }, 401);
  }

  const packId = c.req.param('id').trim();
  if (!packId) {
    return c.json({ error: '关注包 ID 无效' }, 400);
  }

  const [packRes, membersRes] = await c.env.DB.batch([
    c.env.DB.prepare('SELECT id FROM starter_packs WHERE id = ? LIMIT 1').bind(
      packId,
    ),
    c.env.DB.prepare(
      `SELECT member_user_id
       FROM starter_pack_members
       WHERE pack_id = ?
       ORDER BY added_at ASC
       LIMIT ?`,
    ).bind(packId, MAX_MEMBERS_PER_STARTER_PACK),
  ]);

  if (!packRes.results?.[0]) {
    return c.json({ error: '关注包不存在' }, 404);
  }

  const memberIds = (
    (membersRes.results ?? []) as Array<{ member_user_id: string }>
  ).map((r) => r.member_user_id);
  const result = await executeBatchFollow(
    c,
    sessionUser.id,
    memberIds,
    'starter-pack-follow-all-notifications',
  );

  return c.json({
    ...result,
    packId,
  });
});
