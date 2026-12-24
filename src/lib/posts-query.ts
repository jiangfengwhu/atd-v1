import type {
  D1Database,
  D1PreparedStatement,
} from '@cloudflare/workers-types';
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
import {
  buildPollsStatementsForPostIds,
  mapPollRows,
  type PollSummary,
  type PostPollOptionRow,
  type PostPollRow,
  type PostPollVoteRow,
} from './polls';
import {
  normalizePostVisibility,
  type PostVisibility,
  resolveVisibleFollowerPostIds,
} from './post-visibility';
import {
  buildBatchQuotePermissionStatements,
  buildDetachedQuotesStatementsForQuotingPostIds,
  type DetachedQuoteRow,
  evaluateQuotePermission,
  makeDetachedQuoteKey,
  normalizeQuotePolicy,
  type QuotePolicy,
} from './quote-policy';
import { normalizeReplyPolicy, type ReplyPolicy } from './reply-policy';
import {
  buildAuthorVisibilityFilter,
  buildPostMutedWordsFilter,
} from './safety';
import { MAX_POST_IMAGES, type PostImageItem } from './validation';

export type { PollSummary, PostImageItem, PostVisibility, QuotePolicy };

const QUERY_CHUNK_SIZE = 50;

export interface QuotedPostSummary {
  id: string;
  unavailable: boolean;
  detached?: boolean;
  content: string;
  imageUrl: string;
  images: PostImageItem[];
  tags: string[];
  contentWarning: string;
  isSensitive: boolean;
  visibility: PostVisibility;
  author: {
    id: string;
    nickname: string;
    avatarSeed: string;
    avatarUrl: string;
    isOfficial: boolean;
    officialBadge?: string;
  } | null;
  createdAt: string | null;
  editedAt?: string | null;
}

export interface RepostedByMeta {
  userId: string;
  nickname: string;
  avatarSeed: string;
  avatarUrl: string;
  repostedAt: string;
}

export interface QuotedPostRow {
  id: string;
  author_id: string;
  content: string;
  image_url: string;
  images_json?: string | null;
  tags_json: string;
  content_warning?: string | null;
  is_sensitive?: number | null;
  quote_policy?: string | null;
  visibility?: string | null;
  created_at: string;
  edited_at?: string | null;
  author_nickname: string;
  author_avatar_seed: string;
  author_avatar_url?: string | null;
  author_is_official?: number | null;
  author_official_badge?: string | null;
}

export interface PostRow {
  id: string;
  author_id: string;
  content: string;
  image_url: string;
  images_json?: string | null;
  tags_json: string;
  content_warning?: string | null;
  is_sensitive?: number | null;
  quoted_post_id?: string | null;
  reply_policy?: string | null;
  quote_policy?: string | null;
  visibility?: string | null;
  thread_root_id?: string | null;
  parent_post_id?: string | null;
  thread_position?: number | null;
  thread_count?: number | null;
  likes_count: number;
  comments_count: number;
  views_count?: number | null;
  bookmarks_count?: number | null;
  shares_count?: number | null;
  reposts_count?: number | null;
  quotes_count?: number | null;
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
  reposted_by_me?: number;
  is_thread_muted?: number;
  has_mentions?: number;
  has_feedback_ticket?: number;
  has_poll?: number;
  is_pinned?: number | null;
  reposted_by_id?: string | null;
  reposted_by_nickname?: string | null;
  reposted_by_avatar_seed?: string | null;
  reposted_by_avatar_url?: string | null;
  reposted_at?: string | null;
  matched_topic_tag?: string | null;
}

