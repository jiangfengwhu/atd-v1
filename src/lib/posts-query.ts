import type { D1Database } from '@cloudflare/workers-types';
import {
  buildFeedbackTicketsStatementsForPostIds,
  type FeedbackTicketRow,
  type FeedbackTicketSummary,
  mapFeedbackTicketRows,
} from './feedback-tickets';
import {
  buildMentionsStatementsForPostIds,
  mapMentionRows,
  type PostMentionRow,
  type ResolvedMention,
} from './mentions';

export interface PostRow {
  id: string;
  author_id: string;
  content: string;
  image_url: string;
  tags_json: string;
  likes_count: number;
  comments_count: number;
  views_count?: number | null;
  bookmarks_count?: number | null;
  shares_count?: number | null;
  created_at: string;
  updated_at?: string | null;
  edited_at?: string | null;
  author_nickname: string;
  author_avatar_seed: string;
  author_avatar_url?: string | null;
  author_is_official?: number | null;
  author_official_badge?: string | null;
  liked_by_me?: number;
  bookmarked_by_me?: number;
}

export interface SerializedPost {
  id: string;
  content: string;
  imageUrl: string;
  tags: string[];
  mentions: ResolvedMention[];
  feedbackTicket: FeedbackTicketSummary | null;
  likesCount: number;
  commentsCount: number;
  viewsCount: number;
  bookmarksCount: number;
  sharesCount: number;
  likedByMe: boolean;
  bookmarkedByMe: boolean;
  author: {
    id: string;
    nickname: string;
    avatarSeed: string;
    avatarUrl: string;
    isOfficial: boolean;
    officialBadge?: string;
  };
  createdAt: string;
  updatedAt: string;
  editedAt: string | null;
}

export interface BuildPostSelectQueryOptions {
  fromClause?: string;
  postAlias?: string;
  includeViewerState: boolean;
  fixedBookmarkedByMe?: boolean;
  whereClause?: string;
  orderByClause?: string;
  limitClause?: string;
}

function parseTagsJson(raw: string): string[] {
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((x): x is string => typeof x === 'string')
      : [];
  } catch {
    return [];
  }
}

export function serializePost(
  row: PostRow,
  mentions: ResolvedMention[] = [],
  feedbackTicket: FeedbackTicketSummary | null = null,
): SerializedPost {
  const isOfficial = Boolean(row.author_is_official);
  return {
    id: row.id,
    content: row.content,
    imageUrl: row.image_url,
    tags: parseTagsJson(row.tags_json),
    mentions,
    feedbackTicket,
    likesCount: Number(row.likes_count),
    commentsCount: Number(row.comments_count),
    viewsCount: Number(row.views_count ?? 0),
    bookmarksCount: Number(row.bookmarks_count ?? 0),
    sharesCount: Number(row.shares_count ?? 0),
    likedByMe: Boolean(row.liked_by_me),
    bookmarkedByMe: Boolean(row.bookmarked_by_me),
    author: {
      id: row.author_id,
      nickname: row.author_nickname,
      avatarSeed: row.author_avatar_seed,
      avatarUrl: row.author_avatar_url ?? '',
      isOfficial,
      ...(isOfficial
        ? { officialBadge: row.author_official_badge || '官方' }
        : {}),
    },
    createdAt: row.created_at,
    updatedAt: row.updated_at || row.created_at,
    editedAt: row.edited_at ?? null,
  };
}

function normalizeClause(
  clause: string | undefined,
  keyword: string,
): string | null {
  const trimmed = clause?.trim();
  if (!trimmed) return null;
  const pattern = new RegExp(`^${keyword}\\b`, 'i');
  return pattern.test(trimmed) ? trimmed : `${keyword} ${trimmed}`;
}

