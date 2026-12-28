import type { D1Database } from '@cloudflare/workers-types';
import { type Context, Hono } from 'hono';
import { escapeSqlLike } from '../lib/validation';
import type { AppEnv } from '../types';
import { getSessionUser } from './auth';
import { normalizeListRepliesPolicy, normalizeListVisibility } from './lists';
import { postRoutes } from './posts';

export const SEARCH_TYPES = [
  'all',
  'posts',
  'users',
  'topics',
  'lists',
  'starter_packs',
] as const;

export type UnifiedSearchType = (typeof SEARCH_TYPES)[number];

const VALID_SEARCH_TYPES = new Set<string>(SEARCH_TYPES);
const VALID_POST_SORTS = new Set<string>(['latest', 'hot', 'following']);

const MAX_QUERY_LENGTH = 200;
const MAX_LIKE_TERM_UTF8_BYTES = 32;
const DEFAULT_ALL_SECTION_LIMIT = 5;
const MAX_ALL_SECTION_LIMIT = 10;
const DEFAULT_SINGLE_LIMIT = 20;
const MAX_SINGLE_LIMIT = 50;
const DEFAULT_SUGGESTIONS_LIMIT = 4;
const MAX_SUGGESTIONS_LIMIT = 8;
const MAX_PREVIEW_MEMBERS_PER_PACK = 5;
const UNICODE_PREFIX_UPPER_SUFFIX = '\u{10FFFF}';

interface SearchUserRow {
  id: string;
  nickname: string;
  avatar_seed: string;
  avatar_url: string;
  bio: string;
  followers_count: number;
  is_private: number;
  is_official: number;
  official_badge: string;
  official_handle: string;
  is_following?: number;
  has_requested_follow?: number;
  follows_you?: number;
}

interface SearchTopicRow {
  tag: string;
  posts_count: number;
  heat_score: number;
  is_following?: number;
}

interface SearchListRow {
  id: string;
  owner_id: string;
  name: string;
  description: string;
  visibility: string;
  is_pinned: number;
  pin_order: number;
  is_exclusive: number;
  replies_policy: string;
  created_at: string;
  updated_at: string;
  members_count: number;
  subscribers_count: number;
  owner_nickname: string;
  owner_avatar_seed: string;
  owner_avatar_url: string;
  owner_bio: string;
  owner_is_private: number;
  owner_noindex: number;
  owner_is_official: number;
  owner_official_badge: string;
  subscription_is_pinned?: number | null;
  subscription_pinned_order?: number | null;
  subscription_created_at?: string | null;
  subscription_updated_at?: string | null;
}

interface SearchStarterPackRow {
  id: string;
  owner_id: string;
  title: string;
  description: string;
  created_at: string;
  updated_at: string;
  members_count: number;
  creator_nickname: string;
  creator_avatar_seed: string;
  creator_avatar_url: string;
  creator_bio: string;
  creator_is_private: number;
  creator_noindex: number;
  creator_is_official: number;
  creator_official_badge: string;
}

interface StarterPackPreviewMemberRow {
  pack_id: string;
  id: string;
  nickname: string;
  avatar_seed: string;
  avatar_url: string;
}

export interface SearchSectionResult<T> {
  items: T[];
  total: number;
  hasMore: boolean;
  error?: string;
}

/**
 * Truncates a string to fit within a UTF-8 byte budget without splitting surrogate pairs.
 * Local D1 enforces SQLITE_MAX_LIKE_PATTERN_LENGTH (~50 UTF-8 bytes).
 */
export function truncateUtf8Bytes(input: string, maxBytes: number): string {
  if (!input || maxBytes <= 0) return '';
  let bytes = 0;
  let result = '';
  for (const ch of input) {
    const code = ch.codePointAt(0) ?? 0;
    const chBytes =
      code <= 0x7f ? 1 : code <= 0x7ff ? 2 : code <= 0xffff ? 3 : 4;
    if (bytes + chBytes > maxBytes) {
      break;
    }
    result += ch;
    bytes += chBytes;
  }
  return result;
}

/**
 * Strips structured post search operators (from:, since:, until:, lang:, in:, has:, mentions:, domain:,
 * and negative exclusion terms) to extract the plain keyword suitable for entity matching.
 */