export interface SerializedPost {
  id: string;
  content: string;
  imageUrl: string;
  images: PostImageItem[];
  tags: string[];
  contentWarning: string;
  isSensitive: boolean;
  mentions: ResolvedMention[];
  feedbackTicket: FeedbackTicketSummary | null;
  poll?: PollSummary | null;
  likesCount: number;
  commentsCount: number;
  viewsCount: number;
  bookmarksCount: number;
  sharesCount: number;
  repostsCount: number;
  quotesCount: number;
  likedByMe: boolean;
  bookmarkedByMe: boolean;
  repostedByMe: boolean;
  isThreadMuted: boolean;
  isPinned: boolean;
  quotedPost: QuotedPostSummary | null;
  repostedBy?: RepostedByMeta;
  matchedTopicTag?: string;
  replyPolicy: ReplyPolicy;
  quotePolicy: QuotePolicy;
  visibility: PostVisibility;
  canReply?: boolean;
  replyDisabledReason?: string | null;
  canQuote?: boolean;
  quoteDisabledReason?: string | null;
  threadRootId: string | null;
  parentPostId: string | null;
  threadPosition: number;
  threadCount: number;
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
  extraSelectSql?: string;
  extraJoinSql?: string;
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

export function parsePostImages(
  imagesJson: string | null | undefined,
  fallbackImageUrl: string | null | undefined,
): PostImageItem[] {
  const out: PostImageItem[] = [];
  if (typeof imagesJson === 'string' && imagesJson.trim()) {
    try {
      const parsed = JSON.parse(imagesJson) as unknown;
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          if (out.length >= MAX_POST_IMAGES) break;
          if (!item || typeof item !== 'object' || Array.isArray(item)) {
            continue;
          }
          const rec = item as { url?: unknown; alt?: unknown };
          const url = typeof rec.url === 'string' ? rec.url.trim() : '';
          if (!url) continue;
          const alt = typeof rec.alt === 'string' ? rec.alt.trim() : '';
          out.push({ url, alt });
        }
      }
    } catch {
      // Ignore malformed JSON and fall back to image_url
    }
  }

  if (out.length > 0) {
    return out;
  }

  const fallback =
    typeof fallbackImageUrl === 'string' ? fallbackImageUrl.trim() : '';
  if (fallback) {
    return [{ url: fallback, alt: '' }];
  }
  return [];
}

export function serializeQuotedPost(row: QuotedPostRow): QuotedPostSummary {
  const isOfficial = Boolean(row.author_is_official);
  const images = parsePostImages(row.images_json, row.image_url);
  const imageUrl = row.image_url || images[0]?.url || '';
  return {
    id: row.id,
    unavailable: false,
    content: row.content,
    imageUrl,
    images,
    tags: parseTagsJson(row.tags_json),
    contentWarning: row.content_warning ?? '',
    isSensitive: Boolean(row.is_sensitive),
    visibility: normalizePostVisibility(row.visibility),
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
    editedAt: row.edited_at ?? null,
  };
}

export function buildUnavailableQuotedPost(
  postId: string,
  options?: { detached?: boolean },
): QuotedPostSummary {
  return {
    id: postId,
    unavailable: true,
    ...(options?.detached ? { detached: true } : {}),
    content: '',
    imageUrl: '',
    images: [],
    tags: [],
    contentWarning: '',
    isSensitive: false,
    visibility: 'public',
    author: null,
    createdAt: null,
    editedAt: null,
  };
}