export function buildPostSelectQuery(
  options: BuildPostSelectQueryOptions,
): string {
  const alias = options.postAlias?.trim() || 'p';
  const fromSql =
    normalizeClause(options.fromClause, 'FROM') ?? `FROM posts ${alias}`;
  const whereSql = normalizeClause(options.whereClause, 'WHERE');
  const orderBySql = normalizeClause(options.orderByClause, 'ORDER BY');
  const limitSql = options.limitClause?.trim() || null;

  const likedByMeExpr = options.includeViewerState
    ? 'CASE WHEN pl_me.user_id IS NOT NULL THEN 1 ELSE 0 END AS liked_by_me'
    : '0 AS liked_by_me';

  const bookmarkedByMeExpr = options.fixedBookmarkedByMe
    ? '1 AS bookmarked_by_me'
    : options.includeViewerState
      ? 'CASE WHEN pb_me.user_id IS NOT NULL THEN 1 ELSE 0 END AS bookmarked_by_me'
      : '0 AS bookmarked_by_me';

  const lines = [
    `SELECT ${alias}.id, ${alias}.author_id, ${alias}.content, ${alias}.image_url, ${alias}.tags_json,`,
    `       ${alias}.likes_count, ${alias}.comments_count, ${alias}.created_at, ${alias}.updated_at, ${alias}.edited_at,`,
    '       COALESCE(pm.views_count, 0) AS views_count,',
    '       COALESCE(pm.bookmarks_count, 0) AS bookmarks_count,',
    '       COALESCE(pm.shares_count, 0) AS shares_count,',
    '       u.nickname AS author_nickname, u.avatar_seed AS author_avatar_seed,',
    "       COALESCE(up.avatar_url, '') AS author_avatar_url,",
    '       CASE WHEN oa.user_id IS NOT NULL THEN 1 ELSE 0 END AS author_is_official,',
    "       COALESCE(oa.badge_label, '') AS author_official_badge,",
    `       ${likedByMeExpr},`,
    `       ${bookmarkedByMeExpr}`,
    fromSql,
    `JOIN users u ON u.id = ${alias}.author_id`,
    'LEFT JOIN user_profiles up ON up.user_id = u.id',
    'LEFT JOIN official_accounts oa ON oa.user_id = u.id',
    `LEFT JOIN post_metrics pm ON pm.post_id = ${alias}.id`,
  ];

  if (options.includeViewerState) {
    lines.push(
      `LEFT JOIN post_likes pl_me ON pl_me.post_id = ${alias}.id AND pl_me.user_id = ?`,
    );
    if (!options.fixedBookmarkedByMe) {
      lines.push(
        `LEFT JOIN post_bookmarks pb_me ON pb_me.post_id = ${alias}.id AND pb_me.user_id = ?`,
      );
    }
  }

  if (whereSql) {
    lines.push(whereSql);
  }
  if (orderBySql) {
    lines.push(orderBySql);
  }
  if (limitSql) {
    lines.push(limitSql);
  }

  return lines.join('\n');
}

export async function fetchPostEnrichments(
  db: D1Database,
  postIds: string[],
): Promise<{
  mentionsMap: Map<string, ResolvedMention[]>;
  ticketsMap: Map<string, FeedbackTicketSummary>;
}> {
  if (postIds.length === 0) {
    return { mentionsMap: new Map(), ticketsMap: new Map() };
  }

  const mentionStmts = buildMentionsStatementsForPostIds(db, postIds);
  const ticketStmts = buildFeedbackTicketsStatementsForPostIds(db, postIds);
  const batchResults = await db.batch([...mentionStmts, ...ticketStmts]);

  const mentionRows: PostMentionRow[] = [];
  for (let i = 0; i < mentionStmts.length; i += 1) {
    const rows = batchResults[i]?.results as PostMentionRow[] | undefined;
    if (rows) mentionRows.push(...rows);
  }

  const ticketRows: FeedbackTicketRow[] = [];
  for (let i = mentionStmts.length; i < batchResults.length; i += 1) {
    const rows = batchResults[i]?.results as FeedbackTicketRow[] | undefined;
    if (rows) ticketRows.push(...rows);
  }

  return {
    mentionsMap: mapMentionRows(mentionRows),
    ticketsMap: mapFeedbackTicketRows(ticketRows),
  };
}

export async function hydratePosts(
  db: D1Database,
  rows: PostRow[],
): Promise<SerializedPost[]> {
  if (rows.length === 0) {
    return [];
  }

  const postIds = rows.map((row) => row.id);
  const { mentionsMap, ticketsMap } = await fetchPostEnrichments(db, postIds);

  return rows.map((row) =>
    serializePost(
      row,
      mentionsMap.get(row.id) ?? [],
      ticketsMap.get(row.id) ?? null,
    ),
  );
}