export function extractEntitySearchTerm(rawQuery: string): string {
  const cleaned = rawQuery
    .trim()
    .slice(0, MAX_QUERY_LENGTH)
    .replace(
      /(?:^|\s)-?(?:from|since|until|lang|in|has|mentions|domain):(?:"[^"]*"|[^\s]+)/gi,
      ' ',
    )
    .replace(/(?:^|\s)-"[^"]*"/g, ' ')
    .replace(/(?:^|\s)-(?!-)[^\s]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned;
}

function buildSafeLikePattern(term: string): string {
  const trimmed = truncateUtf8Bytes(
    term.trim().toLowerCase(),
    MAX_LIKE_TERM_UTF8_BYTES,
  );
  if (!trimmed) return '';
  const escaped = escapeSqlLike(trimmed);
  const safeEscaped = truncateUtf8Bytes(escaped, 42);
  // Avoid leaving a dangling escape backslash at the end after truncation
  const cleanEscaped = safeEscaped.endsWith('\\')
    ? safeEscaped.slice(0, -1)
    : safeEscaped;
  return cleanEscaped ? `%${cleanEscaped}%` : '';
}

function buildBidirectionalBlockFilterSql(userAlias: string): string {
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

function setSearchCacheHeaders(
  c: Context<AppEnv>,
  _viewerId: string | null,
): void {
  c.header('Vary', 'Cookie');
  c.header('Cache-Control', 'private, no-store');
}

async function searchUsers(
  db: D1Database,
  rawTerm: string,
  viewerId: string | null,
  limit: number,
  offset: number,
) {
  const normalized = rawTerm.replace(/^@+/, '').trim();
  if (!normalized) {
    return { items: [], total: 0, hasMore: false };
  }
  const qLower = truncateUtf8Bytes(
    normalized.toLowerCase(),
    MAX_LIKE_TERM_UTF8_BYTES,
  );
  const prefixUpper = `${qLower}${UNICODE_PREFIX_UPPER_SUFFIX}`;
  const likePattern = buildSafeLikePattern(normalized);
  if (!likePattern) {
    return { items: [], total: 0, hasMore: false };
  }

  const blockClause = viewerId ? buildBidirectionalBlockFilterSql('u') : '';
  const loggedOutClause = viewerId
    ? ''
    : 'AND COALESCE(u.hide_from_logged_out, 0) = 0';
  const blockParams = viewerId ? [viewerId, viewerId] : [];

  const viewerSelect = viewerId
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
  const viewerJoinParams = viewerId ? [viewerId, viewerId, viewerId] : [];

  const matchWhere = `(
    (u.nickname_lower >= ? AND u.nickname_lower < ?)
    OR u.nickname_lower LIKE ? ESCAPE '\\'
    OR (oa.user_id IS NOT NULL AND (
      LOWER(oa.handle) LIKE ? ESCAPE '\\'
      OR LOWER(oa.badge_label) LIKE ? ESCAPE '\\'
      OR LOWER(oa.description) LIKE ? ESCAPE '\\'
    ))
  )`;
  const matchParams = [
    qLower,
    prefixUpper,
    likePattern,
    likePattern,
    likePattern,
    likePattern,
  ];

  const [countRes, rowsRes] = await db.batch([
    db
      .prepare(
        `SELECT COUNT(*) AS cnt
         FROM users u
         LEFT JOIN official_accounts oa ON oa.user_id = u.id
         WHERE u.status = 'active'
           ${loggedOutClause}
           ${blockClause}
           AND ${matchWhere}`,
      )
      .bind(...blockParams, ...matchParams),
    db
      .prepare(
        `SELECT u.id,
                u.nickname,
                u.avatar_seed,
                COALESCE(up.avatar_url, '') AS avatar_url,
                COALESCE(up.bio, '') AS bio,
                u.followers_count,
                u.is_private,
                CASE WHEN oa.user_id IS NOT NULL THEN 1 ELSE 0 END AS is_official,
                COALESCE(oa.badge_label, '') AS official_badge,
                COALESCE(oa.handle, '') AS official_handle
                ${viewerSelect}
         FROM users u
         LEFT JOIN user_profiles up ON up.user_id = u.id
         LEFT JOIN official_accounts oa ON oa.user_id = u.id
         ${viewerJoins}
         WHERE u.status = 'active'
           ${loggedOutClause}
           ${blockClause}
           AND ${matchWhere}
         ORDER BY CASE WHEN oa.user_id IS NOT NULL THEN 0 ELSE 1 END ASC,
                  CASE
                    WHEN u.nickname_lower = ? OR LOWER(COALESCE(oa.handle, '')) = ? THEN 0
                    WHEN (u.nickname_lower >= ? AND u.nickname_lower < ?)
                      OR (oa.user_id IS NOT NULL AND LOWER(oa.handle) >= ? AND LOWER(oa.handle) < ?) THEN 1
                    ELSE 2
                  END ASC,
                  u.followers_count DESC,
                  u.created_at DESC,
                  u.id DESC
         LIMIT ? OFFSET ?`,
      )
      .bind(
        ...viewerJoinParams,
        ...blockParams,
        ...matchParams,
        qLower,
        qLower,
        qLower,
        prefixUpper,
        qLower,
        prefixUpper,
        limit,
        offset,
      ),
  ]);

  const total = Math.max(
    0,
    Number(
      (countRes?.results?.[0] as { cnt?: number | string } | undefined)?.cnt ??
        0,
    ),
  );
  const rows = (rowsRes?.results ?? []) as SearchUserRow[];
  const items = rows.map((u) => {
    const isOfficial = Boolean(u.is_official);
    const isSelf = Boolean(viewerId && viewerId === u.id);
    return {
      id: u.id,
      nickname: u.nickname,
      ...(u.official_handle ? { handle: u.official_handle } : {}),
      avatarSeed: u.avatar_seed,
      avatarUrl: u.avatar_url ?? '',
      bio: u.bio ?? '',
      followersCount: Number(u.followers_count ?? 0),
      isPrivate: Boolean(u.is_private),
      isOfficial,
      ...(isOfficial ? { officialBadge: u.official_badge || '官方' } : {}),
      isSelf,
      isFollowing: isSelf ? false : Boolean(u.is_following),
      hasRequestedFollow: isSelf ? false : Boolean(u.has_requested_follow),
      followsYou: isSelf ? false : Boolean(u.follows_you),
    };
  });

  return {
    items,
    total,
    hasMore: offset + items.length < total,
  };
}

async function searchTopics(
  db: D1Database,
  rawTerm: string,
  viewerId: string | null,
  limit: number,
  offset: number,
) {
  const normalized = rawTerm.replace(/^#+/, '').trim();
  if (!normalized) {
    return { items: [], total: 0, hasMore: false };
  }
  const qLower = truncateUtf8Bytes(
    normalized.toLowerCase(),
    MAX_LIKE_TERM_UTF8_BYTES,
  );
  const prefixUpper = `${qLower}${UNICODE_PREFIX_UPPER_SUFFIX}`;
  const likePattern = buildSafeLikePattern(normalized);
  if (!likePattern) {
    return { items: [], total: 0, hasMore: false };
  }

  const viewerSelect = viewerId
    ? `, CASE WHEN uft.user_id IS NOT NULL THEN 1 ELSE 0 END AS is_following`
    : '';
  const viewerJoin = viewerId
    ? `LEFT JOIN user_followed_tags uft ON uft.user_id = ? AND uft.tag = ts.tag`
    : '';
  const viewerJoinParams = viewerId ? [viewerId] : [];

  const whereClause = `ts.posts_count > 0
    AND (
      (LOWER(ts.tag) >= ? AND LOWER(ts.tag) < ?)
      OR LOWER(ts.tag) LIKE ? ESCAPE '\\'
    )`;
  const whereParams = [qLower, prefixUpper, likePattern];

  const [countRes, rowsRes] = await db.batch([
    db
      .prepare(
        `SELECT COUNT(*) AS cnt FROM topic_stats ts WHERE ${whereClause}`,
      )
      .bind(...whereParams),
    db
      .prepare(
        `SELECT ts.tag,
                ts.posts_count,
                ts.heat_score
                ${viewerSelect}
         FROM topic_stats ts
         ${viewerJoin}
         WHERE ${whereClause}
         ORDER BY CASE
                    WHEN LOWER(ts.tag) = ? THEN 0
                    WHEN LOWER(ts.tag) >= ? AND LOWER(ts.tag) < ? THEN 1
                    ELSE 2
                  END ASC,
                  ts.heat_score DESC,
                  ts.posts_count DESC,
                  ts.tag ASC
         LIMIT ? OFFSET ?`,
      )
      .bind(
        ...viewerJoinParams,
        ...whereParams,
        qLower,
        qLower,
        prefixUpper,
        limit,
        offset,
      ),
  ]);

  const total = Math.max(
    0,
    Number(
      (countRes?.results?.[0] as { cnt?: number | string } | undefined)?.cnt ??
        0,
    ),
  );
  const rows = (rowsRes?.results ?? []) as SearchTopicRow[];
  const items = rows.map((row) => ({
    tag: row.tag,
    postsCount: Number(row.posts_count ?? 0),
    heatScore: Number(row.heat_score ?? 0),
    isFollowing: Boolean(row.is_following),
  }));

  return {
    items,
    total,
    hasMore: offset + items.length < total,
  };
}

async function searchPublicLists(
  db: D1Database,
  rawTerm: string,
  viewerId: string | null,
  limit: number,
  offset: number,
) {
  const likePattern = buildSafeLikePattern(rawTerm);
  if (!likePattern) {
    return { items: [], total: 0, hasMore: false };
  }
  const qLower = truncateUtf8Bytes(
    rawTerm.trim().toLowerCase(),
    MAX_LIKE_TERM_UTF8_BYTES,
  );
  const prefixUpper = `${qLower}${UNICODE_PREFIX_UPPER_SUFFIX}`;

  const blockClause = viewerId ? buildBidirectionalBlockFilterSql('u') : '';
  const blockParams = viewerId ? [viewerId, viewerId] : [];
  const subSelect = viewerId
    ? `,
       sub.is_pinned AS subscription_is_pinned,
       sub.pinned_order AS subscription_pinned_order,
       sub.created_at AS subscription_created_at,
       sub.updated_at AS subscription_updated_at`
    : '';
  const subJoin = viewerId
    ? `LEFT JOIN user_list_subscriptions sub
         ON sub.list_id = ul.id AND sub.subscriber_id = ?`
    : '';
  const subJoinParams = viewerId ? [viewerId] : [];

  const whereClause = `ul.visibility = 'public'
    AND u.status = 'active'
    ${viewerId ? '' : 'AND COALESCE(u.hide_from_logged_out, 0) = 0'}
    ${blockClause}
    AND (
      LOWER(ul.name) LIKE ? ESCAPE '\\'
      OR LOWER(COALESCE(ul.description, '')) LIKE ? ESCAPE '\\'
    )`;
  const whereParams = [...blockParams, likePattern, likePattern];

  const [countRes, rowsRes] = await db.batch([
    db
      .prepare(
        `SELECT COUNT(*) AS cnt
         FROM user_lists ul
         JOIN users u ON u.id = ul.owner_id
         WHERE ${whereClause}`,
      )
      .bind(...whereParams),
    db
      .prepare(
        `SELECT ul.id, ul.owner_id, ul.name, ul.description, ul.visibility,
                ul.is_pinned, ul.pin_order, ul.is_exclusive, ul.replies_policy,
                ul.created_at, ul.updated_at,
                (SELECT COUNT(*) FROM user_list_members ulm WHERE ulm.list_id = ul.id) AS members_count,
                (SELECT COUNT(*) FROM user_list_subscriptions uls WHERE uls.list_id = ul.id) AS subscribers_count,
                COALESCE(u.nickname, '社区用户') AS owner_nickname,
                COALESCE(u.avatar_seed, ul.owner_id) AS owner_avatar_seed,
                COALESCE(up.avatar_url, '') AS owner_avatar_url,
                COALESCE(up.bio, '') AS owner_bio,
                COALESCE(u.is_private, 0) AS owner_is_private,
                COALESCE(u.noindex, 0) AS owner_noindex,
                CASE WHEN oa.user_id IS NOT NULL THEN 1 ELSE 0 END AS owner_is_official,
                COALESCE(oa.badge_label, '') AS owner_official_badge
                ${subSelect}
         FROM user_lists ul
         JOIN users u ON u.id = ul.owner_id
         LEFT JOIN user_profiles up ON up.user_id = ul.owner_id
         LEFT JOIN official_accounts oa ON oa.user_id = ul.owner_id
         ${subJoin}
         WHERE ${whereClause}
         ORDER BY CASE
                    WHEN LOWER(ul.name) = ? THEN 0
                    WHEN LOWER(ul.name) >= ? AND LOWER(ul.name) < ? THEN 1
                    WHEN LOWER(ul.name) LIKE ? ESCAPE '\\' THEN 2
                    ELSE 3
                  END ASC,
                  subscribers_count DESC,
                  members_count DESC,
                  ul.updated_at DESC,
                  ul.id DESC
         LIMIT ? OFFSET ?`,
      )
      .bind(
        ...subJoinParams,
        ...whereParams,
        qLower,
        qLower,
        prefixUpper,
        likePattern,
        limit,
        offset,
      ),
  ]);

  const total = Math.max(
    0,
    Number(
      (countRes?.results?.[0] as { cnt?: number | string } | undefined)?.cnt ??
        0,
    ),
  );
  const rows = (rowsRes?.results ?? []) as SearchListRow[];
  const items = rows.map((row) => {
    const isOwner = Boolean(viewerId && row.owner_id === viewerId);
    const hasSubscription = Boolean(row.subscription_created_at);
    return {
      id: row.id,
      ownerId: row.owner_id,
      name: row.name,
      description: row.description ?? '',
      visibility: normalizeListVisibility(row.visibility),
      isPinned: isOwner
        ? Boolean(row.is_pinned)
        : Boolean(row.subscription_is_pinned),
      pinOrder: isOwner
        ? Number(row.pin_order ?? 0)
        : Number(row.subscription_pinned_order ?? 0),
      isExclusive: Boolean(row.is_exclusive),
      repliesPolicy: normalizeListRepliesPolicy(row.replies_policy),
      membersCount: Number(row.members_count ?? 0),
      subscribersCount: Number(row.subscribers_count ?? 0),
      sharePath: `/lists/${encodeURIComponent(row.id)}`,
      isOwner,
      isSubscribed: hasSubscription,
      owner: {
        id: row.owner_id,
        nickname: row.owner_nickname || '社区用户',
        avatarSeed: row.owner_avatar_seed || row.owner_id,
        avatarUrl: row.owner_avatar_url || '',
        bio: row.owner_bio ?? '',
        isPrivate: Boolean(row.owner_is_private),
        noindex: Boolean(row.owner_noindex),
        isOfficial: Boolean(row.owner_is_official),
        officialBadge:
          row.owner_official_badge || (row.owner_is_official ? '官方' : ''),
      },
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  });

  return {
    items,
    total,
    hasMore: offset + items.length < total,
  };
}

async function loadStarterPackPreviewMembers(
  db: D1Database,
  packIds: string[],
  viewerId: string | null,
) {
  const previewMap = new Map<
    string,
    Array<{
      id: string;
      nickname: string;
      avatarSeed: string;
      avatarUrl: string;
    }>
  >();
  if (packIds.length === 0) return previewMap;

  const placeholders = packIds.map(() => '?').join(', ');
  const blockClause = viewerId ? buildBidirectionalBlockFilterSql('u') : '';
  const params = viewerId ? [...packIds, viewerId, viewerId] : packIds;

  const previewRes = await db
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
           ${viewerId ? '' : 'AND COALESCE(u.hide_from_logged_out, 0) = 0'}
           ${blockClause}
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
    .bind(...params)
    .all<StarterPackPreviewMemberRow>();

  for (const member of previewRes.results ?? []) {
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

async function searchStarterPacks(
  db: D1Database,
  rawTerm: string,
  viewerId: string | null,
  limit: number,
  offset: number,
) {
  const likePattern = buildSafeLikePattern(rawTerm);
  if (!likePattern) {
    return { items: [], total: 0, hasMore: false };
  }
  const qLower = truncateUtf8Bytes(
    rawTerm.trim().toLowerCase(),
    MAX_LIKE_TERM_UTF8_BYTES,
  );
  const prefixUpper = `${qLower}${UNICODE_PREFIX_UPPER_SUFFIX}`;

  const blockClause = viewerId ? buildBidirectionalBlockFilterSql('u') : '';
  const blockParams = viewerId ? [viewerId, viewerId] : [];

  const whereClause = `u.status = 'active'
    AND u.is_private = 0
    ${viewerId ? '' : 'AND COALESCE(u.hide_from_logged_out, 0) = 0'}
    ${blockClause}
    AND EXISTS (
      SELECT 1
      FROM starter_pack_members spm
      JOIN users mu ON mu.id = spm.member_user_id AND mu.status = 'active'
      WHERE spm.pack_id = sp.id
    )
    AND (
      LOWER(sp.title) LIKE ? ESCAPE '\\'
      OR LOWER(COALESCE(sp.description, '')) LIKE ? ESCAPE '\\'
    )`;
  const whereParams = [...blockParams, likePattern, likePattern];

  const [countRes, rowsRes] = await db.batch([
    db
      .prepare(
        `SELECT COUNT(*) AS cnt
         FROM starter_packs sp
         CROSS JOIN users u ON u.id = sp.owner_id
         WHERE ${whereClause}`,
      )
      .bind(...whereParams),
    db
      .prepare(
        `SELECT sp.id, sp.owner_id, sp.title, sp.description, sp.created_at, sp.updated_at,
                u.nickname AS creator_nickname,
                u.avatar_seed AS creator_avatar_seed,
                COALESCE(up.avatar_url, '') AS creator_avatar_url,
                COALESCE(up.bio, '') AS creator_bio,
                u.is_private AS creator_is_private,
                u.noindex AS creator_noindex,
                CASE WHEN oa.user_id IS NOT NULL THEN 1 ELSE 0 END AS creator_is_official,
                COALESCE(oa.badge_label, '') AS creator_official_badge,
                (SELECT COUNT(*)
                 FROM starter_pack_members spm
                 CROSS JOIN users mu ON mu.id = spm.member_user_id AND mu.status = 'active'
                 WHERE spm.pack_id = sp.id) AS members_count
         FROM starter_packs sp
         CROSS JOIN users u ON u.id = sp.owner_id
         LEFT JOIN user_profiles up ON up.user_id = u.id
         LEFT JOIN official_accounts oa ON oa.user_id = u.id
         WHERE ${whereClause}
         ORDER BY CASE
                    WHEN LOWER(sp.title) = ? THEN 0
                    WHEN LOWER(sp.title) >= ? AND LOWER(sp.title) < ? THEN 1
                    WHEN LOWER(sp.title) LIKE ? ESCAPE '\\' THEN 2
                    ELSE 3
                  END ASC,
                  sp.updated_at DESC,
                  sp.created_at DESC,
                  sp.id DESC
         LIMIT ? OFFSET ?`,
      )
      .bind(
        ...whereParams,
        qLower,
        qLower,
        prefixUpper,
        likePattern,
        limit,
        offset,
      ),
  ]);

  const total = Math.max(
    0,
    Number(
      (countRes?.results?.[0] as { cnt?: number | string } | undefined)?.cnt ??
        0,
    ),
  );
  const rows = (rowsRes?.results ?? []) as SearchStarterPackRow[];
  const previewMap = await loadStarterPackPreviewMembers(
    db,
    rows.map((row) => row.id),
    viewerId,
  );

  const items = rows.map((row) => {
    const isOfficial = Boolean(row.creator_is_official);
    return {
      id: row.id,
      ownerId: row.owner_id,
      title: row.title,
      description: row.description ?? '',
      membersCount: Number(row.members_count ?? 0),
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      isOwner: Boolean(viewerId && viewerId === row.owner_id),
      creator: {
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
      },
      previewMembers: previewMap.get(row.id) ?? [],
    };
  });

  return {
    items,
    total,
    hasMore: offset + items.length < total,
  };
}

async function searchPostsViaRoute(
  c: Context<AppEnv>,
  params: {
    q: string;
    author: string;
    since: string;
    until: string;
    lang: string;
    has: string;
    exclude: string;
    mentions: string;
    domain: string;
    sort: string;
    limit: number;
    offset: number;
  },
): Promise<{
  status: number;
  items: unknown[];
  total: number;
  hasMore: boolean;
  error?: string;
}> {
  const hasAnyPostCriteria = Boolean(
    params.q ||
      params.author ||
      params.since ||
      params.until ||
      params.lang ||
      params.has ||
      params.exclude ||
      params.mentions ||
      params.domain,
  );
  if (!hasAnyPostCriteria) {
    return { status: 200, items: [], total: 0, hasMore: false };
  }

  const reqUrl = new URL(c.req.url);
  const internalUrl = new URL('/', reqUrl.origin);
  if (params.q) internalUrl.searchParams.set('q', params.q);
  if (params.author) internalUrl.searchParams.set('author', params.author);
  if (params.since) internalUrl.searchParams.set('since', params.since);
  if (params.until) internalUrl.searchParams.set('until', params.until);
  if (params.lang) internalUrl.searchParams.set('lang', params.lang);
  if (params.has) internalUrl.searchParams.set('has', params.has);
  if (params.exclude) internalUrl.searchParams.set('exclude', params.exclude);
  if (params.mentions)
    internalUrl.searchParams.set('mentions', params.mentions);
  if (params.domain) internalUrl.searchParams.set('domain', params.domain);
  if (params.sort) internalUrl.searchParams.set('sort', params.sort);
  internalUrl.searchParams.set('limit', String(params.limit));
  internalUrl.searchParams.set('offset', String(params.offset));

  const headers = new Headers();
  const cookieHeader = c.req.header('cookie');
  if (cookieHeader) {
    headers.set('cookie', cookieHeader);
  }

  let execCtx: typeof c.executionCtx | undefined;
  try {
    execCtx = c.executionCtx;
  } catch {
    execCtx = undefined;
  }

  const internalRes = await postRoutes.fetch(
    new Request(internalUrl.toString(), { method: 'GET', headers }),
    c.env,
    execCtx,
  );

  const payload = (await internalRes.json().catch(() => ({}))) as {
    posts?: unknown[];
    total?: number;
    hasMore?: boolean;
    error?: string;
  };

  if (!internalRes.ok) {
    return {
      status: internalRes.status,
      items: [],
      total: 0,
      hasMore: false,
      error: payload.error || '搜索动态失败',
    };
  }

  return {
    status: 200,
    items: Array.isArray(payload.posts) ? payload.posts : [],
    total: Number(payload.total ?? 0),
    hasMore: Boolean(payload.hasMore),
  };
}

export const searchRoutes = new Hono<AppEnv>();

// GET /api/search/suggestions?q=...&limit=4
// Lightweight debounced typeahead suggestions for active users & topics.
searchRoutes.get('/suggestions', async (c) => {
  const rawQuery = (c.req.query('q') || '').trim().slice(0, MAX_QUERY_LENGTH);
  const limitRaw = c.req.query('limit');
  const limit =
    limitRaw !== undefined && limitRaw !== ''
      ? Number(limitRaw)
      : DEFAULT_SUGGESTIONS_LIMIT;

  if (
    limitRaw === '' ||
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > MAX_SUGGESTIONS_LIMIT
  ) {
    return c.json(
      { error: `limit 参数需为 1 到 ${MAX_SUGGESTIONS_LIMIT} 的整数` },
      400,
    );
  }

  const viewer = await getSessionUser(c);
  const viewerId = viewer?.id ?? null;
  setSearchCacheHeaders(c, viewerId);

  const entityTerm = extractEntitySearchTerm(rawQuery);
  if (!entityTerm) {
    return c.json({
      query: rawQuery,
      users: [],
      topics: [],
    });
  }

  const [usersRes, topicsRes] = await Promise.all([
    searchUsers(c.env.DB, entityTerm, viewerId, limit, 0),
    searchTopics(c.env.DB, entityTerm, viewerId, limit, 0),
  ]);

  return c.json({
    query: rawQuery,
    users: usersRes.items,
    topics: topicsRes.items,
  });
});

// GET /api/search?q=...&type=all|posts|users|topics|lists|starter_packs&limit=...&offset=...&page=...&author=...&since=...&until=...&lang=...&sort=...
searchRoutes.get('/', async (c) => {
  const rawQuery = (c.req.query('q') || '').trim().slice(0, MAX_QUERY_LENGTH);
  const typeRaw = (c.req.query('type') || 'all').trim().toLowerCase();
  if (!VALID_SEARCH_TYPES.has(typeRaw)) {
    return c.json(
      {
        error:
          'type 参数无效，仅支持 all、posts、users、topics、lists、starter_packs',
      },
      400,
    );
  }
  const searchType = typeRaw as UnifiedSearchType;

  const sortRaw = (c.req.query('sort') || 'latest').trim().toLowerCase();
  if (!VALID_POST_SORTS.has(sortRaw)) {
    return c.json(
      { error: 'sort 参数无效，仅支持 latest、hot、following' },
      400,
    );
  }

  const defaultLimit =
    searchType === 'all' ? DEFAULT_ALL_SECTION_LIMIT : DEFAULT_SINGLE_LIMIT;
  const maxLimit =
    searchType === 'all' ? MAX_ALL_SECTION_LIMIT : MAX_SINGLE_LIMIT;

  const limitRaw = c.req.query('limit');
  const limit =
    limitRaw !== undefined && limitRaw !== '' ? Number(limitRaw) : defaultLimit;
  if (
    limitRaw === '' ||
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > maxLimit
  ) {
    return c.json({ error: `limit 参数需为 1 到 ${maxLimit} 的整数` }, 400);
  }

  const offsetRaw = c.req.query('offset');
  const pageRaw = c.req.query('page');
  let offset = 0;
  if (offsetRaw !== undefined && offsetRaw !== '') {
    const parsedOffset = Number(offsetRaw);
    if (!Number.isInteger(parsedOffset) || parsedOffset < 0) {
      return c.json({ error: 'offset 参数需为非负整数' }, 400);
    }
    offset = parsedOffset;
  } else if (pageRaw !== undefined && pageRaw !== '') {
    const parsedPage = Number(pageRaw);
    if (!Number.isInteger(parsedPage) || parsedPage < 1) {
      return c.json({ error: 'page 参数需为正整数' }, 400);
    }
    offset = (parsedPage - 1) * limit;
  }

  const author = (c.req.query('author') || '').trim().slice(0, 64);
  const since = (c.req.query('since') || '').trim().slice(0, 32);
  const until = (c.req.query('until') || '').trim().slice(0, 32);
  const lang = (c.req.query('lang') || '').trim().toLowerCase().slice(0, 32);
  const has = (c.req.query('has') || '').trim().slice(0, 64);
  const exclude = (c.req.query('exclude') || '').trim().slice(0, 200);
  const mentions = (c.req.query('mentions') || '').trim().slice(0, 128);
  const domain = (c.req.query('domain') || '').trim().slice(0, 128);

  const viewer = await getSessionUser(c);
  const viewerId = viewer?.id ?? null;
  setSearchCacheHeaders(c, viewerId);

  const entityTerm = extractEntitySearchTerm(rawQuery);

  if (searchType === 'all') {
    const [postsRes, usersRes, topicsRes, listsRes, starterPacksRes] =
      await Promise.all([
        searchPostsViaRoute(c, {
          q: rawQuery,
          author,
          since,
          until,
          lang,
          has,
          exclude,
          mentions,
          domain,
          sort: sortRaw,
          limit,
          offset: 0,
        }),
        entityTerm
          ? searchUsers(c.env.DB, entityTerm, viewerId, limit, 0)
          : Promise.resolve({ items: [], total: 0, hasMore: false }),
        entityTerm
          ? searchTopics(c.env.DB, entityTerm, viewerId, limit, 0)
          : Promise.resolve({ items: [], total: 0, hasMore: false }),
        entityTerm
          ? searchPublicLists(c.env.DB, entityTerm, viewerId, limit, 0)
          : Promise.resolve({ items: [], total: 0, hasMore: false }),
        entityTerm
          ? searchStarterPacks(c.env.DB, entityTerm, viewerId, limit, 0)
          : Promise.resolve({ items: [], total: 0, hasMore: false }),
      ]);

    if (postsRes.status === 400) {
      return c.json({ error: postsRes.error || '搜索参数无效' }, 400);
    }

    return c.json({
      query: rawQuery,
      type: 'all' as const,
      sections: {
        posts: {
          items: postsRes.items,
          total: postsRes.total,
          hasMore: postsRes.hasMore,
          ...(postsRes.error ? { error: postsRes.error } : {}),
        },
        users: usersRes,
        topics: topicsRes,
        lists: listsRes,
        starter_packs: starterPacksRes,
      },
    });
  }

  if (searchType === 'posts') {
    const postsRes = await searchPostsViaRoute(c, {
      q: rawQuery,
      author,
      since,
      until,
      lang,
      has,
      exclude,
      mentions,
      domain,
      sort: sortRaw,
      limit,
      offset,
    });
    if (postsRes.status !== 200) {
      return c.json(
        { error: postsRes.error || '搜索动态失败' },
        postsRes.status as 400 | 401 | 403 | 500,
      );
    }
    return c.json({
      query: rawQuery,
      type: 'posts' as const,
      items: postsRes.items,
      total: postsRes.total,
      hasMore: postsRes.hasMore,
      limit,
      offset,
    });
  }

  if (searchType === 'users') {
    const res = entityTerm
      ? await searchUsers(c.env.DB, entityTerm, viewerId, limit, offset)
      : { items: [], total: 0, hasMore: false };
    return c.json({
      query: rawQuery,
      type: 'users' as const,
      ...res,
      limit,
      offset,
    });
  }

  if (searchType === 'topics') {
    const res = entityTerm
      ? await searchTopics(c.env.DB, entityTerm, viewerId, limit, offset)
      : { items: [], total: 0, hasMore: false };
    return c.json({
      query: rawQuery,
      type: 'topics' as const,
      ...res,
      limit,
      offset,
    });
  }

  if (searchType === 'lists') {
    const res = entityTerm
      ? await searchPublicLists(c.env.DB, entityTerm, viewerId, limit, offset)
      : { items: [], total: 0, hasMore: false };
    return c.json({
      query: rawQuery,
      type: 'lists' as const,
      ...res,
      limit,
      offset,
    });
  }

  const res = entityTerm
    ? await searchStarterPacks(c.env.DB, entityTerm, viewerId, limit, offset)
    : { items: [], total: 0, hasMore: false };
  return c.json({
    query: rawQuery,
    type: 'starter_packs' as const,
    ...res,
    limit,
    offset,
  });
});