export function serializePost(
  row: PostRow,
  mentions: ResolvedMention[] = [],
  feedbackTicket: FeedbackTicketSummary | null = null,
  quotedPost: QuotedPostSummary | null = null,
  repostedByMeOverride?: boolean,
  poll: PollSummary | null = null,
  replyPermission?: { canReply: boolean; replyDisabledReason: string | null },
  quotePermission?: { canQuote: boolean; quoteDisabledReason: string | null },
): SerializedPost {
  const isOfficial = Boolean(row.author_is_official);
  const repostedBy: RepostedByMeta | undefined =
    row.reposted_by_id && row.reposted_by_nickname
      ? {
          userId: row.reposted_by_id,
          nickname: row.reposted_by_nickname,
          avatarSeed: row.reposted_by_avatar_seed ?? '',
          avatarUrl: row.reposted_by_avatar_url ?? '',
          repostedAt: row.reposted_at ?? row.created_at,
        }
      : undefined;

  const images = parsePostImages(row.images_json, row.image_url);
  const imageUrl = row.image_url || images[0]?.url || '';

  return {
    id: row.id,
    content: row.content,
    imageUrl,
    images,
    tags: parseTagsJson(row.tags_json),
    contentWarning: row.content_warning ?? '',
    isSensitive: Boolean(row.is_sensitive),
    mentions,
    feedbackTicket,
    ...(poll ? { poll } : {}),
    likesCount: Number(row.likes_count),
    commentsCount: Number(row.comments_count),
    viewsCount: Number(row.views_count ?? 0),
    bookmarksCount: Number(row.bookmarks_count ?? 0),
    sharesCount: Number(row.shares_count ?? 0),
    repostsCount: Number(row.reposts_count ?? 0),
    quotesCount: Number(row.quotes_count ?? 0),
    likedByMe: Boolean(row.liked_by_me),
    bookmarkedByMe: Boolean(row.bookmarked_by_me),
    repostedByMe:
      repostedByMeOverride !== undefined
        ? repostedByMeOverride
        : Boolean(row.reposted_by_me),
    isThreadMuted: Boolean(row.is_thread_muted),
    isPinned: Boolean(row.is_pinned),
    quotedPost,
    ...(repostedBy ? { repostedBy } : {}),
    ...(row.matched_topic_tag
      ? { matchedTopicTag: row.matched_topic_tag }
      : {}),
    replyPolicy: normalizeReplyPolicy(row.reply_policy),
    quotePolicy: normalizeQuotePolicy(row.quote_policy),
    visibility: normalizePostVisibility(row.visibility),
    ...(replyPermission
      ? {
          canReply: replyPermission.canReply,
          replyDisabledReason: replyPermission.replyDisabledReason,
        }
      : {}),
    ...(quotePermission
      ? {
          canQuote: quotePermission.canQuote,
          quoteDisabledReason: quotePermission.quoteDisabledReason,
        }
      : {}),
    threadRootId: row.thread_root_id ?? null,
    parentPostId: row.parent_post_id ?? null,
    threadPosition: Number(row.thread_position ?? 0),
    threadCount: Number(row.thread_count ?? 1),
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
  const extraSelect = options.extraSelectSql?.trim() || null;
  const extraJoin = options.extraJoinSql?.trim() || null;

  const likedByMeExpr = options.includeViewerState
    ? 'CASE WHEN pl_me.user_id IS NOT NULL THEN 1 ELSE 0 END AS liked_by_me'
    : '0 AS liked_by_me';

  const bookmarkedByMeExpr = options.fixedBookmarkedByMe
    ? '1 AS bookmarked_by_me'
    : options.includeViewerState
      ? 'CASE WHEN pb_me.user_id IS NOT NULL THEN 1 ELSE 0 END AS bookmarked_by_me'
      : '0 AS bookmarked_by_me';

  const repostedByMeExpr = options.includeViewerState
    ? 'CASE WHEN pr_me.user_id IS NOT NULL THEN 1 ELSE 0 END AS reposted_by_me'
    : '0 AS reposted_by_me';

  const isThreadMutedExpr = options.includeViewerState
    ? 'CASE WHEN umt_me.user_id IS NOT NULL THEN 1 ELSE 0 END AS is_thread_muted'
    : '0 AS is_thread_muted';

  const enrichmentFlagsExpr = [
    `EXISTS (SELECT 1 FROM post_mentions pm_ex WHERE pm_ex.post_id = ${alias}.id) AS has_mentions,`,
    `EXISTS (SELECT 1 FROM feedback_tickets ft_ex WHERE ft_ex.post_id = ${alias}.id) AS has_feedback_ticket,`,
    `EXISTS (SELECT 1 FROM post_polls pp_ex WHERE pp_ex.post_id = ${alias}.id) AS has_poll`,
  ].join('\n       ');

  const selectTail = extraSelect
    ? `${bookmarkedByMeExpr},\n       ${repostedByMeExpr},\n       ${isThreadMutedExpr},\n       ${enrichmentFlagsExpr},\n       ${extraSelect}`
    : `${bookmarkedByMeExpr},\n       ${repostedByMeExpr},\n       ${isThreadMutedExpr},\n       ${enrichmentFlagsExpr}`;

  const lines = [
    `SELECT ${alias}.id, ${alias}.author_id, ${alias}.content, ${alias}.image_url, ${alias}.images_json, ${alias}.tags_json, ${alias}.content_warning, ${alias}.is_sensitive, ${alias}.quoted_post_id, ${alias}.reply_policy, ${alias}.quote_policy, ${alias}.visibility, ${alias}.thread_root_id, ${alias}.parent_post_id, ${alias}.thread_position,`,
    `       CASE WHEN ${alias}.thread_root_id IS NOT NULL THEN (SELECT COUNT(*) FROM posts pt_cnt WHERE pt_cnt.thread_root_id = ${alias}.thread_root_id) ELSE 1 END AS thread_count,`,
    `       ${alias}.likes_count, ${alias}.comments_count, ${alias}.created_at, ${alias}.updated_at, ${alias}.edited_at,`,
    '       COALESCE(pm.views_count, 0) AS views_count,',
    '       COALESCE(pm.bookmarks_count, 0) AS bookmarks_count,',
    '       COALESCE(pm.shares_count, 0) AS shares_count,',
    '       COALESCE(pm.reposts_count, 0) AS reposts_count,',
    '       COALESCE(pm.quotes_count, 0) AS quotes_count,',
    '       u.nickname AS author_nickname, u.avatar_seed AS author_avatar_seed,',
    "       COALESCE(up.avatar_url, '') AS author_avatar_url,",
    '       CASE WHEN oa.user_id IS NOT NULL THEN 1 ELSE 0 END AS author_is_official,',
    "       COALESCE(oa.badge_label, '') AS author_official_badge,",
    `       ${likedByMeExpr},`,
    `       ${selectTail}`,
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
    lines.push(
      `LEFT JOIN post_reposts pr_me ON pr_me.post_id = ${alias}.id AND pr_me.user_id = ?`,
    );
    lines.push(
      `LEFT JOIN user_muted_threads umt_me ON umt_me.user_id = ? AND umt_me.root_post_id = COALESCE(${alias}.thread_root_id, ${alias}.id)`,
    );
  }

  if (extraJoin) {
    lines.push(extraJoin);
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

export interface BuildQuotedPostsStatementsOptions {
  viewerId?: string | null;
  nowIso?: string;
  includeMutedWordsFilter?: boolean;
}

export function buildQuotedPostsStatementsForIds(
  db: D1Database,
  quotedPostIds: string[],
  options?: BuildQuotedPostsStatementsOptions,
): D1PreparedStatement[] {
  const uniqueIds = Array.from(
    new Set(quotedPostIds.filter((id) => typeof id === 'string' && id.trim())),
  );
  if (uniqueIds.length === 0) return [];

  const viewerId =
    typeof options?.viewerId === 'string' && options.viewerId.trim()
      ? options.viewerId.trim()
      : null;
  const nowIso = options?.nowIso ?? new Date().toISOString();
  const extraClauses: string[] = [];
  const extraParams: string[] = [];

  if (viewerId) {
    const authorSafety = buildAuthorVisibilityFilter(
      'p.author_id',
      viewerId,
      nowIso,
    );
    extraClauses.push(...authorSafety.clauses);
    extraParams.push(...authorSafety.params);

    if (options?.includeMutedWordsFilter !== false) {
      const mutedWords = buildPostMutedWordsFilter('p', viewerId, nowIso);
      extraClauses.push(...mutedWords.clauses);
      extraParams.push(...mutedWords.params);
    }
  }

  const extraWhereSql =
    extraClauses.length > 0
      ? `\n             AND ${extraClauses.join('\n             AND ')}`
      : '';

  const statements: D1PreparedStatement[] = [];
  for (let i = 0; i < uniqueIds.length; i += QUERY_CHUNK_SIZE) {
    const chunk = uniqueIds.slice(i, i + QUERY_CHUNK_SIZE);
    const placeholders = chunk.map(() => '?').join(', ');
    statements.push(
      db
        .prepare(
          `SELECT p.id, p.author_id, p.content, p.image_url, p.images_json, p.tags_json, p.content_warning, p.is_sensitive, p.quote_policy, p.visibility, p.created_at, p.edited_at,
                  u.nickname AS author_nickname, u.avatar_seed AS author_avatar_seed,
                  COALESCE(up.avatar_url, '') AS author_avatar_url,
                  CASE WHEN oa.user_id IS NOT NULL THEN 1 ELSE 0 END AS author_is_official,
                  COALESCE(oa.badge_label, '') AS author_official_badge
           FROM posts p
           JOIN users u ON u.id = p.author_id
           LEFT JOIN user_profiles up ON up.user_id = u.id
           LEFT JOIN official_accounts oa ON oa.user_id = u.id
           WHERE p.id IN (${placeholders})${extraWhereSql}`,
        )
        .bind(...chunk, ...extraParams),
    );
  }
  return statements;
}

export async function fetchPostEnrichments(
  db: D1Database,
  postIds: string[],
  options?: {
    quotedPostIds?: string[];
    quotingPostIds?: string[];
    quotePermissionPosts?: Array<{
      id: string;
      author_id: string;
      quote_policy?: string | null;
    }>;
    mentionPostIds?: string[];
    ticketPostIds?: string[];
    pollPostIds?: string[];
    viewerId?: string | null;
    nowIso?: string;
    viewerHasActiveMutedWords?: boolean;
  },
): Promise<{
  mentionsMap: Map<string, ResolvedMention[]>;
  ticketsMap: Map<string, FeedbackTicketSummary>;
  quotedPostsMap: Map<string, QuotedPostSummary>;
  detachedQuoteKeys: Set<string>;
  quotePermissionsMap: Map<
    string,
    { canQuote: boolean; quoteDisabledReason: string | null }
  >;
  pollsMap: Map<string, PollSummary>;
}> {
  const quotePermissionPosts = options?.quotePermissionPosts ?? [];
  const buildQuotePermissionsMap = (
    blockedAuthorIds: Set<string>,
    followedAuthorIds: Set<string>,
  ) => {
    const map = new Map<
      string,
      { canQuote: boolean; quoteDisabledReason: string | null }
    >();
    const viewerId = options?.viewerId ?? null;
    for (const post of quotePermissionPosts) {
      const perm = evaluateQuotePermission({
        quotePolicy: normalizeQuotePolicy(post.quote_policy),
        isAuthor: Boolean(viewerId && post.author_id === viewerId),
        isBlocked: blockedAuthorIds.has(post.author_id),
        viewerFollowsAuthor: followedAuthorIds.has(post.author_id),
      });
      map.set(post.id, {
        canQuote: perm.canQuote,
        quoteDisabledReason: perm.reason,
      });
    }
    return map;
  };

  if (postIds.length === 0) {
    return {
      mentionsMap: new Map(),
      ticketsMap: new Map(),
      quotedPostsMap: new Map(),
      detachedQuoteKeys: new Set(),
      quotePermissionsMap: new Map(),
      pollsMap: new Map(),
    };
  }

  const mentionTargetIds = options?.mentionPostIds ?? postIds;
  const ticketTargetIds = options?.ticketPostIds ?? postIds;
  const pollTargetIds = options?.pollPostIds ?? postIds;

  const mentionStmts = buildMentionsStatementsForPostIds(db, mentionTargetIds);
  const ticketStmts = buildFeedbackTicketsStatementsForPostIds(
    db,
    ticketTargetIds,
  );
  const quotedPostStmts = buildQuotedPostsStatementsForIds(
    db,
    options?.quotedPostIds ?? [],
    {
      viewerId: options?.viewerId,
      nowIso: options?.nowIso,
      includeMutedWordsFilter: options?.viewerHasActiveMutedWords,
    },
  );
  const detachedQuoteStmts = buildDetachedQuotesStatementsForQuotingPostIds(
    db,
    options?.quotingPostIds ?? [],
  );
  const { blockByViewerStmts, blockOfViewerStmts, followStmts } =
    buildBatchQuotePermissionStatements(
      db,
      quotePermissionPosts,
      options?.viewerId,
    );
  const { pollStmts, optionStmts, voteStmts } = buildPollsStatementsForPostIds(
    db,
    pollTargetIds,
    options?.viewerId,
  );

  const allStmts = [
    ...mentionStmts,
    ...ticketStmts,
    ...quotedPostStmts,
    ...detachedQuoteStmts,
    ...blockByViewerStmts,
    ...blockOfViewerStmts,
    ...followStmts,
    ...pollStmts,
    ...optionStmts,
    ...voteStmts,
  ];

  if (allStmts.length === 0) {
    return {
      mentionsMap: new Map(),
      ticketsMap: new Map(),
      quotedPostsMap: new Map(),
      detachedQuoteKeys: new Set(),
      quotePermissionsMap: buildQuotePermissionsMap(new Set(), new Set()),
      pollsMap: new Map(),
    };
  }

  const batchResults = await db.batch(allStmts);

  let cursor = 0;
  const mentionRows: PostMentionRow[] = [];
  for (let i = 0; i < mentionStmts.length; i += 1, cursor += 1) {
    const rows = batchResults[cursor]?.results as PostMentionRow[] | undefined;
    if (rows) mentionRows.push(...rows);
  }

  const ticketRows: FeedbackTicketRow[] = [];
  for (let i = 0; i < ticketStmts.length; i += 1, cursor += 1) {
    const rows = batchResults[cursor]?.results as
      | FeedbackTicketRow[]
      | undefined;
    if (rows) ticketRows.push(...rows);
  }

  const rawQuotedRows: QuotedPostRow[] = [];
  for (let i = 0; i < quotedPostStmts.length; i += 1, cursor += 1) {
    const rows = batchResults[cursor]?.results as QuotedPostRow[] | undefined;
    if (rows) {
      rawQuotedRows.push(...rows);
    }
  }

  const detachedQuoteKeys = new Set<string>();
  for (let i = 0; i < detachedQuoteStmts.length; i += 1, cursor += 1) {
    const rows = batchResults[cursor]?.results as
      | DetachedQuoteRow[]
      | undefined;
    if (rows) {
      for (const row of rows) {
        detachedQuoteKeys.add(
          makeDetachedQuoteKey(row.quoted_post_id, row.quoting_post_id),
        );
      }
    }
  }

  const blockedAuthorIds = new Set<string>();
  for (let i = 0; i < blockByViewerStmts.length; i += 1, cursor += 1) {
    const rows = batchResults[cursor]?.results as
      | Array<{ author_id: string }>
      | undefined;
    if (rows) {
      for (const row of rows) blockedAuthorIds.add(row.author_id);
    }
  }
  for (let i = 0; i < blockOfViewerStmts.length; i += 1, cursor += 1) {
    const rows = batchResults[cursor]?.results as
      | Array<{ author_id: string }>
      | undefined;
    if (rows) {
      for (const row of rows) blockedAuthorIds.add(row.author_id);
    }
  }

  const followedAuthorIds = new Set<string>();
  for (let i = 0; i < followStmts.length; i += 1, cursor += 1) {
    const rows = batchResults[cursor]?.results as
      | Array<{ author_id: string }>
      | undefined;
    if (rows) {
      for (const row of rows) followedAuthorIds.add(row.author_id);
    }
  }

  const followerQuotedRows = rawQuotedRows.filter(
    (qRow) => normalizePostVisibility(qRow.visibility) === 'followers',
  );
  const visibleFollowerQuotedIds =
    followerQuotedRows.length > 0
      ? await resolveVisibleFollowerPostIds(
          db,
          followerQuotedRows,
          options?.viewerId,
        )
      : new Set<string>();

  const quotedPostsMap = new Map<string, QuotedPostSummary>();
  for (const qRow of rawQuotedRows) {
    if (
      normalizePostVisibility(qRow.visibility) === 'followers' &&
      !visibleFollowerQuotedIds.has(qRow.id)
    ) {
      continue;
    }
    quotedPostsMap.set(qRow.id, serializeQuotedPost(qRow));
  }

  const pollRows: PostPollRow[] = [];
  for (let i = 0; i < pollStmts.length; i += 1, cursor += 1) {
    const rows = batchResults[cursor]?.results as PostPollRow[] | undefined;
    if (rows) pollRows.push(...rows);
  }

  const pollOptionRows: PostPollOptionRow[] = [];
  for (let i = 0; i < optionStmts.length; i += 1, cursor += 1) {
    const rows = batchResults[cursor]?.results as
      | PostPollOptionRow[]
      | undefined;
    if (rows) pollOptionRows.push(...rows);
  }

  const pollVoteRows: PostPollVoteRow[] = [];
  for (let i = 0; i < voteStmts.length; i += 1, cursor += 1) {
    const rows = batchResults[cursor]?.results as PostPollVoteRow[] | undefined;
    if (rows) pollVoteRows.push(...rows);
  }

  return {
    mentionsMap: mapMentionRows(mentionRows),
    ticketsMap: mapFeedbackTicketRows(ticketRows),
    quotedPostsMap,
    detachedQuoteKeys,
    quotePermissionsMap: buildQuotePermissionsMap(
      blockedAuthorIds,
      followedAuthorIds,
    ),
    pollsMap: mapPollRows(pollRows, pollOptionRows, pollVoteRows),
  };
}

export async function hydratePosts(
  db: D1Database,
  rows: PostRow[],
  viewerId?: string | null,
): Promise<SerializedPost[]> {
  if (rows.length === 0) {
    return [];
  }

  const postIds = rows.map((row) => row.id);
  const quotedPostIds = rows
    .map((row) => row.quoted_post_id)
    .filter((id): id is string => typeof id === 'string' && id.length > 0);
  const quotingPostIds = rows
    .filter(
      (row) =>
        typeof row.quoted_post_id === 'string' && row.quoted_post_id.length > 0,
    )
    .map((row) => row.id);
  const mentionPostIds = rows
    .filter(
      (row) => row.has_mentions === undefined || Boolean(row.has_mentions),
    )
    .map((row) => row.id);
  const ticketPostIds = rows
    .filter(
      (row) =>
        row.has_feedback_ticket === undefined ||
        Boolean(row.has_feedback_ticket),
    )
    .map((row) => row.id);
  const pollPostIds = rows
    .filter((row) => row.has_poll === undefined || Boolean(row.has_poll))
    .map((row) => row.id);

  const hasNonSelfPostsForViewer = Boolean(
    viewerId && rows.some((row) => row.author_id !== viewerId),
  );
  const needsEnrichment =
    quotedPostIds.length > 0 ||
    mentionPostIds.length > 0 ||
    ticketPostIds.length > 0 ||
    pollPostIds.length > 0 ||
    hasNonSelfPostsForViewer;

  const {
    mentionsMap,
    ticketsMap,
    quotedPostsMap,
    detachedQuoteKeys,
    quotePermissionsMap,
    pollsMap,
  } = needsEnrichment
    ? await fetchPostEnrichments(db, postIds, {
        quotedPostIds,
        quotingPostIds,
        quotePermissionPosts: rows,
        mentionPostIds,
        ticketPostIds,
        pollPostIds,
        viewerId,
      })
    : {
        mentionsMap: new Map<string, ResolvedMention[]>(),
        ticketsMap: new Map<string, FeedbackTicketSummary>(),
        quotedPostsMap: new Map<string, QuotedPostSummary>(),
        detachedQuoteKeys: new Set<string>(),
        quotePermissionsMap: new Map(
          rows.map((row) => {
            const perm = evaluateQuotePermission({
              quotePolicy: normalizeQuotePolicy(row.quote_policy),
              isAuthor: Boolean(viewerId && row.author_id === viewerId),
              isBlocked: false,
              viewerFollowsAuthor: false,
            });
            return [
              row.id,
              { canQuote: perm.canQuote, quoteDisabledReason: perm.reason },
            ] as const;
          }),
        ),
        pollsMap: new Map<string, PollSummary>(),
      };

  return rows.map((row) => {
    const quotedPost = row.quoted_post_id
      ? detachedQuoteKeys.has(makeDetachedQuoteKey(row.quoted_post_id, row.id))
        ? buildUnavailableQuotedPost(row.quoted_post_id, { detached: true })
        : (quotedPostsMap.get(row.quoted_post_id) ??
          buildUnavailableQuotedPost(row.quoted_post_id))
      : null;
    const repostedByMe = Boolean(row.reposted_by_me);
    return serializePost(
      row,
      mentionsMap.get(row.id) ?? [],
      ticketsMap.get(row.id) ?? null,
      quotedPost,
      repostedByMe,
      pollsMap.get(row.id) ?? null,
      undefined,
      quotePermissionsMap.get(row.id),
    );
  });
}
