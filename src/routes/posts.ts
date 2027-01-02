import type {
  D1Database,
  D1PreparedStatement,
  D1Result,
} from '@cloudflare/workers-types';
import { type Context, Hono } from 'hono';
import { getCookie } from 'hono/cookie';
import {
  type CommentContextStatus,
  type CommentSortMode,
  DEFAULT_COMMENT_SORT,
  isValidCommentSort,
  MAX_HIDDEN_REPLIES_PER_POST,
  normalizeCommentSort,
} from '../../shared/comments';
import {
  hasMediaSensitiveSelfLabel,
  type PostSelfLabel,
  parsePostSelfLabelsJson,
} from '../../shared/display-preferences';
import { FEED_PAGE_SIZE } from '../../shared/feed';
import {
  normalizeLanguageCode,
  type PostLanguageCode,
  sanitizePostLanguage,
} from '../../shared/languages';
import { MAX_TOTAL_THREAD_POSTS } from '../../shared/post-drafts';
import {
  ensureAdminConfig,
  getCachedSiteName,
  setCachedSiteName,
} from '../lib/admin-config';
import { runInBackground } from '../lib/background';
import {
  buildContentPreviewSqlExpr,
  CONTENT_PREVIEW_80_SQL_PREFIX_CHARS,
  CONTENT_PREVIEW_140_SQL_PREFIX_CHARS,
  projectProtectedContent,
} from '../lib/content-protection';
import { USER_SESSION_COOKIE, USER_SESSION_VAULT_COOKIE } from '../lib/cookies';
import {
  buildDmConversationStatePreflightStatements,
  buildDmRequestCountsBatchStatement,
  parseUserCountResultMap,
  prepareDmConversationStateWrites,
} from '../lib/dm-conversation-state';
import {
  buildDmPermissionsBatchStatements,
  parseDmPermissionsBatchResults,
} from '../lib/dm-privacy';
import {
  buildFeedbackTicketsStatementsForPostIds,
  buildTicketEventsStatementsForCommentIds,
  type CommentTicketEventRow,
  type FeedbackTicketRow,
  type FeedbackTicketSummary,
  isValidFeedbackTicketStatus,
  mapFeedbackTicketRows,
  mapTicketEventRows,
  replyAndTransitionFeedbackTicket,
} from '../lib/feedback-tickets';
import {
  buildCommentMentionsStatementsForCommentIds,
  buildInsertCommentMentionsStatements,
  buildMentionsStatementsForPostIds,
  buildResolveMentionCandidateStatements,
  type CommentMentionRow,
  extractMentionTokens,
  type MentionUserLookupRow,
  mapCommentMentionRows,
  mapMentionRows,
  type PostMentionRow,
  type ResolvedMention,
  resolveMentionedUsers,
  resolveMentionTokensFromCandidates,
  sortMentionCandidates,
} from '../lib/mentions';
import {
  clearUnreadLikeNotification,
  clearUnreadRepostNotification,
  createOrUpdateNotification,
  createOrUpdateNotificationsBatch,
  getNotificationsUnreadByType,
  sumUnreadByType,
} from '../lib/notifications';
import {
  buildIsOfficialUserIdStatement,
  getOfficialFeedbackAuthor,
  resolveIsOfficialUserIdResult,
} from '../lib/official';
import {
  buildCreatePollStatements,
  buildPollsStatementsForPostIds,
  mapPollRows,
  type PollSummary,
  type PostPollOptionRow,
  type PostPollRow,
  type PostPollVoteRow,
  type SanitizedPollInput,
  serializePoll,
} from '../lib/polls';
import {
  buildInsertPostLinksStatements,
  buildSyncPostLinksStatements,
} from '../lib/post-links';
import {
  buildOfficialFeedbackTicketStatements,
  buildQuoteMetricsAndHeatStatements,
  dispatchPostPublishSideEffects,
  type FeedbackQueuePushItem,
  findOfficialFeedbackMention,
  type PostPublishNotificationItem,
  runPostPublishPreflight,
  validatePostContentPayload,
  validatePostPolicies,
} from '../lib/post-publish';
import {
  appendPostSearchConditions,
  buildAuthorLookupBatchPlan,
  buildAuthorLookupByIdSql,
  buildAuthorLookupByNicknameLowerSql,
  buildPreferredLanguagesClause,
  canUsePostFts5Keyword,
  collectPostSearchUserLookupTokens,
  hasSelectiveStructuredSearchFilter,
  resolvePostSearchUserFiltersFromBatch,
} from '../lib/post-search-filter';
import {
  buildInsertPostTagsStatements,
  buildSyncPostTagsStatements,
  buildTopicHeatDeltaStatement,
  TOPIC_HEAT_WEIGHTS,
} from '../lib/post-tags';
import {
  buildTranslationRateLimitActorKey,
  type PreloadedCachedTranslationRow,
  resolveTargetLanguage,
  translatePostRecord,
} from '../lib/post-translation';
import {
  buildPostViewAccessStatements,
  canViewPostVisibility,
  checkPostViewAccess,
  normalizePostVisibility,
  POST_REPOST_FORBIDDEN_FOLLOWERS_ERROR,
  type PostVisibility,
  resolvePostViewAccessResultDetails,
} from '../lib/post-visibility';
import {
  deleteCommentCascade,
  deleteCommentReplyCascade,
  deletePostCascade,
} from '../lib/posts';
import {
  buildPostSelectQuery,
  buildQuotedPostsStatementsForIds,
  buildUnavailableQuotedPost,
  hydratePosts,
  type PostImageItem,
  type PostRow,
  parsePostImages,
  parseTagsJson,
  type QuotedPostRow,
  type QuotedPostSummary,
  type SerializedPost,
  serializePost,
  serializeQuotedPost,
} from '../lib/posts-query';
import {
  invalidatePublicApiCache,
  withPublicApiCache,
} from '../lib/public-api-cache';
import {
  buildQuotePermissionStatements,
  isValidQuotePolicy,
  normalizeQuotePolicy,
  type QuotePolicy,
  resolveQuotePermissionResults,
} from '../lib/quote-policy';
import {
  createSinglePublishRealtimeBudget,
  pushUserEvent,
  pushUserEventWithResult,
  type SharedPostSummary,
} from '../lib/realtime';
import {
  buildReplyPermissionStatements,
  deriveLegacyReplyPolicy,
  extractReplyRuleListIds,
  hydrateReplyRulesForViewer,
  isValidReplyPolicy,
  normalizeReplyPolicy,
  parseReplyRulesJson,
  REPLY_POLICY_NONE_REASON,
  type ReplyPolicy,
  type ReplyRule,
  type ReplyRuleListRecord,
  resolveEffectiveReplyRules,
  resolveReplyPermissionResults,
  serializeReplyRulesJson,
  validateReplyRuleListOwnership,
  validateReplyRulesInput,
} from '../lib/reply-policy';
import {
  buildActiveMutedWordsStatement,
  buildAuthorVisibilityFilter,
  buildBidirectionalBlockFilter,
  buildCommentMutedWordsFilter,
  buildHasBlockBetweenStatement,
  buildHiddenPostFilter,
  buildPostMutedWordsFilter,
  DISABLED_MODERATION_LIST_GATE,
  hasBlockBetween,
  type ModerationListSafetyGate,
  type MutedWordRow,
  type MutedWordRule,
  matchPostMutedWordRules,
  type PostFilterMatch,
  serializeMutedWordRow,
} from '../lib/safety';
import { parsePostSearchQuery } from '../lib/search-query';
import {
  GUEST_VISIBLE_USER_CLAUSE,
  type UserVisibilityTableAlias,
} from '../lib/user-visibility';
import {
  isValidImageUrl,
  mergePostTags,
  sanitizeContentWarning,
  sanitizeHideLinkPreview,
  sanitizeIsSensitive,
  sanitizePostImages,
  sanitizePostSelfLabels,
  sanitizeTags,
} from '../lib/validation';
import {
  buildDmWebPushPayload,
  createWebPushFanoutBudget,
  deliverOfflineWebPushForUser,
  isWebPushConfigured,
} from '../lib/web-push';
import type { AppEnv, AuthUser } from '../types';
import { isConfiguredAdminSession } from './admin';
import {
  getSessionModerationListGate,
  getSessionUser,
  getSessionUserForFeed,
} from './auth';
import { normalizeListVisibility } from './lists';
import {
  buildConversationKey,
  buildMessagesUnreadCountsBatchStatement,
} from './messages';

export const POST_EDIT_NOTIFICATION_MAX_RECIPIENTS = 200;

interface CommentRow {
  id: string;
  post_id: string;
  content: string;
  images_json?: string | null;
  created_at: string;
  edited_at?: string | null;
  hidden_by_author?: number | null;
  hidden_at?: string | null;
  likes_count?: number | null;
  is_followed?: number | null;
  author_id: string;
  author_nickname: string;
  author_avatar_seed: string;
  author_avatar_url?: string | null;
  author_is_official?: number | null;
  author_official_badge?: string | null;
  author_is_bot?: number | null;
}

interface CommentReplyRow {
  id: string;
  comment_id: string;
  post_id: string;
  content: string;
  images_json?: string | null;
  created_at: string;
  edited_at?: string | null;
  hidden_by_author?: number | null;
  hidden_at?: string | null;
  likes_count?: number | null;
  liked_by_me?: number | null;
  author_id: string;
  author_nickname: string;
  author_avatar_seed: string;
  author_avatar_url?: string | null;
  author_is_official?: number | null;
  author_official_badge?: string | null;
  author_is_bot?: number | null;
  reply_to_user_id: string | null;
  reply_to_nickname: string | null;
}

const DEFAULT_POST_DETAIL_COMMENT_LIMIT = 30;
const MAX_POST_DETAIL_COMMENT_LIMIT = 500;
const DEFAULT_COMMENTS_PAGE_LIMIT = 30;
const MAX_COMMENTS_PAGE_LIMIT = 100;
const D1_REPLIES_IN_CHUNK_SIZE = 50;
export const MAX_REPLIES_PER_COMMENT = 100;

export interface CommentPaginationMeta {
  totalTopLevel: number;
  hiddenTopLevelCount: number;
  sort: CommentSortMode;
  hasMore: boolean;
  nextCursor: string | null;
}

interface DecodedCommentCursor {
  createdAt: string;
  id: string;
  sort?: CommentSortMode;
  isFollowed?: 0 | 1;
  likesCount?: number;
}

export function encodeCommentCursor(
  createdAt: string,
  id: string,
  options?: {
    sort?: CommentSortMode;
    isFollowed?: 0 | 1;
    likesCount?: number;
  },
): string {
  const payload: DecodedCommentCursor = { createdAt, id };
  if (options?.sort && options.sort !== 'oldest') {
    payload.sort = options.sort;
  }
  if (options?.sort === 'following_first') {
    payload.isFollowed = options.isFollowed === 1 ? 1 : 0;
  }
  if (options?.sort === 'most_liked') {
    const rawLikes = Number(options.likesCount ?? 0);
    payload.likesCount = Number.isFinite(rawLikes)
      ? Math.max(0, Math.floor(rawLikes))
      : 0;
  }
  const bytes = new TextEncoder().encode(JSON.stringify(payload));
  let binary = '';
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary)
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

export function decodeCommentCursor(raw: string): DecodedCommentCursor | null {
  if (!raw || raw.length > 512) return null;
  try {
    const padded = raw
      .replace(/-/g, '+')
      .replace(/_/g, '/')
      .padEnd(Math.ceil(raw.length / 4) * 4, '=');
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    const parsed = JSON.parse(new TextDecoder().decode(bytes)) as unknown;
    if (
      !parsed ||
      typeof parsed !== 'object' ||
      typeof (parsed as { createdAt?: unknown }).createdAt !== 'string' ||
      typeof (parsed as { id?: unknown }).id !== 'string'
    ) {
      return null;
    }
    const rawObj = parsed as {
      createdAt: string;
      id: string;
      sort?: unknown;
      isFollowed?: unknown;
      likesCount?: unknown;
    };
    const createdAt = rawObj.createdAt.trim();
    const id = rawObj.id.trim();
    if (!createdAt || !id) return null;
    const result: DecodedCommentCursor = { createdAt, id };
    if (rawObj.sort !== undefined) {
      if (!isValidCommentSort(rawObj.sort)) return null;
      result.sort = rawObj.sort;
    }
    if (rawObj.isFollowed !== undefined) {
      if (rawObj.isFollowed !== 0 && rawObj.isFollowed !== 1) return null;
      result.isFollowed = rawObj.isFollowed;
    }
    if (rawObj.likesCount !== undefined) {
      if (
        typeof rawObj.likesCount !== 'number' ||
        !Number.isInteger(rawObj.likesCount) ||
        rawObj.likesCount < 0
      ) {
        return null;
      }
      result.likesCount = rawObj.likesCount;
    }
    return result;
  } catch {
    return null;
  }
}

function parseHiddenOnlyQuery(
  raw: string | undefined,
): { ok: true; hiddenOnly: boolean } | { ok: false } {
  if (raw === undefined || raw === '' || raw === '0' || raw === 'false') {
    return { ok: true, hiddenOnly: false };
  }
  if (raw === '1' || raw === 'true') {
    return { ok: true, hiddenOnly: true };
  }
  return { ok: false };
}

function buildRepliesStatementsForCommentIds(
  db: D1Database,
  commentIds: string[],
  replySafety: { clauses: string[]; params: string[] } | null = null,
  maxRepliesPerComment = MAX_REPLIES_PER_COMMENT,
  viewerUserId?: string | null,
): D1PreparedStatement[] {
  const uniqueIds = Array.from(new Set(commentIds));
  if (uniqueIds.length === 0) return [];

  const safetySql = replySafety
    ? ` AND ${replySafety.clauses.join(' AND ')}`
    : '';
  const safetyParams = replySafety ? replySafety.params : [];
  const likedSelectSql = viewerUserId
    ? 'CASE WHEN EXISTS (SELECT 1 FROM comment_reply_likes crl WHERE crl.reply_id = r.id AND crl.user_id = ?) THEN 1 ELSE 0 END AS liked_by_me'
    : '0 AS liked_by_me';
  // Keep total bound parameters per statement <= D1_REPLIES_IN_CHUNK_SIZE (50)
  const chunkSize = Math.max(
    1,
    D1_REPLIES_IN_CHUNK_SIZE - safetyParams.length - 1 - (viewerUserId ? 1 : 0),
  );

  const statements: D1PreparedStatement[] = [];
  for (let i = 0; i < uniqueIds.length; i += chunkSize) {
    const chunk = uniqueIds.slice(i, i + chunkSize);
    const whereClause =
      chunk.length === 1
        ? 'r.comment_id = ?'
        : `r.comment_id IN (${chunk.map(() => '?').join(', ')})`;
    const bindParams: unknown[] = viewerUserId
      ? [viewerUserId, ...chunk, ...safetyParams, maxRepliesPerComment]
      : [...chunk, ...safetyParams, maxRepliesPerComment];
    statements.push(
      db
        .prepare(
          `SELECT id, comment_id, post_id, content, images_json, created_at, edited_at,
                  hidden_by_author, hidden_at, likes_count, liked_by_me,
                  author_id, author_nickname, author_avatar_seed, author_avatar_url,
                  author_is_official, author_official_badge, author_is_bot,
                  reply_to_user_id, reply_to_nickname
           FROM (
             SELECT r.id, r.comment_id, r.post_id, r.content, r.images_json, r.created_at, r.edited_at,
                    COALESCE(r.hidden_by_author, 0) AS hidden_by_author,
                    r.hidden_at,
                    COALESCE(r.likes_count, 0) AS likes_count,
                    ${likedSelectSql},
                    u.id AS author_id, u.nickname AS author_nickname, u.avatar_seed AS author_avatar_seed,
                    COALESCE(up.avatar_url, '') AS author_avatar_url,
                    CASE WHEN oa.user_id IS NOT NULL THEN 1 ELSE 0 END AS author_is_official,
                    COALESCE(oa.badge_label, '') AS author_official_badge,
                    COALESCE(u.is_bot, 0) AS author_is_bot,
                    r.reply_to_user_id,
                    ru.nickname AS reply_to_nickname,
                    ROW_NUMBER() OVER (
                      PARTITION BY r.comment_id
                      ORDER BY r.created_at ASC, r.id ASC
                    ) AS rn
             FROM comment_replies r
             JOIN users u ON u.id = r.author_id
             LEFT JOIN user_profiles up ON up.user_id = u.id
             LEFT JOIN official_accounts oa ON oa.user_id = u.id
             LEFT JOIN users ru ON ru.id = r.reply_to_user_id
             WHERE ${whereClause}${safetySql}
           )
           WHERE rn <= ?`,
        )
        .bind(...bindParams),
    );
  }
  return statements;
}

function buildCommentLikesStatementsForCommentIds(
  db: D1Database,
  commentIds: string[],
  viewerUserId?: string | null,
): D1PreparedStatement[] {
  if (!viewerUserId) return [];
  const uniqueIds = Array.from(new Set(commentIds));
  if (uniqueIds.length === 0) return [];
  const chunkSize = Math.max(1, D1_REPLIES_IN_CHUNK_SIZE - 1);
  const statements: D1PreparedStatement[] = [];
  for (let i = 0; i < uniqueIds.length; i += chunkSize) {
    const chunk = uniqueIds.slice(i, i + chunkSize);
    const whereClause =
      chunk.length === 1
        ? 'comment_id = ?'
        : `comment_id IN (${chunk.map(() => '?').join(', ')})`;
    statements.push(
      db
        .prepare(
          `SELECT comment_id FROM comment_likes WHERE user_id = ? AND ${whereClause}`,
        )
        .bind(viewerUserId, ...chunk),
    );
  }
  return statements;
}

interface CommentHydrationPlan {
  statements: D1PreparedStatement[];
  replyCount: number;
  mentionCount: number;
  ticketEventCount: number;
  commentLikeCount: number;
}

function buildCommentHydrationStatements(
  db: D1Database,
  postId: string,
  commentList: CommentRow[],
  viewerUserId?: string | null,
  options?: {
    viewerHasActiveMutedWords?: boolean;
    moderationListGate?: ModerationListSafetyGate;
    nowIso?: string;
  },
): CommentHydrationPlan {
  if (commentList.length === 0) {
    return {
      statements: [],
      replyCount: 0,
      mentionCount: 0,
      ticketEventCount: 0,
      commentLikeCount: 0,
    };
  }

  const commentIds = commentList.map((cm) => cm.id);
  const replySafety = viewerUserId
    ? buildAuthorVisibilityFilter(
        'r.author_id',
        viewerUserId,
        options?.nowIso,
        options?.moderationListGate,
      )
    : {
        clauses: [GUEST_VISIBLE_USER_CLAUSE('u')],
        params: [],
      };
  if (replySafety && viewerUserId && options?.viewerHasActiveMutedWords) {
    const mutedWords = buildCommentMutedWordsFilter(
      'r',
      viewerUserId,
      options?.nowIso,
    );
    replySafety.clauses.push(...mutedWords.clauses);
    replySafety.params.push(...mutedWords.params);
  }
  const replyStmts = buildRepliesStatementsForCommentIds(
    db,
    commentIds,
    replySafety,
    MAX_REPLIES_PER_COMMENT,
    viewerUserId,
  );
  const commentMentionStmts = buildCommentMentionsStatementsForCommentIds(
    db,
    postId,
    commentIds,
  );
  const ticketEventStmts = buildTicketEventsStatementsForCommentIds(
    db,
    commentIds,
  );
  const commentLikeStmts = buildCommentLikesStatementsForCommentIds(
    db,
    commentIds,
    viewerUserId,
  );

  return {
    statements: [
      ...replyStmts,
      ...commentMentionStmts,
      ...ticketEventStmts,
      ...commentLikeStmts,
    ],
    replyCount: replyStmts.length,
    mentionCount: commentMentionStmts.length,
    ticketEventCount: ticketEventStmts.length,
    commentLikeCount: commentLikeStmts.length,
  };
}

function assembleHydratedComments(
  commentList: CommentRow[],
  plan: CommentHydrationPlan,
  batchResults: D1Result[],
) {
  if (commentList.length === 0) {
    return [];
  }

  const replyEnd = plan.replyCount;
  const mentionEnd = replyEnd + plan.mentionCount;
  const ticketEnd = mentionEnd + plan.ticketEventCount;
  const commentLikeEnd = ticketEnd + plan.commentLikeCount;

  const replyRows: CommentReplyRow[] = [];
  for (let i = 0; i < replyEnd; i += 1) {
    const rows = batchResults[i]?.results as CommentReplyRow[] | undefined;
    if (rows) replyRows.push(...rows);
  }

  const commentMentionRows: CommentMentionRow[] = [];
  for (let i = replyEnd; i < mentionEnd; i += 1) {
    const rows = batchResults[i]?.results as CommentMentionRow[] | undefined;
    if (rows) commentMentionRows.push(...rows);
  }

  const ticketEventRows: CommentTicketEventRow[] = [];
  for (let i = mentionEnd; i < ticketEnd; i += 1) {
    const rows = batchResults[i]?.results as
      | CommentTicketEventRow[]
      | undefined;
    if (rows) ticketEventRows.push(...rows);
  }

  const likedCommentIds = new Set<string>();
  for (let i = ticketEnd; i < commentLikeEnd; i += 1) {
    const rows = batchResults[i]?.results as
      | Array<{ comment_id: string }>
      | undefined;
    if (rows) {
      for (const row of rows) {
        if (row.comment_id) likedCommentIds.add(row.comment_id);
      }
    }
  }

  const { commentMentions, replyMentions } =
    mapCommentMentionRows(commentMentionRows);
  const ticketEventsMap = mapTicketEventRows(ticketEventRows);

  const repliesByComment = new Map<
    string,
    Array<{
      id: string;
      commentId: string;
      postId: string;
      content: string;
      images: PostImageItem[];
      mentions: ResolvedMention[];
      author: {
        id: string;
        nickname: string;
        avatarSeed: string;
        avatarUrl: string;
        isOfficial: boolean;
        officialBadge?: string;
        isBot?: boolean;
      };
      replyToUser: { id: string; nickname: string } | null;
      likesCount: number;
      likedByMe: boolean;
      hiddenByAuthor: boolean;
      hiddenAt: string | null;
      editedAt: string | null;
      createdAt: string;
    }>
  >();

  for (const r of replyRows) {
    const isOfficial = Boolean(r.author_is_official);
    const list = repliesByComment.get(r.comment_id) ?? [];
    list.push({
      id: r.id,
      commentId: r.comment_id,
      postId: r.post_id,
      content: r.content,
      images: parsePostImages(r.images_json, null),
      mentions: replyMentions.get(r.id) ?? [],
      author: {
        id: r.author_id,
        nickname: r.author_nickname,
        avatarSeed: r.author_avatar_seed,
        avatarUrl: r.author_avatar_url ?? '',
        isOfficial,
        ...(isOfficial
          ? { officialBadge: r.author_official_badge || '官方' }
          : {}),
        ...(r.author_is_bot ? { isBot: true } : {}),
      },
      replyToUser:
        r.reply_to_user_id && r.reply_to_nickname
          ? { id: r.reply_to_user_id, nickname: r.reply_to_nickname }
          : null,
      likesCount: Number(r.likes_count ?? 0),
      likedByMe: Boolean(r.liked_by_me),
      hiddenByAuthor: Boolean(r.hidden_by_author),
      hiddenAt: r.hidden_at ?? null,
      editedAt: r.edited_at ?? null,
      createdAt: r.created_at,
    });
    repliesByComment.set(r.comment_id, list);
  }

  return commentList.map((cm) => {
    const isOfficial = Boolean(cm.author_is_official);
    return {
      id: cm.id,
      content: cm.content,
      images: parsePostImages(cm.images_json, null),
      mentions: commentMentions.get(cm.id) ?? [],
      author: {
        id: cm.author_id,
        nickname: cm.author_nickname,
        avatarSeed: cm.author_avatar_seed,
        avatarUrl: cm.author_avatar_url ?? '',
        isOfficial,
        ...(isOfficial
          ? { officialBadge: cm.author_official_badge || '官方' }
          : {}),
        ...(cm.author_is_bot ? { isBot: true } : {}),
      },
      ticketEvent: ticketEventsMap.get(cm.id) ?? null,
      replies: repliesByComment.get(cm.id) ?? [],
      likesCount: Number(cm.likes_count ?? 0),
      likedByMe: likedCommentIds.has(cm.id),
      hiddenByAuthor: Boolean(cm.hidden_by_author),
      hiddenAt: cm.hidden_at ?? null,
      editedAt: cm.edited_at ?? null,
      createdAt: cm.created_at,
    };
  });
}

async function hydrateCommentPage(
  db: D1Database,
  postId: string,
  commentList: CommentRow[],
  viewerUserId?: string | null,
  options?: {
    viewerHasActiveMutedWords?: boolean;
    moderationListGate?: ModerationListSafetyGate;
    nowIso?: string;
  },
) {
  if (commentList.length === 0) {
    return [];
  }
  const plan = buildCommentHydrationStatements(
    db,
    postId,
    commentList,
    viewerUserId,
    options,
  );
  const batchResults = await db.batch(plan.statements);
  return assembleHydratedComments(commentList, plan, batchResults);
}

export { buildAuthorLookupByIdSql, buildAuthorLookupByNicknameLowerSql };

interface TopLevelCommentQueryOptions {
  db: D1Database;
  postId: string;
  viewerId?: string | null;
  viewerHasActiveMutedWords?: boolean;
  moderationListGate?: ModerationListSafetyGate;
  nowIso?: string;
  limit: number;
  cursor?: DecodedCommentCursor | null;
  offset?: number;
  sort?: CommentSortMode;
  hiddenOnly?: boolean;
}

interface TopLevelCommentTotalRow {
  visible_total?: number | null;
  hidden_total?: number | null;
}

function buildTopLevelCommentStatements({
  db,
  postId,
  viewerId,
  viewerHasActiveMutedWords = false,
  moderationListGate,
  nowIso,
  limit,
  cursor,
  offset,
  sort = DEFAULT_COMMENT_SORT,
  hiddenOnly = false,
}: TopLevelCommentQueryOptions): {
  commentsStmt: D1PreparedStatement;
  totalCommentsStmt: D1PreparedStatement;
} {
  const commentSafety = viewerId
    ? buildAuthorVisibilityFilter(
        'c.author_id',
        viewerId,
        nowIso,
        moderationListGate,
      )
    : {
        clauses: [GUEST_VISIBLE_USER_CLAUSE('u')],
        params: [],
      };
  if (commentSafety && viewerId && viewerHasActiveMutedWords) {
    const mutedWords = buildCommentMutedWordsFilter('c', viewerId, nowIso);
    commentSafety.clauses.push(...mutedWords.clauses);
    commentSafety.params.push(...mutedWords.params);
  }
  const commentSafetySql = commentSafety
    ? ` AND ${commentSafety.clauses.join(' AND ')}`
    : '';
  const commentSafetyParams = commentSafety ? commentSafety.params : [];

  const baseCommentSelectSql = `SELECT c.id, c.post_id, c.content, c.images_json, c.created_at, c.edited_at,
              COALESCE(c.hidden_by_author, 0) AS hidden_by_author,
              c.hidden_at,
              COALESCE(c.likes_count, 0) AS likes_count,
              u.id AS author_id, u.nickname AS author_nickname, u.avatar_seed AS author_avatar_seed,
              COALESCE(up.avatar_url, '') AS author_avatar_url,
              CASE WHEN oa.user_id IS NOT NULL THEN 1 ELSE 0 END AS author_is_official,
              COALESCE(oa.badge_label, '') AS author_official_badge,
              COALESCE(u.is_bot, 0) AS author_is_bot`;
  const baseCommentFromSql = `FROM comments c
       JOIN users u ON u.id = c.author_id
       LEFT JOIN user_profiles up ON up.user_id = u.id
       LEFT JOIN official_accounts oa ON oa.user_id = u.id`;

  const hiddenFlag = hiddenOnly ? 1 : 0;
  const paginationSql = offset !== undefined ? 'LIMIT ? OFFSET ?' : 'LIMIT ?';
  const paginationParams: unknown[] =
    offset !== undefined ? [limit + 1, offset] : [limit + 1];

  let commentsSql: string;
  const commentsParams: unknown[] = [];

  if (sort === 'following_first' && viewerId) {
    const followExistsSql =
      '\n         AND EXISTS (SELECT 1 FROM user_follows uf WHERE uf.follower_id = ? AND uf.following_id = c.author_id)';
    const followNotExistsSql =
      '\n         AND NOT EXISTS (SELECT 1 FROM user_follows uf WHERE uf.follower_id = ? AND uf.following_id = c.author_id)';

    if (cursor && cursor.isFollowed !== 1) {
      // Stage 2 only: cursor is already inside the unfollowed bucket (isFollowed === 0).
      commentsSql = `${baseCommentSelectSql},
              0 AS is_followed
       ${baseCommentFromSql}
       WHERE c.post_id = ? AND c.hidden_by_author = ?${commentSafetySql}${followNotExistsSql}
         AND (c.created_at, c.id) < (?, ?)
       ORDER BY c.created_at DESC, c.id DESC
       ${paginationSql}`;
      commentsParams.push(
        postId,
        hiddenFlag,
        ...commentSafetyParams,
        viewerId,
        cursor.createdAt,
        cursor.id,
        ...paginationParams,
      );
    } else {
      // Two-stage ordered UNION ALL: followed bucket first, then unfollowed bucket.
      // SQLite evaluates compound UNION ALL subqueries lazily via CO-ROUTINE, so
      // when the followed bucket satisfies the outer LIMIT, the second bucket is skipped.
      const innerLimit =
        limit + 1 + (offset !== undefined && offset > 0 ? offset : 0);
      const followedCursorSql = cursor
        ? '\n         AND (c.created_at, c.id) < (?, ?)'
        : '';

      commentsSql = `SELECT * FROM (
         ${baseCommentSelectSql},
                 1 AS is_followed
         ${baseCommentFromSql}
         WHERE c.post_id = ? AND c.hidden_by_author = ?${commentSafetySql}${followExistsSql}${followedCursorSql}
         ORDER BY c.created_at DESC, c.id DESC
         LIMIT ?
       )
       UNION ALL
       SELECT * FROM (
         ${baseCommentSelectSql},
                 0 AS is_followed
         ${baseCommentFromSql}
         WHERE c.post_id = ? AND c.hidden_by_author = ?${commentSafetySql}${followNotExistsSql}
         ORDER BY c.created_at DESC, c.id DESC
         LIMIT ?
       )
       ${paginationSql}`;

      // Arm 1 params (followed bucket)
      commentsParams.push(postId, hiddenFlag, ...commentSafetyParams, viewerId);
      if (cursor) {
        commentsParams.push(cursor.createdAt, cursor.id);
      }
      commentsParams.push(innerLimit);

      // Arm 2 params (unfollowed bucket)
      commentsParams.push(
        postId,
        hiddenFlag,
        ...commentSafetyParams,
        viewerId,
        innerLimit,
      );

      // Outer pagination params
      commentsParams.push(...paginationParams);
    }
  } else {
    const followSelectSql =
      sort === 'following_first' ? ', 0 AS is_followed' : '';

    let cursorSql = '';
    const cursorParams: unknown[] = [];
    if (cursor) {
      if (sort === 'most_liked') {
        cursorSql =
          '\n           AND (c.likes_count, c.created_at, c.id) < (?, ?, ?)';
        cursorParams.push(cursor.likesCount ?? 0, cursor.createdAt, cursor.id);
      } else if (sort === 'newest') {
        cursorSql = '\n           AND (c.created_at, c.id) < (?, ?)';
        cursorParams.push(cursor.createdAt, cursor.id);
      } else if (sort === 'following_first') {
        // Unauthenticated following_first degrades to newest (all rows have is_followed = 0).
        // When cursor.isFollowed === 1, 0 < 1 is always true so all rows follow the cursor.
        if (cursor.isFollowed !== 1) {
          cursorSql = '\n           AND (c.created_at, c.id) < (?, ?)';
          cursorParams.push(cursor.createdAt, cursor.id);
        }
      } else {
        cursorSql = '\n           AND (c.created_at, c.id) > (?, ?)';
        cursorParams.push(cursor.createdAt, cursor.id);
      }
    }

    const orderBySql =
      sort === 'most_liked'
        ? 'ORDER BY c.likes_count DESC, c.created_at DESC, c.id DESC'
        : sort === 'newest' || sort === 'following_first'
          ? 'ORDER BY c.created_at DESC, c.id DESC'
          : 'ORDER BY c.created_at ASC, c.id ASC';

    commentsSql = `${baseCommentSelectSql}${followSelectSql}
       ${baseCommentFromSql}
       WHERE c.post_id = ? AND c.hidden_by_author = ?${commentSafetySql}${cursorSql}
       ${orderBySql}
       ${paginationSql}`;

    commentsParams.push(
      postId,
      hiddenFlag,
      ...commentSafetyParams,
      ...cursorParams,
      ...paginationParams,
    );
  }

  const commentsStmt = db.prepare(commentsSql).bind(...commentsParams);

  const totalCommentsAuthorJoinSql = viewerId
    ? ''
    : '\n       JOIN users u ON u.id = c.author_id';
  const totalCommentsStmt = db
    .prepare(
      `SELECT
         COALESCE(SUM(CASE WHEN c.hidden_by_author = 0 THEN 1 ELSE 0 END), 0) AS visible_total,
         COALESCE(SUM(CASE WHEN c.hidden_by_author = 1 THEN 1 ELSE 0 END), 0) AS hidden_total
       FROM comments c${totalCommentsAuthorJoinSql}
       WHERE c.post_id = ?${commentSafetySql}`,
    )
    .bind(postId, ...commentSafetyParams);

  return { commentsStmt, totalCommentsStmt };
}

function sliceCommentPage(
  commentRows: CommentRow[],
  totalRow: TopLevelCommentTotalRow | null | undefined,
  limit: number,
  options?: {
    sort?: CommentSortMode;
    hiddenOnly?: boolean;
  },
): {
  pageComments: CommentRow[];
  commentPagination: CommentPaginationMeta;
} {
  const sort = options?.sort ?? DEFAULT_COMMENT_SORT;
  const hiddenOnly = Boolean(options?.hiddenOnly);
  const hasMore = commentRows.length > limit;
  const pageComments = hasMore ? commentRows.slice(0, limit) : commentRows;
  const lastComment = pageComments[pageComments.length - 1];
  const nextCursor =
    hasMore && lastComment
      ? encodeCommentCursor(lastComment.created_at, lastComment.id, {
          sort,
          isFollowed: lastComment.is_followed ? 1 : 0,
          likesCount: Number(lastComment.likes_count ?? 0),
        })
      : null;
  const visibleTotal = Number(totalRow?.visible_total ?? 0);
  const hiddenTotal = Number(totalRow?.hidden_total ?? 0);
  const totalTopLevel = hiddenOnly ? hiddenTotal : visibleTotal;

  return {
    pageComments,
    commentPagination: {
      totalTopLevel,
      hiddenTopLevelCount: hiddenTotal,
      sort,
      hasMore,
      nextCursor,
    } satisfies CommentPaginationMeta,
  };
}

async function finalizePostCommentPage({
  db,
  postId,
  commentRows,
  totalRow,
  limit,
  sort = DEFAULT_COMMENT_SORT,
  hiddenOnly = false,
  viewerId,
  viewerHasActiveMutedWords = false,
  moderationListGate,
  nowIso,
}: {
  db: D1Database;
  postId: string;
  commentRows: CommentRow[];
  totalRow?: TopLevelCommentTotalRow | null;
  limit: number;
  sort?: CommentSortMode;
  hiddenOnly?: boolean;
  viewerId?: string | null;
  viewerHasActiveMutedWords?: boolean;
  moderationListGate?: ModerationListSafetyGate;
  nowIso?: string;
}) {
  const { pageComments, commentPagination } = sliceCommentPage(
    commentRows,
    totalRow,
    limit,
    { sort, hiddenOnly },
  );
  const comments = await hydrateCommentPage(
    db,
    postId,
    pageComments,
    viewerId,
    {
      viewerHasActiveMutedWords,
      moderationListGate,
      nowIso,
    },
  );

  return {
    comments,
    commentPagination,
  };
}

interface PostVisibilityGateRow {
  id: string;
  author_id: string;
  visibility?: string | null;
  author_hide_from_logged_out?: number | null;
}

function preparePostVisibilityGateStatement(
  db: D1Database,
  postId: string,
): D1PreparedStatement {
  return db
    .prepare(
      `SELECT p.id, p.author_id, p.visibility, COALESCE(u.hide_from_logged_out, 0) AS author_hide_from_logged_out
     FROM posts p
     LEFT JOIN users u ON u.id = p.author_id
     WHERE p.id = ?
     LIMIT 1`,
    )
    .bind(postId);
}

async function enforcePostCommentsVisibilityGate(
  c: Context<AppEnv>,
  {
    postId,
    postRow,
    viewerId,
  }: {
    postId: string;
    postRow: PostVisibilityGateRow | undefined;
    viewerId?: string | null;
  },
): Promise<Response | null> {
  if (!postRow) {
    return c.json({ error: '帖子不存在' }, 404);
  }

  if (!viewerId && postRow.author_hide_from_logged_out) {
    c.header('Vary', 'Cookie');
    c.header('Cache-Control', 'private, no-store');
    return c.json(
      {
        error: '该动态仅登录用户可见，请登录后查看',
        requiresAuth: true,
        restrictedForLoggedOut: true,
      },
      403,
    );
  }

  const postVisibility = normalizePostVisibility(postRow.visibility);
  if (postVisibility === 'followers') {
    const canView = await checkPostViewAccess(c.env.DB, {
      postId,
      postAuthorId: postRow.author_id,
      visibility: postVisibility,
      viewerId: viewerId ?? null,
    });
    if (!canView) {
      c.header('Vary', 'Cookie');
      c.header('Cache-Control', 'private, no-store');
      return c.json({ error: '帖子不存在' }, 404);
    }
  }
  if (postVisibility !== 'public') {
    c.header('Vary', 'Cookie');
    c.header('Cache-Control', 'private, no-store');
  }

  return null;
}

function buildCommentEntitySafetyFilter({
  tableAlias,
  userAlias,
  userId,
  nowIso,
  viewerHasActiveMutedWords,
  moderationListGate,
}: {
  tableAlias: string;
  userAlias: UserVisibilityTableAlias;
  userId?: string | null;
  nowIso: string;
  viewerHasActiveMutedWords: boolean;
  moderationListGate?: ModerationListSafetyGate;
}): {
  sql: string;
  params: string[];
} {
  const safety = userId
    ? buildAuthorVisibilityFilter(
        `${tableAlias}.author_id`,
        userId,
        nowIso,
        moderationListGate,
      )
    : {
        clauses: [GUEST_VISIBLE_USER_CLAUSE(userAlias)],
        params: [],
      };
  if (safety && userId && viewerHasActiveMutedWords) {
    const mutedWords = buildCommentMutedWordsFilter(tableAlias, userId, nowIso);
    safety.clauses.push(...mutedWords.clauses);
    safety.params.push(...mutedWords.params);
  }
  return {
    sql:
      safety.clauses.length > 0 ? ` AND ${safety.clauses.join(' AND ')}` : '',
    params: safety.params,
  };
}

function commentContextNotFoundResponse(
  c: Context<AppEnv>,
  commentId: string,
): Response {
  return c.json({
    status: 'not_found' satisfies CommentContextStatus,
    comment: null,
    targetCommentId: commentId,
    parentCommentId: null,
  });
}

const PUBLIC_POST_COUNT_CACHE_TTL_MS = 15_000;
const PUBLIC_FEED_CACHE_TTL_SECONDS = 15;
const PUBLIC_FEED_CACHE_SWR_SECONDS = 45;
const PUBLIC_FEED_CACHE_MAX_OFFSET = 40;
const PUBLIC_FEED_CACHE_CONTROL =
  'public, s-maxage=15, stale-while-revalidate=45';
const PRIVATE_FEED_CACHE_CONTROL = 'private, no-store';
const GUEST_VISIBLE_POST_AUTHOR_CLAUSE =
  'NOT EXISTS (SELECT 1 FROM users u_hlo WHERE u_hlo.id = p.author_id AND COALESCE(u_hlo.hide_from_logged_out, 0) = 1)';
const GUEST_VISIBLE_JOINED_USER_CLAUSE =
  'COALESCE(u.hide_from_logged_out, 0) = 0';

let cachedPublicPostCount: { value: number; expiresAt: number } | null = null;

function getCachedPublicPostCount(nowMs = Date.now()): number | null {
  if (cachedPublicPostCount && cachedPublicPostCount.expiresAt > nowMs) {
    return cachedPublicPostCount.value;
  }
  return null;
}

function setCachedPublicPostCount(count: number, nowMs = Date.now()): void {
  cachedPublicPostCount = {
    value: count,
    expiresAt: nowMs + PUBLIC_POST_COUNT_CACHE_TTL_MS,
  };
}

export function invalidatePublicPostCountCache(): void {
  cachedPublicPostCount = null;
  invalidatePublicApiCache('posts:');
}

function buildDedupedEventsCteSuffix(
  sourceCteName: 'list_events' | 'following_events',
  includeBranchCounts = false,
): string {
  const branchCountsCte = includeBranchCounts
    ? `branch_counts AS (
      SELECT
        COALESCE(SUM(CASE WHEN branch_type = 0 THEN 1 ELSE 0 END), 0) AS posts_branch_count,
        COALESCE(SUM(CASE WHEN branch_type = 1 THEN 1 ELSE 0 END), 0) AS reposts_branch_count,
        COALESCE(SUM(CASE WHEN branch_type = 2 THEN 1 ELSE 0 END), 0) AS topics_branch_count
      FROM ${sourceCteName}
    ),
    `
    : '';
  return `${branchCountsCte}ranked_events AS (
      SELECT post_id, event_at, repost_user_id, matched_topic_tag,
             ROW_NUMBER() OVER (
               PARTITION BY post_id
               ORDER BY event_at DESC, branch_type ASC, matched_topic_tag ASC
             ) AS rn
      FROM ${sourceCteName}
    ),
    deduped_events AS (
      SELECT post_id, event_at, repost_user_id, matched_topic_tag
      FROM ranked_events
      WHERE rn = 1
    )`;
}

function buildDedupedRepostFeedQuery(options: {
  cteSql: string;
  fromClause: string;
  whereClause: string;
  useWindowCount: boolean;
  includeViewerState: boolean;
  includeBranchCounts?: boolean;
}): string {
  const {
    cteSql,
    fromClause,
    whereClause,
    useWindowCount,
    includeViewerState,
    includeBranchCounts = false,
  } = options;
  return `${cteSql}\n${buildPostSelectQuery({
    fromClause,
    includeViewerState,
    contentMode: 'list',
    extraSelectSql: [
      'de.repost_user_id AS reposted_by_id,',
      'ru.nickname AS reposted_by_nickname,',
      'ru.avatar_seed AS reposted_by_avatar_seed,',
      "COALESCE(rup.avatar_url, '') AS reposted_by_avatar_url,",
      'CASE WHEN de.repost_user_id IS NOT NULL THEN de.event_at ELSE NULL END AS reposted_at,',
      `de.matched_topic_tag AS matched_topic_tag${useWindowCount || includeBranchCounts ? ',' : ''}`,
      ...(includeBranchCounts
        ? [
            'bc.posts_branch_count AS posts_branch_count,',
            'bc.reposts_branch_count AS reposts_branch_count,',
            `bc.topics_branch_count AS topics_branch_count${useWindowCount ? ',' : ''}`,
          ]
        : []),
      ...(useWindowCount ? ['COUNT(*) OVER() AS total_count'] : []),
    ].join('\n       '),
    extraJoinSql: [
      'LEFT JOIN users ru ON ru.id = de.repost_user_id',
      'LEFT JOIN user_profiles rup ON rup.user_id = ru.id',
      ...(includeBranchCounts ? ['CROSS JOIN branch_counts bc'] : []),
    ].join('\n'),
    whereClause,
    orderByClause: 'ORDER BY de.event_at DESC, p.id DESC',
    limitClause: 'LIMIT ? OFFSET ?',
  })}`;
}

interface DedupedFeedFilterFragment {
  clauses: string[];
  params: (string | number)[];
}

interface BoundedDedupedFeedFallback {
  query: string;
  bindings: (string | number)[];
  postsBranchLimit: number;
  repostsBranchLimit: number;
  topicsBranchLimit?: number;
}

interface DedupedFeedBoundedCteContext {
  commonPostBranchClauses: string[];
  commonPostBranchParams: (string | number)[];
  postsBranchLimit: number;
  repostsBranchLimit: number;
  topicsBranchLimit: number;
}

interface DedupedFeedQueryPlanOptions {
  userId: string;
  tag: string | null | undefined;
  parsedSearch: {
    hasFilters: boolean;
    requireCurrentUser: boolean;
  };
  viewerSafety: DedupedFeedFilterFragment | null;
  viewerHiddenPosts?: DedupedFeedFilterFragment | null;
  viewerMutedWords: DedupedFeedFilterFragment | null;
  viewerLanguageFilter?: DedupedFeedFilterFragment | null;
  viewerHasActiveMutedWords: boolean;
  whereSql: string;
  filterParams: (string | number)[];
  useWindowCount: boolean;
  fetchLimit: number;
  offset: number;
  includeTopicsBranch?: boolean;
  excludeReplies?: boolean;
  buildUnboundedCte: () => {
    cteSql: string;
    cteBindings: (string | number)[];
  };
  buildBoundedCte: (context: DedupedFeedBoundedCteContext) => {
    cteSql: string;
    cteBindings: (string | number)[];
  };
}

interface DedupedFeedQueryPlan {
  listQuery: string;
  listBindings: (string | number)[];
  boundedFallback: BoundedDedupedFeedFallback | null;
  fallbackCountQuery: string | null;
  fallbackCountBindings: (string | number)[];
}

function buildDedupedFeedQueryPlan(
  options: DedupedFeedQueryPlanOptions,
): DedupedFeedQueryPlan {
  const {
    userId,
    tag,
    parsedSearch,
    viewerSafety,
    viewerHiddenPosts = null,
    viewerMutedWords,
    viewerLanguageFilter = null,
    viewerHasActiveMutedWords,
    whereSql,
    filterParams,
    useWindowCount,
    fetchLimit,
    offset,
    includeTopicsBranch = false,
    excludeReplies = true,
    buildUnboundedCte,
    buildBoundedCte,
  } = options;

  const canBoundBranches =
    !tag && !parsedSearch.hasFilters && !parsedSearch.requireCurrentUser;
  const includeViewerState = Boolean(userId);

  const fromSql = tag
    ? 'FROM deduped_events de CROSS JOIN posts p ON p.id = de.post_id JOIN post_tags pt ON pt.post_id = p.id'
    : 'FROM deduped_events de CROSS JOIN posts p ON p.id = de.post_id';

  const { cteSql: unboundedCte, cteBindings: unboundedCteBindings } =
    buildUnboundedCte();
  const unboundedQuery = buildDedupedRepostFeedQuery({
    cteSql: unboundedCte,
    fromClause: fromSql,
    whereClause: whereSql,
    useWindowCount,
    includeViewerState,
  });
  const viewerStateBindings = includeViewerState
    ? [userId, userId, userId, userId]
    : [];
  const unboundedBindings: (string | number)[] = [
    ...unboundedCteBindings,
    ...viewerStateBindings,
    ...filterParams,
    fetchLimit,
    offset,
  ];

  if (canBoundBranches) {
    const commonPostBranchClauses = [
      ...(excludeReplies ? ['p.parent_post_id IS NULL'] : []),
      ...(viewerSafety ? viewerSafety.clauses : []),
      ...(viewerHiddenPosts ? viewerHiddenPosts.clauses : []),
      ...(viewerMutedWords ? viewerMutedWords.clauses : []),
      ...(viewerLanguageFilter ? viewerLanguageFilter.clauses : []),
    ];
    const commonPostBranchParams = [
      ...(viewerSafety ? viewerSafety.params : []),
      ...(viewerHiddenPosts ? viewerHiddenPosts.params : []),
      ...(viewerMutedWords ? viewerMutedWords.params : []),
      ...(viewerLanguageFilter ? viewerLanguageFilter.params : []),
    ];
    const postsBranchLimit =
      viewerHasActiveMutedWords || viewerLanguageFilter !== null
        ? Math.max((offset + fetchLimit) * 2, 100)
        : offset + fetchLimit;
    const repostsBranchLimit = Math.max((offset + fetchLimit) * 4, 200);
    const topicsBranchLimit = Math.max((offset + fetchLimit) * 4, 200);

    const { cteSql: boundedCte, cteBindings: boundedCteBindings } =
      buildBoundedCte({
        commonPostBranchClauses,
        commonPostBranchParams,
        postsBranchLimit,
        repostsBranchLimit,
        topicsBranchLimit,
      });

    return {
      listQuery: buildDedupedRepostFeedQuery({
        cteSql: boundedCte,
        fromClause: fromSql,
        whereClause: '',
        useWindowCount,
        includeViewerState,
        includeBranchCounts: true,
      }),
      listBindings: [
        ...boundedCteBindings,
        ...viewerStateBindings,
        fetchLimit,
        offset,
      ],
      boundedFallback: {
        query: unboundedQuery,
        bindings: unboundedBindings,
        postsBranchLimit,
        repostsBranchLimit,
        ...(includeTopicsBranch ? { topicsBranchLimit } : {}),
      },
      fallbackCountQuery: null,
      fallbackCountBindings: [],
    };
  }

  return {
    listQuery: unboundedQuery,
    listBindings: unboundedBindings,
    boundedFallback: null,
    fallbackCountQuery: useWindowCount
      ? `${unboundedCte}\nSELECT COUNT(*) AS total ${fromSql} ${whereSql}`
      : null,
    fallbackCountBindings: useWindowCount
      ? [...unboundedCteBindings, ...filterParams]
      : [],
  };
}

type PostMetricCounterType = 'view' | 'share';

interface PostMetricCounterConfig {
  upsertSql: string;
  selectSql: string;
  heatWeight: number;
}

const POST_METRIC_COUNTER_CONFIGS: Record<
  PostMetricCounterType,
  PostMetricCounterConfig
> = {
  view: {
    upsertSql: `INSERT INTO post_metrics (post_id, views_count, bookmarks_count, shares_count, updated_at)
       VALUES (?, 1, 0, 0, ?)
       ON CONFLICT(post_id) DO UPDATE SET
         views_count = post_metrics.views_count + 1,
         updated_at = excluded.updated_at`,
    selectSql:
      'SELECT views_count AS count FROM post_metrics WHERE post_id = ? LIMIT 1',
    heatWeight: TOPIC_HEAT_WEIGHTS.view,
  },
  share: {
    upsertSql: `INSERT INTO post_metrics (post_id, views_count, bookmarks_count, shares_count, updated_at)
       VALUES (?, 0, 0, 1, ?)
       ON CONFLICT(post_id) DO UPDATE SET
         shares_count = post_metrics.shares_count + 1,
         updated_at = excluded.updated_at`,
    selectSql:
      'SELECT shares_count AS count FROM post_metrics WHERE post_id = ? LIMIT 1',
    heatWeight: TOPIC_HEAT_WEIGHTS.share,
  },
};

async function incrementPostMetricCounter(
  db: D1Database,
  postId: string,
  metric: PostMetricCounterType,
): Promise<number | null> {
  const post = await db
    .prepare('SELECT id FROM posts WHERE id = ? LIMIT 1')
    .bind(postId)
    .first<{ id: string }>();

  if (!post) {
    return null;
  }

  const config = POST_METRIC_COUNTER_CONFIGS[metric];
  const nowIso = new Date().toISOString();
  await db.batch([
    db.prepare(config.upsertSql).bind(postId, nowIso),
    buildTopicHeatDeltaStatement(db, postId, config.heatWeight, nowIso),
  ]);

  const metrics = await db
    .prepare(config.selectSql)
    .bind(postId)
    .first<{ count: number }>();

  return Number(metrics?.count ?? 1);
}

function enqueueCommentNotifications(
  c: Context<AppEnv>,
  params: {
    postId: string;
    postAuthorId: string;
    actorId: string;
    commentId: string;
    contentPreview: string;
    mentionRecipients: ReadonlyArray<Pick<ResolvedMention, 'userId'>>;
    label: string;
  },
): void {
  const {
    postId,
    postAuthorId,
    actorId,
    commentId,
    contentPreview,
    mentionRecipients,
    label,
  } = params;
  const shouldNotifyAuthor = postAuthorId !== actorId;
  if (!shouldNotifyAuthor && mentionRecipients.length === 0) {
    return;
  }

  runInBackground(
    c,
    async () => {
      const tasks: Array<Promise<void>> = [];
      if (shouldNotifyAuthor) {
        tasks.push(
          createOrUpdateNotification(c.env, {
            recipientId: postAuthorId,
            actorId,
            type: 'comment',
            postId,
            commentId,
            contentPreview,
          }),
        );
      }
      for (const recipient of mentionRecipients) {
        tasks.push(
          createOrUpdateNotification(c.env, {
            recipientId: recipient.userId,
            actorId,
            type: 'mention',
            postId,
            commentId,
            contentPreview,
          }),
        );
      }
      await Promise.all(tasks);
    },
    label,
  );
}

export interface InternalFeedSessionContext {
  user: AuthUser | null;
  hasSessionCookie: boolean;
  hasActiveHideMutedWords: boolean;
  hasActiveWarnMutedWords: boolean;
  hasExclusiveLists: boolean;
  moderationListGate: Required<ModerationListSafetyGate>;
}

// Module-private WeakMap for trusted in-process session handoff (e.g. unified search).
// Cannot be forged via external HTTP headers because keys are live Request object references.
const internalRequestFeedSession = new WeakMap<
  Request,
  InternalFeedSessionContext
>();

export async function fetchPostsWithResolvedSession(
  request: Request,
  env: AppEnv['Bindings'],
  execCtx: Context<AppEnv>['executionCtx'] | undefined,
  feedSession: InternalFeedSessionContext,
): Promise<Response> {
  internalRequestFeedSession.set(request, feedSession);
  try {
    return await postRoutes.fetch(request, env, execCtx);
  } finally {
    internalRequestFeedSession.delete(request);
  }
}

type ListRepliesPolicy = 'followed' | 'list' | 'none';

interface FeedListRow {
  id: string;
  owner_id: string;
  visibility: string;
  is_exclusive: number;
  replies_policy: string;
}

async function authorizeCustomListAccess(
  c: Context<AppEnv>,
  user: AuthUser | null,
  listRow: FeedListRow | null,
): Promise<Response | null> {
  if (!listRow) {
    if (!user) {
      return c.json({ error: '请先登录后再查看自定义列表动态' }, 401);
    }
    return c.json({ error: '列表不存在' }, 404);
  }
  const listVisibility = normalizeListVisibility(listRow.visibility);
  const isListOwner = Boolean(user && listRow.owner_id === user.id);
  if (!isListOwner) {
    if (listVisibility === 'private') {
      if (!user) {
        return c.json({ error: '请先登录后再查看自定义列表动态' }, 401);
      }
      return c.json({ error: '无权访问该私密列表' }, 403);
    }
    if (user) {
      const blockedWithOwner = await hasBlockBetween(
        c.env.DB,
        user.id,
        listRow.owner_id,
      );
      if (blockedWithOwner) {
        return c.json({ error: '由于拉黑关系，无法查看该列表动态' }, 403);
      }
    }
  }
  return null;
}

function normalizeListRepliesPolicy(
  repliesPolicy: string | null | undefined,
): ListRepliesPolicy {
  if (
    repliesPolicy === 'followed' ||
    repliesPolicy === 'none' ||
    repliesPolicy === 'list'
  ) {
    return repliesPolicy;
  }
  return 'list';
}

function buildListFeedFilterClauses(params: {
  listId: string;
  user: AuthUser | null;
  listRow: Pick<FeedListRow, 'replies_policy'> | null;
  nowIso: string;
  moderationListGate: Required<ModerationListSafetyGate>;
}): {
  effectiveRepliesPolicy: ListRepliesPolicy;
  listRepliesFilterClause: string;
  listRepliesFilterParams: (string | number)[];
  listPostVisibilityClause: string;
  listPostVisibilityParams: (string | number)[];
  listRepostPrivacyClause: string;
  listRepostPrivacyParams: (string | number)[];
  reposterSafety: {
    clauses: string[];
    params: (string | number)[];
  };
} {
  const { listId, user, listRow, nowIso, moderationListGate } = params;
  const effectiveRepliesPolicy: ListRepliesPolicy =
    user && listRow
      ? normalizeListRepliesPolicy(listRow.replies_policy)
      : 'none';

  const listRepliesFilterClause =
    effectiveRepliesPolicy === 'none'
      ? 'p.parent_post_id IS NULL'
      : effectiveRepliesPolicy === 'list'
        ? `(
        p.parent_post_id IS NULL
        OR EXISTS (
          SELECT 1
          FROM posts p_parent
          JOIN user_list_members ulm_parent
            ON ulm_parent.member_user_id = p_parent.author_id
           AND ulm_parent.list_id = ?
          WHERE p_parent.id = p.parent_post_id
        )
      )`
        : user
          ? `(
        p.parent_post_id IS NULL
        OR EXISTS (
          SELECT 1
          FROM posts p_parent
          WHERE p_parent.id = p.parent_post_id
            AND (
              p_parent.author_id = ?
              OR EXISTS (
                SELECT 1
                FROM user_follows uf_parent
                WHERE uf_parent.follower_id = ?
                  AND uf_parent.following_id = p_parent.author_id
              )
            )
        )
      )`
          : 'p.parent_post_id IS NULL';
  const listRepliesFilterParams: (string | number)[] =
    effectiveRepliesPolicy === 'none'
      ? []
      : effectiveRepliesPolicy === 'list'
        ? [listId]
        : user
          ? [user.id, user.id]
          : [];

  const listPostVisibilityClause = user
    ? `(
        (
          p.visibility IN ('public', 'unlisted')
          AND NOT EXISTS (
            SELECT 1 FROM users u_priv
            WHERE u_priv.id = p.author_id AND COALESCE(u_priv.is_private, 0) = 1
          )
        )
        OR (
          p.visibility IN ('public', 'unlisted', 'followers')
          AND (
            p.author_id = ?
            OR EXISTS (
              SELECT 1 FROM user_follows uf_vis
              WHERE uf_vis.follower_id = ? AND uf_vis.following_id = p.author_id
            )
          )
        )
      )`
    : `(
        p.visibility IN ('public', 'unlisted')
        AND NOT EXISTS (
          SELECT 1 FROM users u_priv
          WHERE u_priv.id = p.author_id AND (COALESCE(u_priv.is_private, 0) = 1 OR COALESCE(u_priv.hide_from_logged_out, 0) = 1)
        )
      )`;
  const listPostVisibilityParams: (string | number)[] = user
    ? [user.id, user.id]
    : [];

  const listRepostPrivacyClause = user
    ? `(
        NOT EXISTS (
          SELECT 1 FROM users u_rpriv
          WHERE u_rpriv.id = pr.user_id AND COALESCE(u_rpriv.is_private, 0) = 1
        )
        OR pr.user_id = ?
        OR EXISTS (
          SELECT 1 FROM user_follows uf_rvis
          WHERE uf_rvis.follower_id = ? AND uf_rvis.following_id = pr.user_id
        )
      ) AND (
        NOT EXISTS (
          SELECT 1 FROM users u_apriv
          WHERE u_apriv.id = p.author_id AND COALESCE(u_apriv.is_private, 0) = 1
        )
        OR p.author_id = ?
        OR EXISTS (
          SELECT 1 FROM user_follows uf_avis
          WHERE uf_avis.follower_id = ? AND uf_avis.following_id = p.author_id
        )
      )`
    : `NOT EXISTS (
        SELECT 1 FROM users u_rpriv
        WHERE u_rpriv.id = pr.user_id AND (COALESCE(u_rpriv.is_private, 0) = 1 OR COALESCE(u_rpriv.hide_from_logged_out, 0) = 1)
      ) AND NOT EXISTS (
        SELECT 1 FROM users u_apriv
        WHERE u_apriv.id = p.author_id AND (COALESCE(u_apriv.is_private, 0) = 1 OR COALESCE(u_apriv.hide_from_logged_out, 0) = 1)
      )`;
  const listRepostPrivacyParams: (string | number)[] = user
    ? [user.id, user.id, user.id, user.id]
    : [];

  const reposterSafety = user
    ? buildAuthorVisibilityFilter(
        'pr.user_id',
        user.id,
        nowIso,
        moderationListGate,
      )
    : { clauses: [] as string[], params: [] as (string | number)[] };

  return {
    effectiveRepliesPolicy,
    listRepliesFilterClause,
    listRepliesFilterParams,
    listPostVisibilityClause,
    listPostVisibilityParams,
    listRepostPrivacyClause,
    listRepostPrivacyParams,
    reposterSafety,
  };
}

export const postRoutes = new Hono<AppEnv>();

postRoutes.get('/', async (c) => {
  const q = c.req.query('q') || '';
  const tagRaw = c.req.query('tag') || '';
  const authorRaw = c.req.query('author') || '';
  const sinceRaw = c.req.query('since') || '';
  const untilRaw = c.req.query('until') || '';
  const langRaw = c.req.query('lang') || '';
  const hasRaw = c.req.query('has') || '';
  const excludeRaw = c.req.query('exclude') || '';
  const mentionsRaw = c.req.query('mentions') || '';
  const domainRaw = c.req.query('domain') || '';
  const listId = (c.req.query('listId') || '').trim();
  const sort = c.req.query('sort') || 'latest';
  const limitRaw = c.req.query('limit');
  const offsetRaw = c.req.query('offset');

  const limit = limitRaw !== undefined ? Number(limitRaw) : FEED_PAGE_SIZE;
  const offset = offsetRaw !== undefined ? Number(offsetRaw) : 0;

  if (
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > 50 ||
    !Number.isInteger(offset) ||
    offset < 0 ||
    (sort !== 'latest' && sort !== 'hot' && sort !== 'following')
  ) {
    return c.json({ error: '分页或排序参数无效' }, 400);
  }

  const parsedSearch = parsePostSearchQuery({
    q,
    tag: tagRaw,
    author: authorRaw,
    since: sinceRaw,
    until: untilRaw,
    lang: langRaw,
    has: hasRaw,
    exclude: excludeRaw,
    mentions: mentionsRaw,
    domain: domainRaw,
  });
  if (!parsedSearch.ok) {
    return c.json({ error: parsedSearch.error }, 400);
  }

  const preResolvedFeedSession = internalRequestFeedSession.get(c.req.raw);
  const hasAnySessionCookie = preResolvedFeedSession
    ? preResolvedFeedSession.hasSessionCookie
    : Boolean(
        getCookie(c, USER_SESSION_COOKIE) ||
          getCookie(c, USER_SESSION_VAULT_COOKIE),
      );
  const canUsePublicFeedCache =
    !hasAnySessionCookie &&
    !listId &&
    (sort === 'latest' || sort === 'hot') &&
    !parsedSearch.explicitTag &&
    !parsedSearch.hasFilters &&
    !parsedSearch.requireCurrentUser &&
    !parsedSearch.inBookmarks &&
    offset <= PUBLIC_FEED_CACHE_MAX_OFFSET;

  const loadFeedResponse = async (): Promise<Response> => {
    const nowIso = new Date().toISOString();
    const {
      user,
      hasSessionCookie,
      hasActiveHideMutedWords: viewerHasActiveHideMutedWords,
      hasActiveWarnMutedWords: viewerHasActiveWarnMutedWords,
      hasExclusiveLists: viewerHasExclusiveLists,
      moderationListGate,
      listRow,
    } = preResolvedFeedSession && !listId
      ? {
          ...preResolvedFeedSession,
          listRow: null,
        }
      : hasAnySessionCookie || listId
        ? await getSessionUserForFeed(
            c,
            nowIso,
            listId ? { listId } : undefined,
          )
        : {
            user: null,
            hasSessionCookie: false,
            hasActiveHideMutedWords: false,
            hasActiveWarnMutedWords: false,
            hasExclusiveLists: false,
            moderationListGate: { ...DISABLED_MODERATION_LIST_GATE },
            listRow: null,
          };
    if (!listId && sort === 'following' && !user) {
      return c.json({ error: '请先登录后再查看我的关注动态' }, 401);
    }
    if (parsedSearch.requireCurrentUser && !user) {
      return c.json({ error: '请先登录后再使用 from:me 筛选动态' }, 401);
    }
    if (parsedSearch.excludeCurrentUser && !user) {
      return c.json({ error: '请先登录后再使用 -from:me 筛选动态' }, 401);
    }
    if (parsedSearch.requireMentionCurrentUser && !user) {
      return c.json({ error: '请先登录后再使用 mentions:me 筛选动态' }, 401);
    }
    if (parsedSearch.excludeMentionCurrentUser && !user) {
      return c.json({ error: '请先登录后再使用 -mentions:me 筛选动态' }, 401);
    }
    if (parsedSearch.inBookmarks && !user) {
      return c.json(
        { error: '请先登录后再使用 in:bookmarks 筛选个人收藏动态' },
        401,
      );
    }

    if (listId) {
      const listAuthError = await authorizeCustomListAccess(c, user, listRow);
      if (listAuthError) {
        return listAuthError;
      }
    }

    let prefetchedSiteName: string | null = getCachedSiteName();
    let resolvedAuthorIds: string[] | null = null;
    let resolvedExcludeAuthorIds: string[] | null = null;
    let resolvedMentionUserGroups: string[][] | null = null;
    let resolvedExcludeMentionUserIds: string[] | null = null;

    const userLookupTokens = collectPostSearchUserLookupTokens(parsedSearch);
    if (userLookupTokens.length > 0) {
      const authorPlan = buildAuthorLookupBatchPlan(c.env.DB, userLookupTokens);

      const authorBatchStmts: D1PreparedStatement[] = [];
      let authorAdminConfigIdx = -1;
      if (prefetchedSiteName === null) {
        authorAdminConfigIdx = authorBatchStmts.length;
        authorBatchStmts.push(
          c.env.DB.prepare(
            'SELECT site_name FROM admin_config WHERE id = 1 LIMIT 1',
          ),
        );
      }
      const authorStartIdx = authorBatchStmts.length;
      authorBatchStmts.push(...authorPlan.statements);

      const authorBatch = await c.env.DB.batch(authorBatchStmts);

      if (authorAdminConfigIdx >= 0) {
        const adminConfigRow =
          (authorBatch[authorAdminConfigIdx]?.results?.[0] as
            | { site_name: string }
            | undefined) ?? null;
        if (adminConfigRow) {
          prefetchedSiteName = adminConfigRow.site_name;
          setCachedSiteName(prefetchedSiteName);
        }
      }

      const resolvedUsers = resolvePostSearchUserFiltersFromBatch(
        parsedSearch,
        authorBatch,
        authorPlan,
        {
          currentUserId: user?.id ?? null,
          startIndex: authorStartIdx,
        },
      );
      resolvedAuthorIds = resolvedUsers.resolvedAuthorIds;
      resolvedExcludeAuthorIds = resolvedUsers.resolvedExcludeAuthorIds;
      resolvedMentionUserGroups = resolvedUsers.resolvedMentionUserGroups;
      resolvedExcludeMentionUserIds =
        resolvedUsers.resolvedExcludeMentionUserIds;

      if (resolvedUsers.hasImpossibleMatch) {
        const siteName =
          prefetchedSiteName ??
          (await ensureAdminConfig(c.env.DB, c.env.ADMIN_INITIAL_PASSWORD))
            .site_name;
        c.header('Vary', 'Cookie');
        c.header('Cache-Control', PRIVATE_FEED_CACHE_CONTROL);
        return c.json({
          posts: [],
          total: 0,
          hasMore: false,
          siteName,
        });
      }
    }

    const tag = parsedSearch.explicitTag;
    const includeRepliesInListFeed =
      Boolean(listId && user && listRow) &&
      normalizeListRepliesPolicy(listRow?.replies_policy) !== 'none';
    const includeRepliesInFollowingFeed =
      !listId &&
      !tag &&
      sort === 'following' &&
      Boolean(user) &&
      !user?.followingHideReplies;
    const conditions: string[] =
      includeRepliesInFollowingFeed || includeRepliesInListFeed
        ? []
        : ['p.parent_post_id IS NULL'];
    const filterParams: (string | number)[] = [];
    const isUnfilteredHomeTimeline =
      !listId &&
      !parsedSearch.explicitTag &&
      !parsedSearch.hasFilters &&
      !parsedSearch.ignorePreferredLanguages;
    const activePreferredLanguages =
      user &&
      isUnfilteredHomeTimeline &&
      parsedSearch.languages.length === 0 &&
      (user.preferredLanguages?.length ?? 0) > 0
        ? user.preferredLanguages
        : null;
    const preferredLanguageClause = buildPreferredLanguagesClause(
      activePreferredLanguages,
    );
    const viewerLanguageFilter: DedupedFeedFilterFragment | null =
      preferredLanguageClause
        ? {
            clauses: [preferredLanguageClause.clause],
            params: preferredLanguageClause.params,
          }
        : null;

    appendPostSearchConditions(conditions, filterParams, {
      parsedSearch,
      preferredLanguages: activePreferredLanguages,
      resolvedAuthorIds,
      resolvedExcludeAuthorIds,
      resolvedMentionUserGroups,
      resolvedExcludeMentionUserIds,
      currentUserId: user?.id ?? null,
      explicitTagMode: 'join-alias',
    });

    if (parsedSearch.inBookmarks && user) {
      conditions.push(
        'EXISTS (SELECT 1 FROM post_bookmarks pb_scope WHERE pb_scope.post_id = p.id AND pb_scope.user_id = ?)',
      );
      filterParams.push(user.id);
    }

    const viewerSafety = user
      ? buildAuthorVisibilityFilter(
          'p.author_id',
          user.id,
          nowIso,
          moderationListGate,
        )
      : null;
    const viewerHiddenPosts = user
      ? buildHiddenPostFilter('p.id', user.id)
      : null;
    const mutedWordsContext =
      listId || sort === 'following' ? 'home' : 'discover';
    const viewerMutedWords =
      user && viewerHasActiveHideMutedWords
        ? buildPostMutedWordsFilter('p', user.id, nowIso, mutedWordsContext)
        : null;
    if (viewerSafety) {
      conditions.push(...viewerSafety.clauses);
      filterParams.push(...viewerSafety.params);

      if (viewerHiddenPosts) {
        conditions.push(...viewerHiddenPosts.clauses);
        filterParams.push(...viewerHiddenPosts.params);
      }

      if (viewerMutedWords) {
        conditions.push(...viewerMutedWords.clauses);
        filterParams.push(...viewerMutedWords.params);
      }
    }

    const whereSql =
      conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const hasStructuredSearchFilter =
      hasSelectiveStructuredSearchFilter(parsedSearch);
    const useWindowCount =
      (parsedSearch.keywords.length > 0 || parsedSearch.inBookmarks) &&
      !hasStructuredSearchFilter;
    const fetchLimit = limit + 1;

    let countQuery: string | null = null;
    let countBindings: (string | number)[] = [];
    let fallbackCountQuery: string | null = null;
    let fallbackCountBindings: (string | number)[] = [];
    let boundedFallback: BoundedDedupedFeedFallback | null = null;
    let cachePublicCountResult = false;
    let cachedCountValue: number | null = null;
    let listQuery: string;
    let listBindings: (string | number)[];

    if (listId) {
      const {
        effectiveRepliesPolicy,
        listRepliesFilterClause,
        listRepliesFilterParams,
        listPostVisibilityClause,
        listPostVisibilityParams,
        listRepostPrivacyClause,
        listRepostPrivacyParams,
        reposterSafety,
      } = buildListFeedFilterClauses({
        listId,
        user,
        listRow,
        nowIso,
        moderationListGate,
      });
      const unboundedRepostSafetyClauses = [
        'p.parent_post_id IS NULL',
        "p.visibility IN ('public', 'unlisted')",
        listRepostPrivacyClause,
        ...reposterSafety.clauses,
      ];
      const unboundedRepostSafetyParams = [
        ...listRepostPrivacyParams,
        ...reposterSafety.params,
      ];
      const feedPlan = buildDedupedFeedQueryPlan({
        userId: user?.id ?? '',
        tag,
        parsedSearch,
        viewerSafety,
        viewerHiddenPosts,
        viewerMutedWords,
        viewerLanguageFilter,
        viewerHasActiveMutedWords: viewerHasActiveHideMutedWords,
        whereSql,
        filterParams,
        useWindowCount,
        fetchLimit,
        offset,
        excludeReplies: effectiveRepliesPolicy === 'none',
        buildUnboundedCte: () => ({
          cteSql: `WITH list_events AS (
      SELECT p.id AS post_id, p.created_at AS event_at, NULL AS repost_user_id, 0 AS is_repost, 0 AS branch_type, NULL AS matched_topic_tag
      FROM user_list_members ulm
      CROSS JOIN posts p ON p.author_id = ulm.member_user_id
      WHERE ulm.list_id = ? AND ${listPostVisibilityClause} AND ${listRepliesFilterClause}
      UNION ALL
      SELECT pr.post_id AS post_id, pr.created_at AS event_at, pr.user_id AS repost_user_id, 1 AS is_repost, 1 AS branch_type, NULL AS matched_topic_tag
      FROM user_list_members ulm
      CROSS JOIN post_reposts pr ON pr.user_id = ulm.member_user_id
      JOIN posts p ON p.id = pr.post_id
      WHERE ulm.list_id = ? AND ${unboundedRepostSafetyClauses.join(' AND ')}
    ),
    ${buildDedupedEventsCteSuffix('list_events')}`,
          cteBindings: [
            listId,
            ...listPostVisibilityParams,
            ...listRepliesFilterParams,
            listId,
            ...unboundedRepostSafetyParams,
          ],
        }),
        buildBoundedCte: ({
          commonPostBranchClauses,
          commonPostBranchParams,
          postsBranchLimit,
          repostsBranchLimit,
        }) => {
          const postBranchClauses = [
            listPostVisibilityClause,
            ...(effectiveRepliesPolicy === 'none'
              ? []
              : [listRepliesFilterClause]),
            ...commonPostBranchClauses,
          ];
          const postBranchParams = [
            ...listPostVisibilityParams,
            ...(effectiveRepliesPolicy === 'none'
              ? []
              : listRepliesFilterParams),
            ...commonPostBranchParams,
          ];
          const repostBranchClauses = [
            ...(commonPostBranchClauses.includes('p.parent_post_id IS NULL')
              ? []
              : ['p.parent_post_id IS NULL']),
            "p.visibility IN ('public', 'unlisted')",
            listRepostPrivacyClause,
            ...reposterSafety.clauses,
            ...commonPostBranchClauses,
          ];
          const repostBranchParams = [
            ...listRepostPrivacyParams,
            ...reposterSafety.params,
            ...commonPostBranchParams,
          ];

          return {
            cteSql: `WITH list_events AS (
      SELECT post_id, event_at, repost_user_id, is_repost, branch_type, matched_topic_tag
      FROM (
        SELECT p.id AS post_id, p.created_at AS event_at, NULL AS repost_user_id, 0 AS is_repost, 0 AS branch_type, NULL AS matched_topic_tag
        FROM user_list_members ulm
        CROSS JOIN posts p ON p.author_id = ulm.member_user_id
        WHERE ulm.list_id = ? AND ${postBranchClauses.join(' AND ')}
        ORDER BY p.created_at DESC, p.id DESC
        LIMIT ?
      )
      UNION ALL
      SELECT post_id, event_at, repost_user_id, is_repost, branch_type, matched_topic_tag
      FROM (
        SELECT pr.post_id AS post_id, pr.created_at AS event_at, pr.user_id AS repost_user_id, 1 AS is_repost, 1 AS branch_type, NULL AS matched_topic_tag
        FROM user_list_members ulm
        CROSS JOIN post_reposts pr ON pr.user_id = ulm.member_user_id
        JOIN posts p ON p.id = pr.post_id
        WHERE ulm.list_id = ? AND ${repostBranchClauses.join(' AND ')}
        ORDER BY pr.created_at DESC, pr.post_id DESC
        LIMIT ?
      )
    ),
    ${buildDedupedEventsCteSuffix('list_events', true)}`,
            cteBindings: [
              listId,
              ...postBranchParams,
              postsBranchLimit,
              listId,
              ...repostBranchParams,
              repostsBranchLimit,
            ],
          };
        },
      });
      listQuery = feedPlan.listQuery;
      listBindings = feedPlan.listBindings;
      boundedFallback = feedPlan.boundedFallback;
      fallbackCountQuery = feedPlan.fallbackCountQuery;
      fallbackCountBindings = feedPlan.fallbackCountBindings;
    } else if (sort === 'following' && user) {
      const followingHideReposts = Boolean(user.followingHideReposts);
      const followingHideReplies = Boolean(user.followingHideReplies);
      const followingHideQuotes = Boolean(user.followingHideQuotes);
      const exclusiveListExclusionClause = `NOT EXISTS (
        SELECT 1
        FROM user_lists ul_ex
        JOIN user_list_members ulm_ex
          ON ulm_ex.list_id = ul_ex.id
        WHERE ul_ex.owner_id = ?
          AND ul_ex.is_exclusive = 1
          AND ulm_ex.member_user_id = uf.following_id
      )`;

      const feedPlan = buildDedupedFeedQueryPlan({
        userId: user.id,
        tag,
        parsedSearch,
        viewerSafety,
        viewerHiddenPosts,
        viewerMutedWords,
        viewerLanguageFilter,
        viewerHasActiveMutedWords: viewerHasActiveHideMutedWords,
        whereSql,
        filterParams,
        useWindowCount,
        fetchLimit,
        offset,
        includeTopicsBranch: true,
        excludeReplies: followingHideReplies,
        buildUnboundedCte: () => {
          const postsBranchClauses = ['uf.follower_id = ?'];
          const cteBindings: (string | number)[] = [user.id];
          if (viewerHasExclusiveLists) {
            postsBranchClauses.push(exclusiveListExclusionClause);
            cteBindings.push(user.id);
          }
          if (followingHideReplies) {
            postsBranchClauses.push('p.parent_post_id IS NULL');
          }
          if (followingHideQuotes) {
            postsBranchClauses.push('p.quoted_post_id IS NULL');
          }

          const branches: string[] = [
            `SELECT p.id AS post_id, p.created_at AS event_at, NULL AS repost_user_id, 0 AS is_repost, 0 AS branch_type, NULL AS matched_topic_tag
      FROM user_follows uf
      JOIN posts p ON p.author_id = uf.following_id
      WHERE ${postsBranchClauses.join(' AND ')}`,
          ];

          if (!followingHideReposts) {
            const repostsBranchClauses = [
              'uf.follower_id = ?',
              'uf.hide_reposts = 0',
              "p.visibility IN ('public', 'unlisted')",
            ];
            cteBindings.push(user.id);
            if (viewerHasExclusiveLists) {
              repostsBranchClauses.push(exclusiveListExclusionClause);
              cteBindings.push(user.id);
            }
            if (followingHideReplies) {
              repostsBranchClauses.push('p.parent_post_id IS NULL');
            }
            if (followingHideQuotes) {
              repostsBranchClauses.push('p.quoted_post_id IS NULL');
            }
            branches.push(
              `SELECT pr.post_id AS post_id, pr.created_at AS event_at, pr.user_id AS repost_user_id, 1 AS is_repost, 1 AS branch_type, NULL AS matched_topic_tag
      FROM user_follows uf
      JOIN post_reposts pr ON pr.user_id = uf.following_id
      JOIN posts p ON p.id = pr.post_id
      WHERE ${repostsBranchClauses.join(' AND ')}`,
            );
          }

          const topicsBranchClauses = [
            'uft.user_id = ?',
            "p.visibility = 'public'",
            'p.parent_post_id IS NULL',
            "u_t.status = 'active'",
          ];
          if (followingHideQuotes) {
            topicsBranchClauses.push('p.quoted_post_id IS NULL');
          }
          branches.push(
            `SELECT pt.post_id AS post_id, pt.post_created_at AS event_at, NULL AS repost_user_id, 0 AS is_repost, 2 AS branch_type, uft.tag AS matched_topic_tag
      FROM user_followed_tags uft
      CROSS JOIN post_tags pt ON pt.tag = uft.tag
      CROSS JOIN posts p ON p.id = pt.post_id
      CROSS JOIN users u_t ON u_t.id = p.author_id
      WHERE ${topicsBranchClauses.join(' AND ')}`,
          );
          cteBindings.push(user.id);

          return {
            cteSql: `WITH following_events AS (
      ${branches.join('\n      UNION ALL\n      ')}
    ),
    ${buildDedupedEventsCteSuffix('following_events')}`,
            cteBindings,
          };
        },
        buildBoundedCte: ({
          commonPostBranchClauses,
          commonPostBranchParams,
          postsBranchLimit,
          repostsBranchLimit,
          topicsBranchLimit,
        }) => {
          const followingBranchClauses = [
            ...commonPostBranchClauses,
            ...(followingHideReplies &&
            !commonPostBranchClauses.includes('p.parent_post_id IS NULL')
              ? ['p.parent_post_id IS NULL']
              : []),
            ...(followingHideQuotes ? ['p.quoted_post_id IS NULL'] : []),
          ];
          const postsWhereClauses = [
            'uf.follower_id = ?',
            ...(viewerHasExclusiveLists ? [exclusiveListExclusionClause] : []),
            ...followingBranchClauses,
          ];
          const branches: string[] = [
            `SELECT post_id, event_at, repost_user_id, is_repost, branch_type, matched_topic_tag
      FROM (
        SELECT p.id AS post_id, p.created_at AS event_at, NULL AS repost_user_id, 0 AS is_repost, 0 AS branch_type, NULL AS matched_topic_tag
        FROM user_follows uf
        CROSS JOIN posts p ON p.author_id = uf.following_id
        WHERE ${postsWhereClauses.join(' AND ')}
        ORDER BY p.created_at DESC, p.id DESC
        LIMIT ?
      )`,
          ];
          const cteBindings: (string | number)[] = [
            user.id,
            ...(viewerHasExclusiveLists ? [user.id] : []),
            ...commonPostBranchParams,
            postsBranchLimit,
          ];

          if (!followingHideReposts) {
            const repostsWhereClauses = [
              'uf.follower_id = ?',
              'uf.hide_reposts = 0',
              "p.visibility IN ('public', 'unlisted')",
              ...(viewerHasExclusiveLists
                ? [exclusiveListExclusionClause]
                : []),
              ...followingBranchClauses,
            ];
            branches.push(
              `SELECT post_id, event_at, repost_user_id, is_repost, branch_type, matched_topic_tag
      FROM (
        SELECT pr.post_id AS post_id, pr.created_at AS event_at, pr.user_id AS repost_user_id, 1 AS is_repost, 1 AS branch_type, NULL AS matched_topic_tag
        FROM user_follows uf
        JOIN post_reposts pr ON pr.user_id = uf.following_id
        JOIN posts p ON p.id = pr.post_id
        WHERE ${repostsWhereClauses.join(' AND ')}
        ORDER BY pr.created_at DESC, pr.post_id DESC
        LIMIT ?
      )`,
            );
            cteBindings.push(
              user.id,
              ...(viewerHasExclusiveLists ? [user.id] : []),
              ...commonPostBranchParams,
              repostsBranchLimit,
            );
          }

          const topicsBranchClauses = [
            'uft.user_id = ?',
            "p.visibility = 'public'",
            ...(followingBranchClauses.includes('p.parent_post_id IS NULL')
              ? []
              : ['p.parent_post_id IS NULL']),
            "u_t.status = 'active'",
            ...followingBranchClauses,
          ];

          branches.push(
            `SELECT post_id, event_at, repost_user_id, is_repost, branch_type, matched_topic_tag
      FROM (
        SELECT pt.post_id AS post_id, pt.post_created_at AS event_at, NULL AS repost_user_id, 0 AS is_repost, 2 AS branch_type, uft.tag AS matched_topic_tag
        FROM user_followed_tags uft
        CROSS JOIN post_tags pt ON pt.tag = uft.tag
        CROSS JOIN posts p ON p.id = pt.post_id
        CROSS JOIN users u_t ON u_t.id = p.author_id
        WHERE ${topicsBranchClauses.join(' AND ')}
        ORDER BY pt.post_created_at DESC, pt.post_id DESC
        LIMIT ?
      )`,
          );
          cteBindings.push(
            user.id,
            ...commonPostBranchParams,
            topicsBranchLimit,
          );

          return {
            cteSql: `WITH following_events AS (
      ${branches.join('\n      UNION ALL\n      ')}
    ),
    ${buildDedupedEventsCteSuffix('following_events', true)}`,
            cteBindings,
          };
        },
      });
      listQuery = feedPlan.listQuery;
      listBindings = feedPlan.listBindings;
      boundedFallback = feedPlan.boundedFallback;
      fallbackCountQuery = feedPlan.fallbackCountQuery;
      fallbackCountBindings = feedPlan.fallbackCountBindings;
    } else {
      const visibilityConditions: string[] = [];
      const visibilityParams: (string | number)[] = [];

      const useFts5Search = parsedSearch.keywords.some(canUsePostFts5Keyword);
      const guardLowSelectivityIndexes =
        useFts5Search || hasStructuredSearchFilter;

      if (user && parsedSearch.inBookmarks) {
        visibilityConditions.push(`(
          p.visibility IN ('public', 'unlisted')
          OR (
            p.visibility = 'followers'
            AND (
              p.author_id = ?
              OR EXISTS (
                SELECT 1 FROM user_follows uf_vis
                WHERE uf_vis.follower_id = ? AND uf_vis.following_id = p.author_id
              )
              OR EXISTS (
                SELECT 1 FROM post_mentions pm_vis
                WHERE pm_vis.post_id = p.id AND pm_vis.mentioned_user_id = ?
              )
            )
          )
        )`);
        visibilityParams.push(user.id, user.id, user.id);
      } else if (!(user && parsedSearch.requireCurrentUser)) {
        // Unary `+` prevents SQLite (without sqlite_stat1) from scanning
        // low-selectivity idx_posts_visibility_* ahead of FTS5 or structured search indexes.
        visibilityConditions.push(
          guardLowSelectivityIndexes
            ? "+p.visibility = 'public'"
            : "p.visibility = 'public'",
        );
      }

      if (!user) {
        visibilityConditions.push(GUEST_VISIBLE_JOINED_USER_CLAUSE);
      }

      // Unary `+` on parent_post_id IS NULL prevents SQLite (without sqlite_stat1)
      // from picking low-selectivity idx_posts_parent_post_id over dedicated search indexes.
      const guardedConditions = guardLowSelectivityIndexes
        ? conditions.map((clause) =>
            clause === 'p.parent_post_id IS NULL'
              ? '+p.parent_post_id IS NULL'
              : clause,
          )
        : conditions;
      const publicConditions = [...visibilityConditions, ...guardedConditions];
      const publicWhereSql = `WHERE ${publicConditions.join(' AND ')}`;
      const publicWhereBindings = [...visibilityParams, ...filterParams];
      const fromPostsSql = tag
        ? 'FROM post_tags pt JOIN posts p ON p.id = pt.post_id'
        : 'FROM posts p';
      const hasMediaFilter =
        parsedSearch.hasTypes.includes('media') ||
        parsedSearch.hasTypes.includes('image');
      const orderSql =
        sort === 'hot'
          ? 'ORDER BY p.likes_count DESC, p.comments_count DESC, p.created_at DESC'
          : tag
            ? 'ORDER BY pt.post_created_at DESC'
            : hasMediaFilter
              ? 'ORDER BY p.created_at DESC, p.id DESC'
              : 'ORDER BY p.created_at DESC';

      const isPublicUnfilteredFirstPage =
        !hasSessionCookie &&
        !user &&
        !tag &&
        !parsedSearch.hasFilters &&
        !parsedSearch.requireCurrentUser &&
        offset === 0;
      const isTagOnlyFirstPage =
        !user &&
        Boolean(tag) &&
        !parsedSearch.hasFilters &&
        !parsedSearch.requireCurrentUser &&
        offset === 0;

      const countFromPostsSql = !user
        ? `${fromPostsSql} JOIN users u ON u.id = p.author_id`
        : fromPostsSql;

      if (isPublicUnfilteredFirstPage) {
        cachedCountValue = getCachedPublicPostCount();
        if (cachedCountValue === null) {
          countQuery =
            "SELECT COUNT(*) AS total FROM posts p JOIN users u ON u.id = p.author_id WHERE p.visibility = 'public' AND p.parent_post_id IS NULL AND COALESCE(u.hide_from_logged_out, 0) = 0";
          countBindings = [];
          cachePublicCountResult = true;
        }
      } else if (isTagOnlyFirstPage && tag) {
        if (viewerHasActiveHideMutedWords) {
          countQuery = `SELECT COUNT(*) AS total ${countFromPostsSql} ${publicWhereSql}`;
          countBindings = [...publicWhereBindings];
        } else {
          countQuery =
            "SELECT COUNT(*) AS total FROM post_tags pt JOIN posts p ON p.id = pt.post_id JOIN users u ON u.id = p.author_id WHERE pt.tag = ? AND p.visibility = 'public' AND p.parent_post_id IS NULL AND COALESCE(u.hide_from_logged_out, 0) = 0";
          countBindings = [tag];
        }
      }

      if (useWindowCount) {
        fallbackCountQuery = `SELECT COUNT(*) AS total ${countFromPostsSql} ${publicWhereSql}`;
        fallbackCountBindings = [...publicWhereBindings];
      }

      listQuery = buildPostSelectQuery({
        fromClause: fromPostsSql,
        includeViewerState: Boolean(user),
        contentMode: 'list',
        ...(useWindowCount
          ? { extraSelectSql: 'COUNT(*) OVER() AS total_count' }
          : {}),
        whereClause: publicWhereSql,
        orderByClause: orderSql,
        limitClause: 'LIMIT ? OFFSET ?',
      });
      listBindings = user
        ? [
            user.id,
            user.id,
            user.id,
            user.id,
            ...publicWhereBindings,
            fetchLimit,
            offset,
          ]
        : [...publicWhereBindings, fetchLimit, offset];
    }

    type PostRowWithTotal = PostRow & {
      total_count?: number;
      posts_branch_count?: number;
      reposts_branch_count?: number;
      topics_branch_count?: number;
    };

    const cachedSiteName = prefetchedSiteName;
    const batchStmts: D1PreparedStatement[] = [];
    let adminConfigIdx = -1;
    let countIdx = -1;

    if (cachedSiteName === null) {
      adminConfigIdx = batchStmts.length;
      batchStmts.push(
        c.env.DB.prepare(
          'SELECT site_name FROM admin_config WHERE id = 1 LIMIT 1',
        ),
      );
    }
    if (countQuery !== null) {
      countIdx = batchStmts.length;
      batchStmts.push(c.env.DB.prepare(countQuery).bind(...countBindings));
    }
    const listIdx = batchStmts.length;
    batchStmts.push(c.env.DB.prepare(listQuery).bind(...listBindings));

    const batchResults = await c.env.DB.batch(batchStmts);

    let siteName: string;
    if (cachedSiteName !== null) {
      siteName = cachedSiteName;
    } else {
      const adminConfigRow =
        (batchResults[adminConfigIdx]?.results?.[0] as
          | { site_name: string }
          | undefined) ?? null;
      if (adminConfigRow) {
        siteName = adminConfigRow.site_name;
        setCachedSiteName(siteName);
      } else {
        siteName = (
          await ensureAdminConfig(c.env.DB, c.env.ADMIN_INITIAL_PASSWORD)
        ).site_name;
      }
    }

    let rawPostResults = (batchResults[listIdx]?.results ??
      []) as PostRowWithTotal[];
    if (boundedFallback && rawPostResults.length < fetchLimit) {
      const firstRow = rawPostResults[0];
      const postsBranchHitCap =
        firstRow !== undefined &&
        Number(firstRow.posts_branch_count ?? 0) >=
          boundedFallback.postsBranchLimit;
      const repostsBranchHitCap =
        firstRow !== undefined &&
        Number(firstRow.reposts_branch_count ?? 0) >=
          boundedFallback.repostsBranchLimit;
      const topicsBranchHitCap =
        firstRow !== undefined &&
        boundedFallback.topicsBranchLimit !== undefined &&
        Number(firstRow.topics_branch_count ?? 0) >=
          boundedFallback.topicsBranchLimit;
      if (
        postsBranchHitCap ||
        repostsBranchHitCap ||
        topicsBranchHitCap ||
        (rawPostResults.length === 0 && offset > 0)
      ) {
        const fallbackRes = await c.env.DB.prepare(boundedFallback.query)
          .bind(...boundedFallback.bindings)
          .all<PostRowWithTotal>();
        rawPostResults = fallbackRes.results ?? [];
      }
    }
    const hasMore = rawPostResults.length > limit;
    const postResults = hasMore
      ? rawPostResults.slice(0, limit)
      : rawPostResults;

    let total: number;
    if (useWindowCount) {
      if (postResults.length > 0) {
        total = Number(postResults[0]?.total_count ?? 0);
      } else if (offset > 0 && fallbackCountQuery !== null) {
        const countRow = await c.env.DB.prepare(fallbackCountQuery)
          .bind(...fallbackCountBindings)
          .first<{ total: number }>();
        total = Number(countRow?.total ?? 0);
      } else {
        total = 0;
      }
    } else if (countIdx >= 0) {
      const countRow =
        (batchResults[countIdx]?.results?.[0] as
          | { total: number }
          | undefined) ?? null;
      const counted = Number(countRow?.total ?? 0);
      if (cachePublicCountResult) {
        setCachedPublicPostCount(counted);
      }
      total = Math.max(
        counted,
        offset + postResults.length + (hasMore ? 1 : 0),
      );
    } else if (cachedCountValue !== null) {
      total = Math.max(
        cachedCountValue,
        offset + postResults.length + (hasMore ? 1 : 0),
      );
    } else {
      total = offset + postResults.length + (hasMore ? 1 : 0);
    }

    const posts = await hydratePosts(c.env.DB, postResults, user?.id, {
      mode: 'list',
      nowIso,
      viewerHasActiveHideMutedWords,
      viewerHasActiveWarnMutedWords,
      mutedWordsContext,
      moderationListGate,
    });

    const isPublicCacheableFeed =
      !hasAnySessionCookie &&
      !hasSessionCookie &&
      !user &&
      !listId &&
      (sort === 'latest' || sort === 'hot') &&
      !tag &&
      !parsedSearch.hasFilters &&
      !parsedSearch.requireCurrentUser &&
      !parsedSearch.inBookmarks;

    c.header('Vary', 'Cookie');
    c.header(
      'Cache-Control',
      isPublicCacheableFeed
        ? PUBLIC_FEED_CACHE_CONTROL
        : PRIVATE_FEED_CACHE_CONTROL,
    );

    return c.json({
      posts,
      total,
      hasMore,
      siteName,
    });
  };

  if (canUsePublicFeedCache) {
    return withPublicApiCache(
      c,
      {
        prefix: 'posts',
        routePath: '/api/posts',
        queryParams: { sort, limit, offset, proj: 'list-v1' },
        ttlSeconds: PUBLIC_FEED_CACHE_TTL_SECONDS,
        swrSeconds: PUBLIC_FEED_CACHE_SWR_SECONDS,
        cacheControl: PUBLIC_FEED_CACHE_CONTROL,
        vary: 'Cookie',
      },
      loadFeedResponse,
    );
  }

  return loadFeedResponse();
});

const NEW_POSTS_CHECK_LIMIT = 20;
const NEW_POSTS_CHECK_FETCH_LIMIT = NEW_POSTS_CHECK_LIMIT + 1;
export const ANCHOR_CONTEXT_NEWER_COUNT_CAP = 50;
export const ANCHOR_CONTEXT_NEWER_COUNT_SCAN_LIMIT =
  ANCHOR_CONTEXT_NEWER_COUNT_CAP + 1;

export function buildAfterCursorClause(
  tsExpr: string,
  idExpr: string,
  afterAt: string | null,
  afterId: string | null,
): { clauses: string[]; params: (string | number)[] } {
  if (!afterAt) {
    return { clauses: [], params: [] };
  }
  if (afterId) {
    return {
      clauses: [`${tsExpr} >= ?`, `(${tsExpr} > ? OR ${idExpr} > ?)`],
      params: [afterAt, afterAt, afterId],
    };
  }
  return {
    clauses: [`${tsExpr} > ?`],
    params: [afterAt],
  };
}

export function buildBeforeCursorClause(
  tsExpr: string,
  idExpr: string,
  beforeAt: string | null,
  beforeId: string | null,
): { clauses: string[]; params: (string | number)[] } {
  if (!beforeAt) {
    return { clauses: [], params: [] };
  }
  if (beforeId) {
    return {
      clauses: [`${tsExpr} <= ?`, `(${tsExpr} < ? OR ${idExpr} < ?)`],
      params: [beforeAt, beforeAt, beforeId],
    };
  }
  return {
    clauses: [`${tsExpr} < ?`],
    params: [beforeAt],
  };
}

export interface AnchorContextQuerySpec {
  sql: string;
  params: (string | number)[];
}

export interface BuildAnchorContextSelectOptions {
  sort: 'latest' | 'following';
  viewerId: string | null;
  commonConditions: string[];
  commonParams: (string | number)[];
  extraConditions: string[];
  extraParams: (string | number)[];
  order: 'asc' | 'desc';
  limit: number;
}

export function buildAnchorContextSelectSpecs(
  options: BuildAnchorContextSelectOptions,
): AnchorContextQuerySpec[] {
  const orderByClause =
    options.order === 'asc'
      ? 'ORDER BY p.created_at ASC, p.id ASC'
      : 'ORDER BY p.created_at DESC, p.id DESC';
  const viewerPrefixParams = options.viewerId
    ? [options.viewerId, options.viewerId, options.viewerId, options.viewerId]
    : ([] as string[]);

  if (options.sort === 'following' && options.viewerId) {
    const selfConditions = [
      'p.author_id = ?',
      "p.visibility IN ('public', 'unlisted', 'followers')",
      ...options.commonConditions,
      ...options.extraConditions,
    ];
    const selfSql = buildPostSelectQuery({
      fromClause: 'FROM posts p',
      includeViewerState: true,
      contentMode: 'list',
      whereClause: `WHERE ${selfConditions.join(' AND ')}`,
      orderByClause,
      limitClause: 'LIMIT ?',
    });

    const followedConditions = [
      'uf.follower_id = ?',
      'uf.following_id != ?',
      "COALESCE(p.visibility, '') IN ('public', 'unlisted', 'followers')",
      ...options.commonConditions,
      ...options.extraConditions,
    ];
    const followedSql = buildPostSelectQuery({
      fromClause:
        'FROM posts p CROSS JOIN user_follows uf ON uf.following_id = p.author_id',
      includeViewerState: true,
      contentMode: 'list',
      whereClause: `WHERE ${followedConditions.join(' AND ')}`,
      orderByClause,
      limitClause: 'LIMIT ?',
    });

    return [
      {
        sql: selfSql,
        params: [
          ...viewerPrefixParams,
          options.viewerId,
          ...options.commonParams,
          ...options.extraParams,
          options.limit,
        ],
      },
      {
        sql: followedSql,
        params: [
          ...viewerPrefixParams,
          options.viewerId,
          options.viewerId,
          ...options.commonParams,
          ...options.extraParams,
          options.limit,
        ],
      },
    ];
  }

  const latestConditions = [
    "p.visibility = 'public'",
    'p.parent_post_id IS NULL',
    ...(!options.viewerId ? [GUEST_VISIBLE_JOINED_USER_CLAUSE] : []),
    ...options.commonConditions,
    ...options.extraConditions,
  ];
  const latestSql = buildPostSelectQuery({
    fromClause: 'FROM posts p',
    includeViewerState: Boolean(options.viewerId),
    contentMode: 'list',
    whereClause: `WHERE ${latestConditions.join(' AND ')}`,
    orderByClause,
    limitClause: 'LIMIT ?',
  });

  return [
    {
      sql: latestSql,
      params: [
        ...viewerPrefixParams,
        ...options.commonParams,
        ...options.extraParams,
        options.limit,
      ],
    },
  ];
}

export interface BuildAnchorContextNewerCountOptions {
  sort: 'latest' | 'following';
  viewerId: string | null;
  commonConditions: string[];
  commonParams: (string | number)[];
  cursorConditions: string[];
  cursorParams: (string | number)[];
  scanLimit?: number;
}

export function buildAnchorContextNewerCountSpec(
  options: BuildAnchorContextNewerCountOptions,
): AnchorContextQuerySpec {
  const scanLimit = options.scanLimit ?? ANCHOR_CONTEXT_NEWER_COUNT_SCAN_LIMIT;

  if (options.sort === 'following' && options.viewerId) {
    const selfConditions = [
      'p.author_id = ?',
      "p.visibility IN ('public', 'unlisted', 'followers')",
      ...options.commonConditions,
      ...options.cursorConditions,
    ];
    const followedConditions = [
      'uf.follower_id = ?',
      'uf.following_id != ?',
      "COALESCE(p.visibility, '') IN ('public', 'unlisted', 'followers')",
      ...options.commonConditions,
      ...options.cursorConditions,
    ];
    return {
      sql: `SELECT COUNT(*) AS count
FROM (
  SELECT id
  FROM (
    SELECT p.id
    FROM posts p
    WHERE ${selfConditions.join(' AND ')}
    ORDER BY p.created_at ASC, p.id ASC
    LIMIT ?
  )
  UNION ALL
  SELECT id
  FROM (
    SELECT p.id
    FROM posts p
    CROSS JOIN user_follows uf ON uf.following_id = p.author_id
    WHERE ${followedConditions.join(' AND ')}
    ORDER BY p.created_at ASC, p.id ASC
    LIMIT ?
  )
  LIMIT ?
)`,
      params: [
        options.viewerId,
        ...options.commonParams,
        ...options.cursorParams,
        scanLimit,
        options.viewerId,
        options.viewerId,
        ...options.commonParams,
        ...options.cursorParams,
        scanLimit,
        scanLimit,
      ],
    };
  }

  const latestConditions = [
    "p.visibility = 'public'",
    'p.parent_post_id IS NULL',
    ...(!options.viewerId ? [GUEST_VISIBLE_JOINED_USER_CLAUSE] : []),
    ...options.commonConditions,
    ...options.cursorConditions,
  ];
  const fromClause = !options.viewerId
    ? 'FROM posts p JOIN users u ON u.id = p.author_id'
    : 'FROM posts p';

  return {
    sql: `SELECT COUNT(*) AS count
FROM (
  SELECT p.id
  ${fromClause}
  WHERE ${latestConditions.join(' AND ')}
  ORDER BY p.created_at ASC, p.id ASC
  LIMIT ?
)`,
    params: [...options.commonParams, ...options.cursorParams, scanLimit],
  };
}

function comparePostCreatedAtAndId(a: PostRow, b: PostRow): number {
  if (a.created_at < b.created_at) return -1;
  if (a.created_at > b.created_at) return 1;
  if (a.id < b.id) return -1;
  if (a.id > b.id) return 1;
  return 0;
}

function mergeSortedPostRows(
  branchA: PostRow[],
  branchB: PostRow[],
  order: 'asc' | 'desc',
  limit: number,
): PostRow[] {
  if (branchA.length === 0) return branchB.slice(0, limit);
  if (branchB.length === 0) return branchA.slice(0, limit);
  const directionMultiplier = order === 'asc' ? 1 : -1;
  const merged: PostRow[] = [];
  let i = 0;
  let j = 0;
  while (merged.length < limit && i < branchA.length && j < branchB.length) {
    const cmp =
      comparePostCreatedAtAndId(branchA[i], branchB[j]) * directionMultiplier;
    if (cmp <= 0) {
      merged.push(branchA[i]);
      i += 1;
    } else {
      merged.push(branchB[j]);
      j += 1;
    }
  }
  while (merged.length < limit && i < branchA.length) {
    merged.push(branchA[i]);
    i += 1;
  }
  while (merged.length < limit && j < branchB.length) {
    merged.push(branchB[j]);
    j += 1;
  }
  return merged;
}

postRoutes.get('/new-count', async (c) => {
  const sort = c.req.query('sort') || 'latest';
  const listId = (c.req.query('listId') || '').trim();
  const tagRaw = c.req.query('tag') || '';
  const langRaw = c.req.query('lang') || '';
  const afterAtRaw = (c.req.query('afterAt') || '').trim();
  const afterIdRaw = (c.req.query('afterId') || '').trim();

  if (sort !== 'latest' && sort !== 'following') {
    return c.json({ error: '排序参数无效' }, 400);
  }

  if (afterAtRaw) {
    if (afterAtRaw.length > 64 || Number.isNaN(Date.parse(afterAtRaw))) {
      return c.json({ error: 'afterAt 参数无效' }, 400);
    }
  }
  if (afterIdRaw && afterIdRaw.length > 128) {
    return c.json({ error: 'afterId 参数无效' }, 400);
  }

  const parsedSearch = parsePostSearchQuery({
    q: '',
    tag: tagRaw,
    author: '',
    since: '',
    until: '',
    lang: langRaw,
  });
  if (!parsedSearch.ok) {
    return c.json({ error: parsedSearch.error }, 400);
  }

  const hasAnySessionCookie = Boolean(
    getCookie(c, USER_SESSION_COOKIE) ||
      getCookie(c, USER_SESSION_VAULT_COOKIE),
  );
  const canUsePublicHeadCache =
    !hasAnySessionCookie &&
    !listId &&
    sort === 'latest' &&
    !parsedSearch.explicitTag &&
    !parsedSearch.hasFilters;

  if (canUsePublicHeadCache) {
    return withPublicApiCache(
      c,
      {
        prefix: 'posts',
        routePath: '/api/posts/new-count',
        queryParams: { mode: 'public-head-v1' },
        ttlSeconds: PUBLIC_FEED_CACHE_TTL_SECONDS,
        swrSeconds: PUBLIC_FEED_CACHE_SWR_SECONDS,
        cacheControl: PUBLIC_FEED_CACHE_CONTROL,
        vary: 'Cookie',
      },
      async () => {
        const headRes = await c.env.DB.prepare(
          `SELECT p.id, p.created_at
           FROM posts p
           JOIN users u ON u.id = p.author_id
           WHERE p.visibility = 'public'
             AND p.parent_post_id IS NULL
             AND COALESCE(u.hide_from_logged_out, 0) = 0
           ORDER BY p.created_at DESC, p.id DESC
           LIMIT ?`,
        )
          .bind(NEW_POSTS_CHECK_LIMIT)
          .all<{ id: string; created_at: string }>();

        const items = (headRes.results ?? []).map((row) => ({
          id: row.id,
          createdAt: row.created_at,
        }));
        const latest = items[0] ?? null;

        c.header('Vary', 'Cookie');
        c.header('Cache-Control', PUBLIC_FEED_CACHE_CONTROL);
        return c.json({
          mode: 'public-head' as const,
          items,
          latestPostId: latest?.id ?? null,
          latestAt: latest?.createdAt ?? null,
        });
      },
    );
  }

  const afterAt = afterAtRaw || null;
  const afterId = afterAt && afterIdRaw ? afterIdRaw : null;
  const nowIso = new Date().toISOString();
  const {
    user,
    hasActiveHideMutedWords: viewerHasActiveHideMutedWords,
    hasExclusiveLists: viewerHasExclusiveLists,
    moderationListGate,
    listRow,
  } = hasAnySessionCookie || listId
    ? await getSessionUserForFeed(c, nowIso, listId ? { listId } : undefined)
    : {
        user: null,
        hasActiveHideMutedWords: false,
        hasExclusiveLists: false,
        moderationListGate: { ...DISABLED_MODERATION_LIST_GATE },
        listRow: null,
      };

  if (!listId && sort === 'following' && !user) {
    return c.json({ error: '请先登录后再查看我的关注动态' }, 401);
  }

  if (listId) {
    const listAuthError = await authorizeCustomListAccess(c, user, listRow);
    if (listAuthError) {
      return listAuthError;
    }
  }

  const tag = parsedSearch.explicitTag;
  const isUnfilteredHomeTimeline =
    !listId &&
    !parsedSearch.explicitTag &&
    !parsedSearch.hasFilters &&
    !parsedSearch.ignorePreferredLanguages;
  const activePreferredLanguages =
    user &&
    isUnfilteredHomeTimeline &&
    parsedSearch.languages.length === 0 &&
    (user.preferredLanguages?.length ?? 0) > 0
      ? user.preferredLanguages
      : null;

  const viewerSafety = user
    ? buildAuthorVisibilityFilter(
        'p.author_id',
        user.id,
        nowIso,
        moderationListGate,
      )
    : null;
  const viewerHiddenPosts = user
    ? buildHiddenPostFilter('p.id', user.id)
    : null;
  const mutedWordsContext =
    listId || sort === 'following' ? 'home' : 'discover';
  const viewerMutedWords =
    user && viewerHasActiveHideMutedWords
      ? buildPostMutedWordsFilter('p', user.id, nowIso, mutedWordsContext)
      : null;

  type NewPostSummaryRow = { post_id: string; event_at: string };
  let rows: NewPostSummaryRow[] = [];

  if (listId) {
    const {
      listRepliesFilterClause,
      listRepliesFilterParams,
      listPostVisibilityClause,
      listPostVisibilityParams,
      listRepostPrivacyClause,
      listRepostPrivacyParams,
      reposterSafety,
    } = buildListFeedFilterClauses({
      listId,
      user,
      listRow,
      nowIso,
      moderationListGate,
    });

    const commonClauses: string[] = [];
    const commonParams: (string | number)[] = [];
    appendPostSearchConditions(commonClauses, commonParams, {
      parsedSearch,
      preferredLanguages: activePreferredLanguages,
      resolvedAuthorIds: null,
      currentUserId: user?.id ?? null,
      explicitTagMode: 'exists',
    });
    if (viewerSafety) {
      commonClauses.push(...viewerSafety.clauses);
      commonParams.push(...viewerSafety.params);
    }
    if (viewerHiddenPosts) {
      commonClauses.push(...viewerHiddenPosts.clauses);
      commonParams.push(...viewerHiddenPosts.params);
    }
    if (viewerMutedWords) {
      commonClauses.push(...viewerMutedWords.clauses);
      commonParams.push(...viewerMutedWords.params);
    }

    const postAfter = buildAfterCursorClause(
      'p.created_at',
      'p.id',
      afterAt,
      afterId,
    );
    const repostAfter = buildAfterCursorClause(
      'pr.created_at',
      'pr.post_id',
      afterAt,
      afterId,
    );

    const postBranchClauses = [
      'ulm.list_id = ?',
      listPostVisibilityClause,
      listRepliesFilterClause,
      ...postAfter.clauses,
      ...commonClauses,
    ];
    const postBranchParams: (string | number)[] = [
      listId,
      ...listPostVisibilityParams,
      ...listRepliesFilterParams,
      ...postAfter.params,
      ...commonParams,
      NEW_POSTS_CHECK_FETCH_LIMIT,
    ];

    const repostBranchClauses = [
      'ulm.list_id = ?',
      'p.parent_post_id IS NULL',
      "p.visibility IN ('public', 'unlisted')",
      listRepostPrivacyClause,
      ...reposterSafety.clauses,
      ...repostAfter.clauses,
      ...commonClauses,
    ];
    const repostBranchParams: (string | number)[] = [
      listId,
      ...listRepostPrivacyParams,
      ...reposterSafety.params,
      ...repostAfter.params,
      ...commonParams,
      NEW_POSTS_CHECK_FETCH_LIMIT,
    ];

    const sql = `WITH list_events AS (
      SELECT post_id, event_at, branch_type
      FROM (
        SELECT p.id AS post_id, p.created_at AS event_at, 0 AS branch_type
        FROM user_list_members ulm
        CROSS JOIN posts p ON p.author_id = ulm.member_user_id
        WHERE ${postBranchClauses.join(' AND ')}
        ORDER BY p.created_at DESC, p.id DESC
        LIMIT ?
      )
      UNION ALL
      SELECT post_id, event_at, branch_type
      FROM (
        SELECT pr.post_id AS post_id, pr.created_at AS event_at, 1 AS branch_type
        FROM user_list_members ulm
        JOIN post_reposts pr ON pr.user_id = ulm.member_user_id
        JOIN posts p ON p.id = pr.post_id
        WHERE ${repostBranchClauses.join(' AND ')}
        ORDER BY pr.created_at DESC, pr.post_id DESC
        LIMIT ?
      )
    ),
    deduped_events AS (
      SELECT post_id, MAX(event_at) AS event_at
      FROM list_events
      GROUP BY post_id
    )
    SELECT post_id, event_at
    FROM deduped_events
    ORDER BY event_at DESC, post_id DESC
    LIMIT ?`;

    const res = await c.env.DB.prepare(sql)
      .bind(
        ...postBranchParams,
        ...repostBranchParams,
        NEW_POSTS_CHECK_FETCH_LIMIT,
      )
      .all<NewPostSummaryRow>();
    rows = res.results ?? [];
  } else if (sort === 'following' && user) {
    const followingHideReposts = Boolean(user.followingHideReposts);
    const followingHideReplies = Boolean(user.followingHideReplies);
    const followingHideQuotes = Boolean(user.followingHideQuotes);
    const exclusiveListExclusionClause = `NOT EXISTS (
      SELECT 1
      FROM user_lists ul_ex
      JOIN user_list_members ulm_ex
        ON ulm_ex.list_id = ul_ex.id
      WHERE ul_ex.owner_id = ?
        AND ul_ex.is_exclusive = 1
        AND ulm_ex.member_user_id = uf.following_id
    )`;

    const commonClauses: string[] = [];
    const commonParams: (string | number)[] = [];
    appendPostSearchConditions(commonClauses, commonParams, {
      parsedSearch,
      preferredLanguages: activePreferredLanguages,
      resolvedAuthorIds: null,
      currentUserId: user.id,
      explicitTagMode: 'exists',
    });
    if (viewerSafety) {
      commonClauses.push(...viewerSafety.clauses);
      commonParams.push(...viewerSafety.params);
    }
    if (viewerHiddenPosts) {
      commonClauses.push(...viewerHiddenPosts.clauses);
      commonParams.push(...viewerHiddenPosts.params);
    }
    if (viewerMutedWords) {
      commonClauses.push(...viewerMutedWords.clauses);
      commonParams.push(...viewerMutedWords.params);
    }
    if (followingHideReplies) {
      commonClauses.push('p.parent_post_id IS NULL');
    }
    if (followingHideQuotes) {
      commonClauses.push('p.quoted_post_id IS NULL');
    }

    const postAfter = buildAfterCursorClause(
      'p.created_at',
      'p.id',
      afterAt,
      afterId,
    );
    const postsWhereClauses = [
      'uf.follower_id = ?',
      ...(viewerHasExclusiveLists ? [exclusiveListExclusionClause] : []),
      ...postAfter.clauses,
      ...commonClauses,
    ];
    const branches: string[] = [
      `SELECT post_id, event_at
       FROM (
         SELECT p.id AS post_id, p.created_at AS event_at
         FROM user_follows uf
         CROSS JOIN posts p ON p.author_id = uf.following_id
         WHERE ${postsWhereClauses.join(' AND ')}
         ORDER BY p.created_at DESC, p.id DESC
         LIMIT ?
       )`,
    ];
    const bindings: (string | number)[] = [
      user.id,
      ...(viewerHasExclusiveLists ? [user.id] : []),
      ...postAfter.params,
      ...commonParams,
      NEW_POSTS_CHECK_FETCH_LIMIT,
    ];

    if (!followingHideReposts) {
      const repostAfter = buildAfterCursorClause(
        'pr.created_at',
        'pr.post_id',
        afterAt,
        afterId,
      );
      const repostsWhereClauses = [
        'uf.follower_id = ?',
        'uf.hide_reposts = 0',
        "p.visibility IN ('public', 'unlisted')",
        ...(viewerHasExclusiveLists ? [exclusiveListExclusionClause] : []),
        ...repostAfter.clauses,
        ...commonClauses,
      ];
      branches.push(
        `SELECT post_id, event_at
         FROM (
           SELECT pr.post_id AS post_id, pr.created_at AS event_at
           FROM user_follows uf
           JOIN post_reposts pr ON pr.user_id = uf.following_id
           JOIN posts p ON p.id = pr.post_id
           WHERE ${repostsWhereClauses.join(' AND ')}
           ORDER BY pr.created_at DESC, pr.post_id DESC
           LIMIT ?
         )`,
      );
      bindings.push(
        user.id,
        ...(viewerHasExclusiveLists ? [user.id] : []),
        ...repostAfter.params,
        ...commonParams,
        NEW_POSTS_CHECK_FETCH_LIMIT,
      );
    }

    const topicAfter = buildAfterCursorClause(
      'pt.post_created_at',
      'pt.post_id',
      afterAt,
      afterId,
    );
    const topicsWhereClauses = [
      'uft.user_id = ?',
      "p.visibility = 'public'",
      ...(commonClauses.includes('p.parent_post_id IS NULL')
        ? []
        : ['p.parent_post_id IS NULL']),
      "u_t.status = 'active'",
      ...topicAfter.clauses,
      ...commonClauses,
    ];
    branches.push(
      `SELECT post_id, event_at
       FROM (
         SELECT pt.post_id AS post_id, pt.post_created_at AS event_at
         FROM user_followed_tags uft
         CROSS JOIN post_tags pt ON pt.tag = uft.tag
         CROSS JOIN posts p ON p.id = pt.post_id
         CROSS JOIN users u_t ON u_t.id = p.author_id
         WHERE ${topicsWhereClauses.join(' AND ')}
         ORDER BY pt.post_created_at DESC, pt.post_id DESC
         LIMIT ?
       )`,
    );
    bindings.push(
      user.id,
      ...topicAfter.params,
      ...commonParams,
      NEW_POSTS_CHECK_FETCH_LIMIT,
    );

    const sql = `WITH following_events AS (
      ${branches.join('\n      UNION ALL\n      ')}
    ),
    deduped_events AS (
      SELECT post_id, MAX(event_at) AS event_at
      FROM following_events
      GROUP BY post_id
    )
    SELECT post_id, event_at
    FROM deduped_events
    ORDER BY event_at DESC, post_id DESC
    LIMIT ?`;

    const res = await c.env.DB.prepare(sql)
      .bind(...bindings, NEW_POSTS_CHECK_FETCH_LIMIT)
      .all<NewPostSummaryRow>();
    rows = res.results ?? [];
  } else {
    const conditions: string[] = [
      "p.visibility = 'public'",
      'p.parent_post_id IS NULL',
    ];
    if (!user) {
      conditions.push(GUEST_VISIBLE_POST_AUTHOR_CLAUSE);
    }
    const params: (string | number)[] = [];

    appendPostSearchConditions(conditions, params, {
      parsedSearch,
      preferredLanguages: activePreferredLanguages,
      resolvedAuthorIds: null,
      currentUserId: user?.id ?? null,
      explicitTagMode: 'join-alias',
    });

    if (viewerSafety) {
      conditions.push(...viewerSafety.clauses);
      params.push(...viewerSafety.params);
    }
    if (viewerHiddenPosts) {
      conditions.push(...viewerHiddenPosts.clauses);
      params.push(...viewerHiddenPosts.params);
    }
    if (viewerMutedWords) {
      conditions.push(...viewerMutedWords.clauses);
      params.push(...viewerMutedWords.params);
    }

    const afterCursor = tag
      ? buildAfterCursorClause(
          'pt.post_created_at',
          'pt.post_id',
          afterAt,
          afterId,
        )
      : buildAfterCursorClause('p.created_at', 'p.id', afterAt, afterId);
    conditions.push(...afterCursor.clauses);
    params.push(...afterCursor.params);

    const fromSql = tag
      ? 'FROM post_tags pt JOIN posts p ON p.id = pt.post_id'
      : 'FROM posts p';
    const tsCol = tag ? 'pt.post_created_at' : 'p.created_at';
    const idCol = tag ? 'pt.post_id' : 'p.id';

    const sql = `SELECT ${idCol} AS post_id, ${tsCol} AS event_at
      ${fromSql}
      WHERE ${conditions.join(' AND ')}
      ORDER BY ${tsCol} DESC, ${idCol} DESC
      LIMIT ?`;

    const res = await c.env.DB.prepare(sql)
      .bind(...params, NEW_POSTS_CHECK_FETCH_LIMIT)
      .all<NewPostSummaryRow>();
    rows = res.results ?? [];
  }

  const hasMore = rows.length > NEW_POSTS_CHECK_LIMIT;
  const count = hasMore ? NEW_POSTS_CHECK_LIMIT : rows.length;
  const latest = rows[0] ?? null;

  c.header('Vary', 'Cookie');
  c.header('Cache-Control', PRIVATE_FEED_CACHE_CONTROL);
  return c.json({
    mode: 'count' as const,
    count,
    hasMore,
    latestPostId: latest?.post_id ?? null,
    latestAt: latest?.event_at ?? null,
  });
});

postRoutes.get('/anchor-context', async (c) => {
  const anchorIdRaw = (c.req.query('anchorId') || '').trim();
  const anchorAtRaw = (c.req.query('anchorAt') || '').trim();
  const sort = c.req.query('sort') || 'latest';
  const beforeRaw = c.req.query('before');
  const afterRaw = c.req.query('after');
  const directionRaw = (c.req.query('direction') || 'around').trim();
  const cursorIdRaw = (c.req.query('cursorId') || '').trim();
  const cursorAtRaw = (c.req.query('cursorAt') || '').trim();
  const limitRaw = c.req.query('limit');

  if (sort !== 'latest' && sort !== 'following') {
    return c.json({ error: '排序参数无效' }, 400);
  }
  if (
    directionRaw !== 'around' &&
    directionRaw !== 'newer' &&
    directionRaw !== 'older'
  ) {
    return c.json({ error: '分页方向参数无效' }, 400);
  }
  const direction = directionRaw;

  let cursorAtIso: string | null = null;
  let directionalLimit = 20;
  let anchorAtIso: string | null = null;
  let before = 5;
  let after = 14;

  if (direction === 'newer' || direction === 'older') {
    if (!cursorAtRaw) {
      return c.json({ error: '方向分页需提供 cursorAt 参数' }, 400);
    }
    const parsedCursorMs = Date.parse(cursorAtRaw);
    if (cursorAtRaw.length > 64 || Number.isNaN(parsedCursorMs)) {
      return c.json({ error: 'cursorAt 参数无效' }, 400);
    }
    cursorAtIso = new Date(parsedCursorMs).toISOString();
    if (cursorIdRaw.length > 128) {
      return c.json({ error: 'cursorId 参数无效' }, 400);
    }
    directionalLimit = limitRaw !== undefined ? Number(limitRaw) : 20;
    if (
      !Number.isInteger(directionalLimit) ||
      directionalLimit < 1 ||
      directionalLimit > 30
    ) {
      return c.json({ error: '分页数量参数无效' }, 400);
    }
  } else {
    if (!anchorIdRaw && !anchorAtRaw) {
      return c.json({ error: '请提供 anchorId 或 anchorAt 参数' }, 400);
    }
    if (anchorIdRaw.length > 128) {
      return c.json({ error: 'anchorId 参数无效' }, 400);
    }
    if (anchorAtRaw) {
      const parsedMs = Date.parse(anchorAtRaw);
      if (anchorAtRaw.length > 64 || Number.isNaN(parsedMs)) {
        return c.json({ error: 'anchorAt 参数无效' }, 400);
      }
      anchorAtIso = new Date(parsedMs).toISOString();
    }

    before = beforeRaw !== undefined ? Number(beforeRaw) : 5;
    after = afterRaw !== undefined ? Number(afterRaw) : 14;
    if (
      !Number.isInteger(before) ||
      before < 0 ||
      before > 20 ||
      !Number.isInteger(after) ||
      after < 0 ||
      after > 30
    ) {
      return c.json({ error: '上下文窗口参数无效' }, 400);
    }
  }

  const nowIso = new Date().toISOString();
  const hasAnySessionCookie = Boolean(
    getCookie(c, USER_SESSION_COOKIE) ||
      getCookie(c, USER_SESSION_VAULT_COOKIE),
  );
  const {
    user,
    hasActiveHideMutedWords: viewerHasActiveHideMutedWords,
    hasActiveWarnMutedWords: viewerHasActiveWarnMutedWords,
    moderationListGate,
  } = hasAnySessionCookie
    ? await getSessionUserForFeed(c, nowIso)
    : {
        user: null,
        hasActiveHideMutedWords: false,
        hasActiveWarnMutedWords: false,
        moderationListGate: { ...DISABLED_MODERATION_LIST_GATE },
      };

  if (sort === 'following' && !user) {
    return c.json({ error: '请先登录后再查看我的关注动态' }, 401);
  }

  const commonConditions: string[] = [];
  const commonParams: (string | number)[] = [];
  const mutedWordsContext = sort === 'following' ? 'home' : 'discover';

  if (sort === 'following' && user && user.followingHideReplies) {
    commonConditions.push('p.parent_post_id IS NULL');
  }

  const activePreferredLanguages =
    user && (user.preferredLanguages?.length ?? 0) > 0
      ? user.preferredLanguages
      : null;
  const preferredLanguageClause = buildPreferredLanguagesClause(
    activePreferredLanguages,
  );
  if (preferredLanguageClause) {
    commonConditions.push(preferredLanguageClause.clause);
    commonParams.push(...preferredLanguageClause.params);
  }

  if (user) {
    const viewerSafety = buildAuthorVisibilityFilter(
      'p.author_id',
      user.id,
      nowIso,
      moderationListGate,
    );
    commonConditions.push(...viewerSafety.clauses);
    commonParams.push(...viewerSafety.params);

    const viewerHiddenPosts = buildHiddenPostFilter('p.id', user.id);
    commonConditions.push(...viewerHiddenPosts.clauses);
    commonParams.push(...viewerHiddenPosts.params);

    if (viewerHasActiveHideMutedWords) {
      const viewerMutedWords = buildPostMutedWordsFilter(
        'p',
        user.id,
        nowIso,
        mutedWordsContext,
      );
      commonConditions.push(...viewerMutedWords.clauses);
      commonParams.push(...viewerMutedWords.params);
    }
  }

  const mergeBatchSelectResults = (
    batchResults: D1Result<unknown>[],
    startIdx: number,
    branchCount: number,
    order: 'asc' | 'desc',
    limitCount: number,
  ): PostRow[] => {
    if (startIdx < 0 || branchCount <= 0) return [];
    const first = (batchResults[startIdx]?.results ?? []) as PostRow[];
    if (branchCount === 1) return first;
    const second = (batchResults[startIdx + 1]?.results ?? []) as PostRow[];
    return mergeSortedPostRows(first, second, order, limitCount);
  };

  const runPostSelect = async (
    extraConditions: string[],
    extraParams: (string | number)[],
    order: 'asc' | 'desc',
    limitCount: number,
  ): Promise<PostRow[]> => {
    const specs = buildAnchorContextSelectSpecs({
      sort,
      viewerId: user?.id ?? null,
      commonConditions,
      commonParams,
      extraConditions,
      extraParams,
      order,
      limit: limitCount,
    });
    if (specs.length === 1) {
      const res = await c.env.DB.prepare(specs[0].sql)
        .bind(...specs[0].params)
        .all<PostRow>();
      return res.results ?? [];
    }
    const batchResults = await c.env.DB.batch(
      specs.map((spec) => c.env.DB.prepare(spec.sql).bind(...spec.params)),
    );
    return mergeBatchSelectResults(
      batchResults,
      0,
      specs.length,
      order,
      limitCount,
    );
  };

  if (direction === 'newer' && cursorAtIso) {
    const newerCursor = buildAfterCursorClause(
      'p.created_at',
      'p.id',
      cursorAtIso,
      cursorIdRaw || null,
    );
    const newerSelectSpecs = buildAnchorContextSelectSpecs({
      sort,
      viewerId: user?.id ?? null,
      commonConditions,
      commonParams,
      extraConditions: newerCursor.clauses,
      extraParams: newerCursor.params,
      order: 'asc',
      limit: directionalLimit + 1,
    });
    const newerCountSpec = buildAnchorContextNewerCountSpec({
      sort,
      viewerId: user?.id ?? null,
      commonConditions,
      commonParams,
      cursorConditions: newerCursor.clauses,
      cursorParams: newerCursor.params,
    });
    const batchResults = await c.env.DB.batch([
      ...newerSelectSpecs.map((spec) =>
        c.env.DB.prepare(spec.sql).bind(...spec.params),
      ),
      c.env.DB.prepare(newerCountSpec.sql).bind(...newerCountSpec.params),
    ]);

    const rawNewer = mergeBatchSelectResults(
      batchResults,
      0,
      newerSelectSpecs.length,
      'asc',
      directionalLimit + 1,
    );
    const hasMoreNewer = rawNewer.length > directionalLimit;
    const newerRowsDesc = (
      hasMoreNewer ? rawNewer.slice(0, directionalLimit) : rawNewer
    ).reverse();
    const totalAboveCursorRow = batchResults[newerSelectSpecs.length]
      ?.results?.[0] as { count: number } | undefined;
    const scannedAboveCursor = Number(
      totalAboveCursorRow?.count ?? newerRowsDesc.length,
    );
    const newerCountCapped =
      scannedAboveCursor > ANCHOR_CONTEXT_NEWER_COUNT_CAP;
    const boundedTotalAboveCursor = newerCountCapped
      ? ANCHOR_CONTEXT_NEWER_COUNT_CAP
      : scannedAboveCursor;
    const remainingNewerCount = Math.max(
      0,
      boundedTotalAboveCursor - newerRowsDesc.length,
    );
    const posts = await hydratePosts(c.env.DB, newerRowsDesc, user?.id, {
      mode: 'list',
      nowIso,
      viewerHasActiveHideMutedWords,
      viewerHasActiveWarnMutedWords,
      mutedWordsContext,
      moderationListGate,
    });
    c.header('Vary', 'Cookie');
    c.header('Cache-Control', PRIVATE_FEED_CACHE_CONTROL);
    return c.json({
      posts,
      anchorId: anchorIdRaw || null,
      anchorFound: false,
      fallbackByTimestamp: false,
      resolvedAnchorId: null,
      hasNewer: hasMoreNewer || remainingNewerCount > 0 || newerCountCapped,
      hasOlder: true,
      newerCount: remainingNewerCount,
      remainingNewerCount,
      newerCountCapped,
    });
  }

  if (direction === 'older' && cursorAtIso) {
    const olderCursor = buildBeforeCursorClause(
      'p.created_at',
      'p.id',
      cursorAtIso,
      cursorIdRaw || null,
    );
    const rawOlder = await runPostSelect(
      olderCursor.clauses,
      olderCursor.params,
      'desc',
      directionalLimit + 1,
    );
    const hasMoreOlder = rawOlder.length > directionalLimit;
    const olderRows = hasMoreOlder
      ? rawOlder.slice(0, directionalLimit)
      : rawOlder;
    const posts = await hydratePosts(c.env.DB, olderRows, user?.id, {
      mode: 'list',
      nowIso,
      viewerHasActiveHideMutedWords,
      viewerHasActiveWarnMutedWords,
      mutedWordsContext,
      moderationListGate,
    });
    c.header('Vary', 'Cookie');
    c.header('Cache-Control', PRIVATE_FEED_CACHE_CONTROL);
    return c.json({
      posts,
      anchorId: anchorIdRaw || null,
      anchorFound: false,
      fallbackByTimestamp: false,
      resolvedAnchorId: null,
      hasNewer: false,
      hasOlder: hasMoreOlder,
      newerCount: 0,
      remainingNewerCount: 0,
      newerCountCapped: false,
    });
  }

  let anchorRow: PostRow | null = null;
  let anchorFound = false;
  let fallbackByTimestamp = false;

  if (anchorIdRaw) {
    const exactRows = await runPostSelect(
      ['p.id = ?'],
      [anchorIdRaw],
      'desc',
      1,
    );
    if (exactRows[0]) {
      anchorRow = exactRows[0];
      anchorFound = true;
    }
  }

  if (!anchorRow && anchorAtIso) {
    const atOrBeforeRows = await runPostSelect(
      ['p.created_at <= ?'],
      [anchorAtIso],
      'desc',
      1,
    );
    if (atOrBeforeRows[0]) {
      anchorRow = atOrBeforeRows[0];
      fallbackByTimestamp = true;
    }
  }

  if (!anchorRow) {
    const topRows = await runPostSelect(
      [],
      [],
      'desc',
      Math.max(1, before + after + 1),
    );
    const hydratedTop = await hydratePosts(c.env.DB, topRows, user?.id, {
      mode: 'list',
      nowIso,
      viewerHasActiveHideMutedWords,
      viewerHasActiveWarnMutedWords,
      mutedWordsContext,
      moderationListGate,
    });
    c.header('Vary', 'Cookie');
    c.header('Cache-Control', PRIVATE_FEED_CACHE_CONTROL);
    return c.json({
      posts: hydratedTop,
      anchorId: anchorIdRaw || null,
      anchorFound: false,
      fallbackByTimestamp: false,
      resolvedAnchorId: null,
      hasNewer: false,
      hasOlder: false,
      newerCount: 0,
      newerCountCapped: false,
    });
  }

  const pivotAt = anchorRow.created_at;
  const pivotId = anchorRow.id;

  const newerCursor = buildAfterCursorClause(
    'p.created_at',
    'p.id',
    pivotAt,
    pivotId,
  );
  const olderCursor = buildBeforeCursorClause(
    'p.created_at',
    'p.id',
    pivotAt,
    pivotId,
  );

  const batchStmts: D1PreparedStatement[] = [];
  let newerIdx = -1;
  let newerBranchCount = 0;
  let olderIdx = -1;
  let olderBranchCount = 0;

  if (before > 0) {
    const newerSpecs = buildAnchorContextSelectSpecs({
      sort,
      viewerId: user?.id ?? null,
      commonConditions,
      commonParams,
      extraConditions: newerCursor.clauses,
      extraParams: newerCursor.params,
      order: 'asc',
      limit: before + 1,
    });
    newerIdx = batchStmts.length;
    newerBranchCount = newerSpecs.length;
    for (const spec of newerSpecs) {
      batchStmts.push(c.env.DB.prepare(spec.sql).bind(...spec.params));
    }
  }

  if (after > 0) {
    const olderSpecs = buildAnchorContextSelectSpecs({
      sort,
      viewerId: user?.id ?? null,
      commonConditions,
      commonParams,
      extraConditions: olderCursor.clauses,
      extraParams: olderCursor.params,
      order: 'desc',
      limit: after + 1,
    });
    olderIdx = batchStmts.length;
    olderBranchCount = olderSpecs.length;
    for (const spec of olderSpecs) {
      batchStmts.push(c.env.DB.prepare(spec.sql).bind(...spec.params));
    }
  }

  const newerCountIdx = batchStmts.length;
  const newerCountSpec = buildAnchorContextNewerCountSpec({
    sort,
    viewerId: user?.id ?? null,
    commonConditions,
    commonParams,
    cursorConditions: newerCursor.clauses,
    cursorParams: newerCursor.params,
  });
  batchStmts.push(
    c.env.DB.prepare(newerCountSpec.sql).bind(...newerCountSpec.params),
  );

  const batchResults = await c.env.DB.batch(batchStmts);

  const rawNewer = mergeBatchSelectResults(
    batchResults,
    newerIdx,
    newerBranchCount,
    'asc',
    before + 1,
  );
  const hasNewer = rawNewer.length > before;
  const newerRowsDesc = (
    hasNewer ? rawNewer.slice(0, before) : rawNewer
  ).reverse();

  const rawOlder = mergeBatchSelectResults(
    batchResults,
    olderIdx,
    olderBranchCount,
    'desc',
    after + 1,
  );
  const hasOlder = rawOlder.length > after;
  const olderRows = hasOlder ? rawOlder.slice(0, after) : rawOlder;

  const newerCountRow = batchResults[newerCountIdx]?.results?.[0] as
    | { count: number }
    | undefined;
  const scannedNewerCount = Number(
    newerCountRow?.count ?? newerRowsDesc.length,
  );
  const newerCountCapped = scannedNewerCount > ANCHOR_CONTEXT_NEWER_COUNT_CAP;
  const newerCount = newerCountCapped
    ? ANCHOR_CONTEXT_NEWER_COUNT_CAP
    : scannedNewerCount;
  const remainingNewerCount = Math.max(0, newerCount - newerRowsDesc.length);

  const combinedRows = [...newerRowsDesc, anchorRow, ...olderRows];
  const posts = await hydratePosts(c.env.DB, combinedRows, user?.id, {
    mode: 'list',
    nowIso,
    viewerHasActiveHideMutedWords,
    viewerHasActiveWarnMutedWords,
    mutedWordsContext,
    moderationListGate,
  });

  c.header('Vary', 'Cookie');
  c.header('Cache-Control', PRIVATE_FEED_CACHE_CONTROL);
  return c.json({
    posts,
    anchorId: anchorIdRaw || null,
    anchorFound,
    fallbackByTimestamp,
    resolvedAnchorId: anchorRow.id,
    hasNewer: hasNewer || remainingNewerCount > 0 || newerCountCapped,
    hasOlder,
    newerCount,
    remainingNewerCount,
    newerCountCapped,
  });
});

postRoutes.post('/', async (c) => {
  const user = await getSessionUser(c);
  if (!user) {
    return c.json({ error: '请先登录后再发布动态' }, 401);
  }

  const body = await c.req
    .json<{
      content?: unknown;
      imageUrl?: unknown;
      images?: unknown;
      tags?: unknown;
      contentWarning?: unknown;
      selfLabels?: unknown;
      isSensitive?: unknown;
      hideLinkPreview?: unknown;
      quotedPostId?: unknown;
      replyPolicy?: unknown;
      replyRules?: unknown;
      quotePolicy?: unknown;
      visibility?: unknown;
      language?: unknown;
      poll?: unknown;
    }>()
    .catch(() => null);
  if (!body || typeof body !== 'object') {
    return c.json({ error: '请求格式错误' }, 400);
  }

  const policiesResult = validatePostPolicies(body);
  if (!policiesResult.ok) {
    return c.json({ error: policiesResult.error }, policiesResult.status);
  }
  const { replyPolicy, replyRules, replyRulesJson, quotePolicy, visibility } =
    policiesResult.value;

  const listOwnershipResult = await validateReplyRuleListOwnership(
    c.env.DB,
    user.id,
    replyRules,
  );
  if (!listOwnershipResult.ok) {
    return c.json(
      { error: listOwnershipResult.error },
      listOwnershipResult.status,
    );
  }
  const hydratedReplyRules =
    replyRules !== null
      ? hydrateReplyRulesForViewer(replyRules, {
          postAuthorId: user.id,
          viewerId: user.id,
          listsById: listOwnershipResult.listsById,
        })
      : null;

  const contentResult = validatePostContentPayload(body);
  if (!contentResult.ok) {
    return c.json({ error: contentResult.error }, contentResult.status);
  }
  const {
    content,
    images,
    imageUrl,
    tags,
    contentWarning,
    selfLabels,
    isSensitive,
    hideLinkPreview,
    quotedPostId,
    poll: pollInput,
    language,
  } = contentResult.value;

  const mentionTokens = extractMentionTokens(content);
  const preflightResult = await runPostPublishPreflight(c.env.DB, {
    authorId: user.id,
    quotedPostId,
    visibility,
    mentionTokens,
  });
  if (!preflightResult.ok) {
    return c.json({ error: preflightResult.error }, preflightResult.status);
  }
  const { quotedPostRow, quotedPostSummary, mentions, authorIsOfficial } =
    preflightResult;
  const postId = crypto.randomUUID();
  const nowIso = new Date().toISOString();

  const officialFeedbackMention = findOfficialFeedbackMention(
    mentions,
    user.id,
  );

  let createdTicket: FeedbackTicketSummary | null = null;
  let createdPoll: PollSummary | null = null;
  let feedbackQueuePush: FeedbackQueuePushItem | null = null;

  const statements = [
    c.env.DB.prepare(
      `INSERT INTO posts (id, author_id, content, image_url, images_json, tags_json, content_warning, self_labels_json, is_sensitive, hide_link_preview, quoted_post_id, reply_policy, reply_rules_json, quote_policy, visibility, language, likes_count, comments_count, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, ?, ?)`,
    ).bind(
      postId,
      user.id,
      content,
      imageUrl,
      JSON.stringify(images),
      JSON.stringify(tags),
      contentWarning,
      JSON.stringify(selfLabels),
      isSensitive ? 1 : 0,
      hideLinkPreview ? 1 : 0,
      quotedPostId,
      replyPolicy,
      replyRulesJson,
      quotePolicy,
      visibility,
      language,
      nowIso,
      nowIso,
    ),
    c.env.DB.prepare(
      'UPDATE users SET posts_count = posts_count + 1 WHERE id = ?',
    ).bind(user.id),
    ...buildInsertPostTagsStatements(c.env.DB, postId, tags, nowIso, {
      visibility,
      authorId: user.id,
    }),
    ...mentions.map((m) =>
      c.env.DB.prepare(
        `INSERT OR IGNORE INTO post_mentions (post_id, mentioned_user_id, matched_text, created_at)
         VALUES (?, ?, ?, ?)`,
      ).bind(postId, m.userId, m.matchedText, nowIso),
    ),
    ...buildInsertPostLinksStatements(c.env.DB, postId, content),
  ];

  if (pollInput) {
    const builtPoll = buildCreatePollStatements(
      c.env.DB,
      postId,
      pollInput,
      nowIso,
    );
    createdPoll = builtPoll.summary;
    statements.push(...builtPoll.statements);
  }

  if (quotedPostId) {
    statements.push(
      ...buildQuoteMetricsAndHeatStatements(c.env.DB, quotedPostId, nowIso),
    );
  }

  if (officialFeedbackMention) {
    const builtFeedback = await buildOfficialFeedbackTicketStatements({
      db: c.env.DB,
      postId,
      authorId: user.id,
      authorNickname: user.nickname,
      officialUserId: officialFeedbackMention.userId,
      content,
      nowIso,
    });
    statements.push(...builtFeedback.statements);
    createdTicket = builtFeedback.ticket;
    feedbackQueuePush = builtFeedback.feedbackQueuePush;
  }

  await c.env.DB.batch(statements);
  invalidatePublicPostCountCache();

  await dispatchPostPublishSideEffects({
    env: c.env,
    authorId: user.id,
    notifications: [
      {
        postId,
        content,
        contentWarning,
        mentions,
        quotedAuthorId: quotedPostRow?.author_id ?? null,
      },
    ],
    feedbackQueuePushes: feedbackQueuePush ? [feedbackQueuePush] : [],
    backgroundContext: c,
    notificationLabel: 'post-create-notifications',
  });

  return c.json(
    {
      ok: true,
      post: {
        id: postId,
        content,
        imageUrl,
        images,
        tags,
        contentWarning,
        selfLabels,
        isSensitive,
        hideLinkPreview,
        mentions,
        feedbackTicket: createdTicket,
        poll: createdPoll,
        likesCount: 0,
        commentsCount: 0,
        viewsCount: 0,
        bookmarksCount: 0,
        sharesCount: 0,
        repostsCount: 0,
        quotesCount: 0,
        likedByMe: false,
        bookmarkedByMe: false,
        repostedByMe: false,
        isThreadMuted: false,
        quotedPost: quotedPostSummary,
        replyPolicy,
        ...(hydratedReplyRules !== null
          ? { replyRules: hydratedReplyRules }
          : {}),
        quotePolicy,
        visibility,
        language,
        canReply: true,
        replyDisabledReason: null,
        canQuote: true,
        quoteDisabledReason: null,
        threadRootId: null,
        parentPostId: null,
        threadPosition: 0,
        threadCount: 1,
        author: {
          id: user.id,
          nickname: user.nickname,
          avatarSeed: user.avatarSeed,
          avatarUrl: user.avatarUrl,
          isOfficial: authorIsOfficial,
        },
        createdAt: nowIso,
        updatedAt: nowIso,
        editedAt: null,
      },
    },
    201,
  );
});

const MIN_THREAD_POSTS = 2;
const MIN_THREAD_APPEND_POSTS = 1;
const MAX_THREAD_POSTS = 10;

type ValidatedThreadPostItem = {
  content: string;
  images: PostImageItem[];
  imageUrl: string;
  tags: string[];
  contentWarning: string;
  selfLabels: PostSelfLabel[];
  isSensitive: boolean;
  hideLinkPreview: boolean;
  quotedPostId: string | null;
  pollInput: SanitizedPollInput | null;
  language: PostLanguageCode | null;
  mentionTokens: string[];
};

type ValidateThreadPostItemsResult =
  | { ok: true; items: ValidatedThreadPostItem[] }
  | { ok: false; status: 400; error: string };

function validateThreadPostItems(
  rawPosts: unknown[],
  options: {
    fallbackLanguage: PostLanguageCode | null;
    allowQuoteOnFirst: boolean;
  },
): ValidateThreadPostItemsResult {
  const { fallbackLanguage, allowQuoteOnFirst } = options;
  const validatedItems: ValidatedThreadPostItem[] = [];
  for (let i = 0; i < rawPosts.length; i += 1) {
    const rawItem = rawPosts[i];
    if (!rawItem || typeof rawItem !== 'object' || Array.isArray(rawItem)) {
      return { ok: false, status: 400, error: `第 ${i + 1} 条动态格式无效` };
    }
    const item = rawItem as {
      content?: unknown;
      imageUrl?: unknown;
      images?: unknown;
      tags?: unknown;
      contentWarning?: unknown;
      selfLabels?: unknown;
      isSensitive?: unknown;
      hideLinkPreview?: unknown;
      quotedPostId?: unknown;
      poll?: unknown;
      language?: unknown;
    };

    const itemResult = validatePostContentPayload(
      {
        ...item,
        language:
          item.language !== undefined ? item.language : fallbackLanguage,
      },
      {
        itemNumber: i + 1,
        allowQuote: allowQuoteOnFirst && i === 0,
      },
    );
    if (!itemResult.ok) {
      return { ok: false, status: itemResult.status, error: itemResult.error };
    }

    const {
      content,
      images,
      imageUrl,
      tags,
      contentWarning,
      selfLabels,
      isSensitive,
      hideLinkPreview,
      quotedPostId,
      poll: pollInput,
      language,
    } = itemResult.value;
    const mentionTokens = extractMentionTokens(content);

    validatedItems.push({
      content,
      images,
      imageUrl,
      tags,
      contentWarning,
      selfLabels,
      isSensitive,
      hideLinkPreview,
      quotedPostId,
      pollInput,
      language,
      mentionTokens,
    });
  }

  return { ok: true, items: validatedItems };
}

type PublishThreadBatchResult =
  | {
      ok: true;
      threadRootId: string;
      posts: SerializedPost[];
    }
  | {
      ok: false;
      status: 403 | 404;
      error: string;
    };

async function publishThreadBatch(params: {
  c: Context<AppEnv>;
  user: AuthUser;
  validatedItems: ValidatedThreadPostItem[];
  replyPolicy: ReplyPolicy;
  replyRules?: ReplyRule[] | null;
  replyRulesJson?: string | null;
  replyRuleListsById?: ReadonlyMap<string, ReplyRuleListRecord>;
  quotePolicy: QuotePolicy;
  visibility: PostVisibility;
  rootId: string | null;
  initialParentPostId: string | null;
  baseThreadPosition: number;
  totalThreadCount: number;
  allowFirstQuote: boolean;
  needsRootBackfill: boolean;
  notificationLabel: string;
}): Promise<PublishThreadBatchResult> {
  const {
    c,
    user,
    validatedItems,
    replyPolicy,
    replyRules = null,
    replyRulesJson = null,
    replyRuleListsById,
    quotePolicy,
    visibility,
    rootId,
    initialParentPostId,
    baseThreadPosition,
    totalThreadCount,
    allowFirstQuote,
    needsRootBackfill,
    notificationLabel,
  } = params;

  const rootQuotedPostId = allowFirstQuote
    ? (validatedItems[0]?.quotedPostId ?? null)
    : null;
  const allMentionTokens = Array.from(
    new Set(validatedItems.flatMap((item) => item.mentionTokens)),
  );
  const preflightResult = await runPostPublishPreflight(c.env.DB, {
    authorId: user.id,
    quotedPostId: rootQuotedPostId,
    visibility,
    mentionTokens: allMentionTokens,
  });
  if (!preflightResult.ok) {
    return {
      ok: false,
      status: preflightResult.status,
      error: preflightResult.error,
    };
  }
  const {
    quotedPostRow,
    quotedPostSummary,
    mentions: allResolvedMentions,
    authorIsOfficial,
  } = preflightResult;
  const mentionByMatchedLower = new Map<string, ResolvedMention>();
  for (const m of allResolvedMentions) {
    mentionByMatchedLower.set(m.matchedText.toLowerCase(), m);
    mentionByMatchedLower.set(m.nickname.toLowerCase(), m);
  }

  const postIds = validatedItems.map(() => crypto.randomUUID());
  const effectiveRootId = rootId ?? postIds[0];
  const nowIso = new Date().toISOString();

  let cachedUserHash: string | null = null;
  const statements: D1PreparedStatement[] = [];
  const createdPosts: SerializedPost[] = [];
  const feedbackQueuePushes: FeedbackQueuePushItem[] = [];
  const notificationItems: PostPublishNotificationItem[] = [];

  if (needsRootBackfill) {
    statements.push(
      c.env.DB.prepare(
        'UPDATE posts SET thread_root_id = ? WHERE id = ? AND thread_root_id IS NULL',
      ).bind(effectiveRootId, effectiveRootId),
    );
  }

  for (let i = 0; i < validatedItems.length; i += 1) {
    const item = validatedItems[i];
    const postId = postIds[i];
    const parentPostId = i === 0 ? initialParentPostId : postIds[i - 1];
    const threadPosition = baseThreadPosition + i;
    const itemQuotedPostId =
      allowFirstQuote && i === 0 ? rootQuotedPostId : null;

    const seenMentionUserIds = new Set<string>();
    const itemMentions: ResolvedMention[] = [];
    for (const token of item.mentionTokens) {
      const resolved = mentionByMatchedLower.get(token.toLowerCase());
      if (resolved && !seenMentionUserIds.has(resolved.userId)) {
        seenMentionUserIds.add(resolved.userId);
        itemMentions.push({ ...resolved, matchedText: token });
      }
    }

    statements.push(
      c.env.DB.prepare(
        `INSERT INTO posts (id, author_id, content, image_url, images_json, tags_json, content_warning, self_labels_json, is_sensitive, hide_link_preview, quoted_post_id, reply_policy, reply_rules_json, quote_policy, visibility, language, thread_root_id, parent_post_id, thread_position, likes_count, comments_count, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, ?, ?)`,
      ).bind(
        postId,
        user.id,
        item.content,
        item.imageUrl,
        JSON.stringify(item.images),
        JSON.stringify(item.tags),
        item.contentWarning,
        JSON.stringify(item.selfLabels),
        item.isSensitive ? 1 : 0,
        item.hideLinkPreview ? 1 : 0,
        itemQuotedPostId,
        replyPolicy,
        replyRulesJson,
        quotePolicy,
        visibility,
        item.language,
        effectiveRootId,
        parentPostId,
        threadPosition,
        nowIso,
        nowIso,
      ),
      ...buildInsertPostTagsStatements(c.env.DB, postId, item.tags, nowIso, {
        visibility,
        authorId: user.id,
      }),
      ...itemMentions.map((m) =>
        c.env.DB.prepare(
          `INSERT OR IGNORE INTO post_mentions (post_id, mentioned_user_id, matched_text, created_at)
           VALUES (?, ?, ?, ?)`,
        ).bind(postId, m.userId, m.matchedText, nowIso),
      ),
      ...buildInsertPostLinksStatements(c.env.DB, postId, item.content),
    );

    let createdPoll: PollSummary | null = null;
    if (item.pollInput) {
      const builtPoll = buildCreatePollStatements(
        c.env.DB,
        postId,
        item.pollInput,
        nowIso,
      );
      createdPoll = builtPoll.summary;
      statements.push(...builtPoll.statements);
    }

    if (allowFirstQuote && i === 0 && rootQuotedPostId) {
      statements.push(
        ...buildQuoteMetricsAndHeatStatements(
          c.env.DB,
          rootQuotedPostId,
          nowIso,
        ),
      );
    }

    let createdTicket: FeedbackTicketSummary | null = null;
    const officialFeedbackMention = findOfficialFeedbackMention(
      itemMentions,
      user.id,
    );
    if (officialFeedbackMention) {
      const builtFeedback = await buildOfficialFeedbackTicketStatements({
        db: c.env.DB,
        postId,
        authorId: user.id,
        authorNickname: user.nickname,
        officialUserId: officialFeedbackMention.userId,
        content: item.content,
        nowIso,
        cachedUserHash,
      });
      cachedUserHash = builtFeedback.userHash;
      statements.push(...builtFeedback.statements);
      createdTicket = builtFeedback.ticket;
      feedbackQueuePushes.push(builtFeedback.feedbackQueuePush);
    }

    notificationItems.push({
      postId,
      content: item.content,
      contentWarning: item.contentWarning,
      selfLabels: item.selfLabels,
      mentions: itemMentions,
      quotedAuthorId:
        allowFirstQuote && i === 0 ? (quotedPostRow?.author_id ?? null) : null,
    });

    createdPosts.push({
      id: postId,
      content: item.content,
      imageUrl: item.imageUrl,
      images: item.images,
      tags: item.tags,
      contentWarning: item.contentWarning,
      selfLabels: item.selfLabels,
      isSensitive: item.isSensitive,
      hideLinkPreview: item.hideLinkPreview,
      mentions: itemMentions,
      feedbackTicket: createdTicket,
      ...(createdPoll ? { poll: createdPoll } : {}),
      likesCount: 0,
      commentsCount: 0,
      viewsCount: 0,
      bookmarksCount: 0,
      sharesCount: 0,
      repostsCount: 0,
      quotesCount: 0,
      likedByMe: false,
      bookmarkedByMe: false,
      repostedByMe: false,
      isThreadMuted: false,
      isPinned: false,
      quotedPost: allowFirstQuote && i === 0 ? quotedPostSummary : null,
      replyPolicy,
      ...(replyRules !== null
        ? {
            replyRules:
              hydrateReplyRulesForViewer(replyRules, {
                postAuthorId: user.id,
                viewerId: user.id,
                listsById: replyRuleListsById,
              }) ?? [],
          }
        : {}),
      quotePolicy,
      visibility,
      language: item.language,
      canReply: true,
      replyDisabledReason: null,
      canQuote: true,
      quoteDisabledReason: null,
      threadRootId: effectiveRootId,
      parentPostId,
      threadPosition,
      threadCount: totalThreadCount,
      author: {
        id: user.id,
        nickname: user.nickname,
        avatarSeed: user.avatarSeed,
        avatarUrl: user.avatarUrl,
        isOfficial: authorIsOfficial,
      },
      createdAt: nowIso,
      updatedAt: nowIso,
      editedAt: null,
    });
  }

  statements.push(
    c.env.DB.prepare(
      'UPDATE users SET posts_count = posts_count + ? WHERE id = ?',
    ).bind(validatedItems.length, user.id),
  );

  await c.env.DB.batch(statements);
  invalidatePublicPostCountCache();

  await dispatchPostPublishSideEffects({
    env: c.env,
    authorId: user.id,
    notifications: notificationItems,
    feedbackQueuePushes,
    backgroundContext: c,
    notificationLabel,
  });

  return {
    ok: true,
    threadRootId: effectiveRootId,
    posts: createdPosts,
  };
}

postRoutes.post('/threads', async (c) => {
  const user = await getSessionUser(c);
  if (!user) {
    return c.json({ error: '请先登录后再发布串联动态' }, 401);
  }

  const body = await c.req
    .json<{
      posts?: unknown;
      replyPolicy?: unknown;
      replyRules?: unknown;
      quotePolicy?: unknown;
      visibility?: unknown;
      language?: unknown;
    }>()
    .catch(() => null);
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return c.json({ error: '请求格式错误' }, 400);
  }

  const policiesResult = validatePostPolicies(body);
  if (!policiesResult.ok) {
    return c.json({ error: policiesResult.error }, policiesResult.status);
  }
  const { replyPolicy, replyRules, replyRulesJson, quotePolicy, visibility } =
    policiesResult.value;

  const listOwnershipResult = await validateReplyRuleListOwnership(
    c.env.DB,
    user.id,
    replyRules,
  );
  if (!listOwnershipResult.ok) {
    return c.json(
      { error: listOwnershipResult.error },
      listOwnershipResult.status,
    );
  }

  const threadLanguageResult = sanitizePostLanguage(body.language);
  if (!threadLanguageResult.ok) {
    return c.json({ error: threadLanguageResult.error }, 400);
  }
  const threadDefaultLanguage = threadLanguageResult.value;

  if (
    !Array.isArray(body.posts) ||
    body.posts.length < MIN_THREAD_POSTS ||
    body.posts.length > MAX_THREAD_POSTS
  ) {
    return c.json(
      {
        error: `串联动态条数需在 ${MIN_THREAD_POSTS} 到 ${MAX_THREAD_POSTS} 条之间`,
      },
      400,
    );
  }

  const validationResult = validateThreadPostItems(body.posts, {
    fallbackLanguage: threadDefaultLanguage,
    allowQuoteOnFirst: true,
  });
  if (!validationResult.ok) {
    return c.json({ error: validationResult.error }, validationResult.status);
  }

  const publishResult = await publishThreadBatch({
    c,
    user,
    validatedItems: validationResult.items,
    replyPolicy,
    replyRules,
    replyRulesJson,
    replyRuleListsById: listOwnershipResult.listsById,
    quotePolicy,
    visibility,
    rootId: null,
    initialParentPostId: null,
    baseThreadPosition: 0,
    totalThreadCount: validationResult.items.length,
    allowFirstQuote: true,
    needsRootBackfill: false,
    notificationLabel: 'thread-create-notifications',
  });
  if (!publishResult.ok) {
    return c.json({ error: publishResult.error }, publishResult.status);
  }

  return c.json(
    {
      ok: true,
      threadRootId: publishResult.threadRootId,
      post: publishResult.posts[0],
      posts: publishResult.posts,
    },
    201,
  );
});

postRoutes.post('/:id/thread', async (c) => {
  const user = await getSessionUser(c);
  if (!user) {
    return c.json({ error: '请先登录后再续写串联动态' }, 401);
  }

  const targetPostId = c.req.param('id');
  const body = await c.req
    .json<{
      posts?: unknown;
      language?: unknown;
    }>()
    .catch(() => null);
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return c.json({ error: '请求格式错误' }, 400);
  }

  const hasRequestLanguage = body.language !== undefined;
  const threadLanguageResult = sanitizePostLanguage(body.language);
  if (!threadLanguageResult.ok) {
    return c.json({ error: threadLanguageResult.error }, 400);
  }

  if (
    !Array.isArray(body.posts) ||
    body.posts.length < MIN_THREAD_APPEND_POSTS ||
    body.posts.length > MAX_THREAD_POSTS
  ) {
    return c.json(
      {
        error: `续写串联动态条数需在 ${MIN_THREAD_APPEND_POSTS} 到 ${MAX_THREAD_POSTS} 条之间`,
      },
      400,
    );
  }

  type ThreadTargetRow = {
    id: string;
    author_id: string;
    thread_root_id: string | null;
    thread_position: number | null;
    visibility: string | null;
    reply_policy: string | null;
    reply_rules_json: string | null;
    quote_policy: string | null;
    language: string | null;
  };

  const targetRow = await c.env.DB.prepare(
    `SELECT id, author_id, thread_root_id, thread_position, visibility, reply_policy, reply_rules_json, quote_policy, language
     FROM posts
     WHERE id = ?
     LIMIT 1`,
  )
    .bind(targetPostId)
    .first<ThreadTargetRow>();

  if (!targetRow) {
    return c.json({ error: '动态不存在' }, 404);
  }

  if (targetRow.author_id !== user.id) {
    return c.json({ error: '仅原作者可以续写此串联动态' }, 403);
  }

  const rootId = targetRow.thread_root_id ?? targetRow.id;
  let effectiveRoot: ThreadTargetRow = targetRow;
  let needsRootBackfill = false;
  let existingCount = 1;
  let tailPostId = rootId;
  let basePosition = targetRow.thread_position ?? 0;

  if (targetRow.thread_root_id === null) {
    needsRootBackfill = true;
  } else {
    const lookupStmts: D1PreparedStatement[] = [
      c.env.DB.prepare(
        'SELECT COUNT(*) AS cnt FROM posts WHERE thread_root_id = ?',
      ).bind(rootId),
      c.env.DB.prepare(
        `SELECT id, thread_position
         FROM posts
         WHERE thread_root_id = ?
         ORDER BY thread_position DESC, created_at DESC
         LIMIT 1`,
      ).bind(rootId),
    ];
    if (rootId !== targetRow.id) {
      lookupStmts.push(
        c.env.DB.prepare(
          `SELECT id, author_id, thread_root_id, thread_position, visibility, reply_policy, reply_rules_json, quote_policy, language
           FROM posts
           WHERE id = ?
           LIMIT 1`,
        ).bind(rootId),
      );
    }

    const lookupResults = await c.env.DB.batch(lookupStmts);
    const countRow = lookupResults[0]?.results?.[0] as
      | { cnt?: number }
      | undefined;
    const tailRow = lookupResults[1]?.results?.[0] as
      | { id: string; thread_position: number | null }
      | undefined;
    const rootRow =
      rootId !== targetRow.id
        ? (lookupResults[2]?.results?.[0] as ThreadTargetRow | undefined)
        : targetRow;

    effectiveRoot = rootRow ?? targetRow;
    if (effectiveRoot.author_id !== user.id) {
      return c.json({ error: '仅原作者可以续写此串联动态' }, 403);
    }

    existingCount = Math.max(1, Number(countRow?.cnt ?? 1));
    tailPostId = tailRow?.id ?? targetRow.id;
    basePosition = tailRow?.thread_position ?? targetRow.thread_position ?? 0;
  }

  if (existingCount + body.posts.length > MAX_TOTAL_THREAD_POSTS) {
    const remaining = Math.max(0, MAX_TOTAL_THREAD_POSTS - existingCount);
    return c.json(
      {
        error:
          remaining > 0
            ? `单条串联最多支持 ${MAX_TOTAL_THREAD_POSTS} 条动态，当前已有 ${existingCount} 条，最多还可续写 ${remaining} 条`
            : `单条串联已达到 ${MAX_TOTAL_THREAD_POSTS} 条上限，无法继续追加`,
      },
      400,
    );
  }

  const visibility = normalizePostVisibility(effectiveRoot.visibility);
  const replyPolicy = normalizeReplyPolicy(effectiveRoot.reply_policy);
  const replyRulesJson = effectiveRoot.reply_rules_json ?? null;
  const replyRules = parseReplyRulesJson(replyRulesJson);
  const quotePolicy = normalizeQuotePolicy(effectiveRoot.quote_policy);
  const fallbackLanguage = hasRequestLanguage
    ? threadLanguageResult.value
    : normalizeLanguageCode(effectiveRoot.language);

  const validationResult = validateThreadPostItems(body.posts, {
    fallbackLanguage,
    allowQuoteOnFirst: false,
  });
  if (!validationResult.ok) {
    return c.json({ error: validationResult.error }, validationResult.status);
  }

  const newThreadCount = existingCount + validationResult.items.length;
  const publishResult = await publishThreadBatch({
    c,
    user,
    validatedItems: validationResult.items,
    replyPolicy,
    replyRules,
    replyRulesJson,
    quotePolicy,
    visibility,
    rootId,
    initialParentPostId: tailPostId,
    baseThreadPosition: basePosition + 1,
    totalThreadCount: newThreadCount,
    allowFirstQuote: false,
    needsRootBackfill,
    notificationLabel: 'thread-append-notifications',
  });
  if (!publishResult.ok) {
    return c.json({ error: publishResult.error }, publishResult.status);
  }

  return c.json(
    {
      ok: true,
      threadRootId: publishResult.threadRootId,
      threadCount: newThreadCount,
      post: publishResult.posts[0],
      posts: publishResult.posts,
    },
    201,
  );
});

postRoutes.get('/:id/comments', async (c) => {
  const postId = c.req.param('id');
  const limitRaw = c.req.query('limit');
  const cursorRaw = c.req.query('cursor');
  const sortRaw = c.req.query('sort');
  const hiddenOnlyRaw = c.req.query('hiddenOnly');
  const limit =
    limitRaw !== undefined ? Number(limitRaw) : DEFAULT_COMMENTS_PAGE_LIMIT;

  if (
    limitRaw === '' ||
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > MAX_COMMENTS_PAGE_LIMIT
  ) {
    return c.json({ error: '评论分页参数无效' }, 400);
  }

  if (sortRaw !== undefined && sortRaw !== '' && !isValidCommentSort(sortRaw)) {
    return c.json({ error: '评论排序参数无效' }, 400);
  }

  const parsedHiddenOnly = parseHiddenOnlyQuery(hiddenOnlyRaw);
  if (!parsedHiddenOnly.ok) {
    return c.json({ error: '隐藏筛选参数无效' }, 400);
  }
  const hiddenOnly = parsedHiddenOnly.hiddenOnly;

  let decodedCursor: DecodedCommentCursor | null = null;
  if (cursorRaw !== undefined && cursorRaw !== '') {
    decodedCursor = decodeCommentCursor(cursorRaw);
    if (!decodedCursor) {
      return c.json({ error: '评论分页游标无效' }, 400);
    }
  }

  const nowIso = new Date().toISOString();
  const {
    user,
    hasActiveHideMutedWords: viewerHasActiveMutedWords,
    moderationListGate,
  } = await getSessionUserForFeed(c, nowIso);

  const effectiveSort: CommentSortMode =
    sortRaw !== undefined && sortRaw !== ''
      ? sortRaw
      : user
        ? normalizeCommentSort(user.defaultCommentSort)
        : DEFAULT_COMMENT_SORT;

  if (decodedCursor) {
    const cursorSort = decodedCursor.sort ?? 'oldest';
    if (cursorSort !== effectiveSort) {
      return c.json({ error: '评论分页游标无效' }, 400);
    }
    if (
      effectiveSort === 'following_first' &&
      decodedCursor.isFollowed === undefined
    ) {
      return c.json({ error: '评论分页游标无效' }, 400);
    }
    if (
      effectiveSort === 'most_liked' &&
      decodedCursor.likesCount === undefined
    ) {
      return c.json({ error: '评论分页游标无效' }, 400);
    }
  }

  const postExistsStmt = preparePostVisibilityGateStatement(c.env.DB, postId);
  const { commentsStmt, totalCommentsStmt } = buildTopLevelCommentStatements({
    db: c.env.DB,
    postId,
    viewerId: user?.id,
    viewerHasActiveMutedWords,
    moderationListGate,
    nowIso,
    limit,
    cursor: decodedCursor,
    sort: effectiveSort,
    hiddenOnly,
  });

  const [postExistsRes, commentRowsRes, totalRes] = await c.env.DB.batch([
    postExistsStmt,
    commentsStmt,
    totalCommentsStmt,
  ]);

  const visibilityGateResponse = await enforcePostCommentsVisibilityGate(c, {
    postId,
    postRow: postExistsRes.results?.[0] as PostVisibilityGateRow | undefined,
    viewerId: user?.id,
  });
  if (visibilityGateResponse) {
    return visibilityGateResponse;
  }

  const commentPage = await finalizePostCommentPage({
    db: c.env.DB,
    postId,
    commentRows: (commentRowsRes.results ?? []) as CommentRow[],
    totalRow: totalRes.results?.[0] as TopLevelCommentTotalRow | undefined,
    limit,
    sort: effectiveSort,
    hiddenOnly,
    viewerId: user?.id,
    viewerHasActiveMutedWords,
    moderationListGate,
    nowIso,
  });

  return c.json(commentPage);
});

postRoutes.get('/:id/comments/:commentId/context', async (c) => {
  const postId = c.req.param('id');
  const commentId = c.req.param('commentId');

  const nowIso = new Date().toISOString();
  const {
    user,
    hasActiveHideMutedWords: viewerHasActiveMutedWords,
    moderationListGate,
  } = await getSessionUserForFeed(c, nowIso);

  const { sql: commentSafetySql, params: commentSafetyParams } =
    buildCommentEntitySafetyFilter({
      tableAlias: 'c',
      userAlias: 'u',
      userId: user?.id,
      nowIso,
      viewerHasActiveMutedWords,
      moderationListGate,
    });
  const { sql: replySafetySql, params: replySafetyParams } =
    buildCommentEntitySafetyFilter({
      tableAlias: 'r',
      userAlias: 'ru',
      userId: user?.id,
      nowIso,
      viewerHasActiveMutedWords,
      moderationListGate,
    });
  const replyAuthorJoinSql = user
    ? ''
    : '\n     JOIN users ru ON ru.id = r.author_id';

  const postExistsStmt = preparePostVisibilityGateStatement(c.env.DB, postId);

  const topCommentStmt = c.env.DB.prepare(
    `SELECT c.id, c.post_id, c.content, c.images_json, c.created_at, c.edited_at,
            COALESCE(c.hidden_by_author, 0) AS hidden_by_author,
            c.hidden_at,
            COALESCE(c.likes_count, 0) AS likes_count,
            u.id AS author_id, u.nickname AS author_nickname, u.avatar_seed AS author_avatar_seed,
            COALESCE(up.avatar_url, '') AS author_avatar_url,
            CASE WHEN oa.user_id IS NOT NULL THEN 1 ELSE 0 END AS author_is_official,
            COALESCE(oa.badge_label, '') AS author_official_badge,
            COALESCE(u.is_bot, 0) AS author_is_bot
     FROM comments c
     JOIN users u ON u.id = c.author_id
     LEFT JOIN user_profiles up ON up.user_id = u.id
     LEFT JOIN official_accounts oa ON oa.user_id = u.id
     WHERE c.post_id = ? AND c.id = ?${commentSafetySql}
     LIMIT 1`,
  ).bind(postId, commentId, ...commentSafetyParams);

  const replyParentStmt = c.env.DB.prepare(
    `SELECT c.id, c.post_id, c.content, c.images_json, c.created_at, c.edited_at,
            COALESCE(c.hidden_by_author, 0) AS hidden_by_author,
            c.hidden_at,
            COALESCE(c.likes_count, 0) AS likes_count,
            u.id AS author_id, u.nickname AS author_nickname, u.avatar_seed AS author_avatar_seed,
            COALESCE(up.avatar_url, '') AS author_avatar_url,
            CASE WHEN oa.user_id IS NOT NULL THEN 1 ELSE 0 END AS author_is_official,
            COALESCE(oa.badge_label, '') AS author_official_badge,
            COALESCE(u.is_bot, 0) AS author_is_bot,
            COALESCE(r.hidden_by_author, 0) AS target_reply_hidden_by_author
     FROM comment_replies r${replyAuthorJoinSql}
     JOIN comments c ON c.id = r.comment_id AND c.post_id = r.post_id
     JOIN users u ON u.id = c.author_id
     LEFT JOIN user_profiles up ON up.user_id = u.id
     LEFT JOIN official_accounts oa ON oa.user_id = u.id
     WHERE r.post_id = ? AND r.id = ?${replySafetySql}${commentSafetySql}
     LIMIT 1`,
  ).bind(postId, commentId, ...replySafetyParams, ...commentSafetyParams);

  const [postExistsRes, topCommentRes, replyParentRes] = await c.env.DB.batch([
    postExistsStmt,
    topCommentStmt,
    replyParentStmt,
  ]);

  const visibilityGateResponse = await enforcePostCommentsVisibilityGate(c, {
    postId,
    postRow: postExistsRes.results?.[0] as PostVisibilityGateRow | undefined,
    viewerId: user?.id,
  });
  if (visibilityGateResponse) {
    return visibilityGateResponse;
  }

  const topCommentRow = topCommentRes.results?.[0] as CommentRow | undefined;
  const replyParentRow = replyParentRes.results?.[0] as
    | (CommentRow & { target_reply_hidden_by_author?: number | null })
    | undefined;

  const matchedTopLevelRow = topCommentRow ?? replyParentRow ?? null;
  if (!matchedTopLevelRow) {
    return commentContextNotFoundResponse(c, commentId);
  }

  const [hydratedComment] = await hydrateCommentPage(
    c.env.DB,
    postId,
    [matchedTopLevelRow],
    user?.id,
    {
      viewerHasActiveMutedWords,
      moderationListGate,
      nowIso,
    },
  );

  if (!hydratedComment) {
    return commentContextNotFoundResponse(c, commentId);
  }

  let status: CommentContextStatus;
  let parentCommentId: string | null = null;
  if (topCommentRow) {
    status = hydratedComment.hiddenByAuthor ? 'hidden_top_level' : 'visible';
  } else {
    parentCommentId = hydratedComment.id;
    const matchedReply = hydratedComment.replies.find(
      (rp) => rp.id === commentId,
    );
    if (!matchedReply) {
      return commentContextNotFoundResponse(c, commentId);
    }
    if (hydratedComment.hiddenByAuthor) {
      status = 'hidden_top_level';
    } else if (
      matchedReply.hiddenByAuthor ||
      replyParentRow?.target_reply_hidden_by_author
    ) {
      status = 'hidden_reply';
    } else {
      status = 'visible';
    }
  }

  return c.json({
    status,
    comment: hydratedComment,
    targetCommentId: commentId,
    parentCommentId,
  });
});

postRoutes.get('/:id', async (c) => {
  const postId = c.req.param('id');
  const commentLimitRaw = c.req.query('commentLimit');
  const commentOffsetRaw = c.req.query('commentOffset');
  const sortRaw = c.req.query('sort');
  const hiddenOnlyRaw = c.req.query('hiddenOnly');
  const commentLimit =
    commentLimitRaw !== undefined
      ? Number(commentLimitRaw)
      : DEFAULT_POST_DETAIL_COMMENT_LIMIT;
  const commentOffset =
    commentOffsetRaw !== undefined ? Number(commentOffsetRaw) : 0;

  if (
    commentLimitRaw === '' ||
    commentOffsetRaw === '' ||
    !Number.isInteger(commentLimit) ||
    commentLimit < 1 ||
    commentLimit > MAX_POST_DETAIL_COMMENT_LIMIT ||
    !Number.isInteger(commentOffset) ||
    commentOffset < 0
  ) {
    return c.json({ error: '评论分页参数无效' }, 400);
  }

  if (sortRaw !== undefined && sortRaw !== '' && !isValidCommentSort(sortRaw)) {
    return c.json({ error: '评论排序参数无效' }, 400);
  }

  const parsedHiddenOnly = parseHiddenOnlyQuery(hiddenOnlyRaw);
  if (!parsedHiddenOnly.ok) {
    return c.json({ error: '隐藏筛选参数无效' }, 400);
  }
  const hiddenOnly = parsedHiddenOnly.hiddenOnly;

  const nowIso = new Date().toISOString();
  const {
    user,
    hasActiveHideMutedWords: viewerHasActiveHideMutedWords,
    hasActiveWarnMutedWords: viewerHasActiveWarnMutedWords,
    moderationListGate,
  } = await getSessionUserForFeed(c, nowIso);

  const effectiveSort: CommentSortMode =
    sortRaw !== undefined && sortRaw !== ''
      ? sortRaw
      : user
        ? normalizeCommentSort(user.defaultCommentSort)
        : DEFAULT_COMMENT_SORT;

  const postQuery = buildPostSelectQuery({
    includeViewerState: Boolean(user),
    extraSelectSql: user
      ? `CASE WHEN EXISTS (SELECT 1 FROM user_pinned_posts upp WHERE upp.user_id = p.author_id AND upp.post_id = p.id) THEN 1 ELSE 0 END AS is_pinned,
       CASE WHEN EXISTS (SELECT 1 FROM user_hidden_posts uhp WHERE uhp.user_id = ? AND uhp.post_id = p.id) THEN 1 ELSE 0 END AS is_hidden_by_me`
      : 'CASE WHEN EXISTS (SELECT 1 FROM user_pinned_posts upp WHERE upp.user_id = p.author_id AND upp.post_id = p.id) THEN 1 ELSE 0 END AS is_pinned',
    whereClause: 'WHERE p.id = ?',
    limitClause: 'LIMIT 1',
  });

  const postStmt = user
    ? c.env.DB.prepare(postQuery).bind(
        user.id,
        user.id,
        user.id,
        user.id,
        user.id,
        postId,
      )
    : c.env.DB.prepare(postQuery).bind(postId);

  const { commentsStmt, totalCommentsStmt } = buildTopLevelCommentStatements({
    db: c.env.DB,
    postId,
    viewerId: user?.id,
    viewerHasActiveMutedWords: viewerHasActiveHideMutedWords,
    moderationListGate,
    nowIso,
    limit: commentLimit,
    offset: commentOffset,
    sort: effectiveSort,
    hiddenOnly,
  });

  const [mentionsStmt] = buildMentionsStatementsForPostIds(c.env.DB, [postId]);
  const [ticketStmt] = buildFeedbackTicketsStatementsForPostIds(c.env.DB, [
    postId,
  ]);
  const { pollStmts, optionStmts, voteStmts } = buildPollsStatementsForPostIds(
    c.env.DB,
    [postId],
    user?.id,
  );

  const warnMutedWordsStmt =
    user && viewerHasActiveWarnMutedWords
      ? buildActiveMutedWordsStatement(c.env.DB, user.id, {
          nowIso,
          action: 'warn',
        })
      : null;

  const batchStmts = [
    postStmt,
    commentsStmt,
    totalCommentsStmt,
    mentionsStmt,
    ticketStmt,
    ...pollStmts,
    ...optionStmts,
    ...voteStmts,
    ...(warnMutedWordsStmt ? [warnMutedWordsStmt] : []),
  ];

  const batchRes = await c.env.DB.batch(batchStmts);
  const [postRes, commentRows, totalRes, mentionRows, ticketRows] = batchRes;
  let pollCursor = 5;
  const pollRows: PostPollRow[] = [];
  for (let i = 0; i < pollStmts.length; i += 1, pollCursor += 1) {
    const rows = batchRes[pollCursor]?.results as PostPollRow[] | undefined;
    if (rows) pollRows.push(...rows);
  }
  const pollOptionRows: PostPollOptionRow[] = [];
  for (let i = 0; i < optionStmts.length; i += 1, pollCursor += 1) {
    const rows = batchRes[pollCursor]?.results as
      | PostPollOptionRow[]
      | undefined;
    if (rows) pollOptionRows.push(...rows);
  }
  const pollVoteRows: PostPollVoteRow[] = [];
  for (let i = 0; i < voteStmts.length; i += 1, pollCursor += 1) {
    const rows = batchRes[pollCursor]?.results as PostPollVoteRow[] | undefined;
    if (rows) pollVoteRows.push(...rows);
  }

  const warnRules: MutedWordRule[] = [];
  if (warnMutedWordsStmt) {
    const rows = batchRes[pollCursor]?.results as MutedWordRow[] | undefined;
    if (rows) {
      for (const mwRow of rows) {
        warnRules.push(serializeMutedWordRow(mwRow));
      }
    }
  }

  const row = (postRes.results?.[0] as PostRow | undefined) ?? null;
  if (!row) {
    return c.json({ error: '帖子不存在' }, 404);
  }

  if (!user && row.author_hide_from_logged_out) {
    c.header('Vary', 'Cookie');
    c.header('Cache-Control', 'private, no-store');
    return c.json(
      {
        error: '该动态仅登录用户可见，请登录后查看',
        requiresAuth: true,
        restrictedForLoggedOut: true,
      },
      403,
    );
  }

  const mentionsMap = mapMentionRows(
    (mentionRows.results ?? []) as PostMentionRow[],
  );
  const postMentions = mentionsMap.get(postId) ?? [];

  const postVisibility = normalizePostVisibility(row.visibility);
  if (postVisibility === 'followers') {
    const canView = await checkPostViewAccess(c.env.DB, {
      postId,
      postAuthorId: row.author_id,
      visibility: postVisibility,
      viewerId: user?.id ?? null,
      knownViewerIsMentioned: user
        ? postMentions.some((m) => m.userId === user.id)
        : false,
    });
    if (!canView) {
      c.header('Vary', 'Cookie');
      c.header('Cache-Control', 'private, no-store');
      return c.json({ error: '帖子不存在' }, 404);
    }
  }
  if (postVisibility !== 'public') {
    c.header('Vary', 'Cookie');
    c.header('Cache-Control', 'private, no-store');
  }

  const repostedByMe = Boolean(row.reposted_by_me);

  const { pageComments, commentPagination } = sliceCommentPage(
    (commentRows.results ?? []) as CommentRow[],
    totalRes.results?.[0] as TopLevelCommentTotalRow | undefined,
    commentLimit,
    { sort: effectiveSort, hiddenOnly },
  );

  const ticketsMap = mapFeedbackTicketRows(
    (ticketRows.results ?? []) as FeedbackTicketRow[],
  );
  const pollsMap = mapPollRows(pollRows, pollOptionRows, pollVoteRows);

  const followUpStmts: D1PreparedStatement[] = [];

  const quotedStmt = row.quoted_post_id
    ? (buildQuotedPostsStatementsForIds(c.env.DB, [row.quoted_post_id], {
        viewerId: user?.id,
        nowIso,
        includeMutedWordsFilter: viewerHasActiveHideMutedWords,
        moderationListGate,
      })[0] ?? null)
    : null;
  const quotedStart = followUpStmts.length;
  if (quotedStmt) {
    followUpStmts.push(quotedStmt);
  }

  let detachedQuoteIdx = -1;
  if (row.quoted_post_id) {
    detachedQuoteIdx = followUpStmts.length;
    followUpStmts.push(
      c.env.DB.prepare(
        'SELECT 1 AS ok FROM detached_quotes WHERE quoted_post_id = ? AND quoting_post_id = ? LIMIT 1',
      ).bind(row.quoted_post_id, postId),
    );
  }

  const commentHydrationPlan = buildCommentHydrationStatements(
    c.env.DB,
    postId,
    pageComments,
    user?.id,
    {
      viewerHasActiveMutedWords: viewerHasActiveHideMutedWords,
      moderationListGate,
      nowIso,
    },
  );
  const hydrationStart = followUpStmts.length;
  followUpStmts.push(...commentHydrationPlan.statements);

  const replyPolicy = normalizeReplyPolicy(row.reply_policy);
  const effectiveReplyRules = resolveEffectiveReplyRules(
    replyPolicy,
    row.reply_rules_json,
  );
  const replyPermissionPlan = buildReplyPermissionStatements(c.env.DB, {
    postId,
    postAuthorId: row.author_id,
    replyPolicy,
    replyRules: effectiveReplyRules,
    viewerId: user?.id ?? null,
    knownViewerIsMentioned:
      user && effectiveReplyRules?.some((r) => r.type === 'mentioned')
        ? postMentions.some((m) => m.userId === user.id)
        : undefined,
  });
  const replyPermissionStart = followUpStmts.length;
  followUpStmts.push(...replyPermissionPlan.statements);

  const detailReplyRuleListIds = extractReplyRuleListIds(effectiveReplyRules);
  let detailReplyRuleListsIdx = -1;
  if (detailReplyRuleListIds.length > 0) {
    const placeholders = detailReplyRuleListIds.map(() => '?').join(', ');
    detailReplyRuleListsIdx = followUpStmts.length;
    followUpStmts.push(
      c.env.DB.prepare(
        `SELECT id, owner_id, name, visibility
           FROM user_lists
           WHERE id IN (${placeholders})`,
      ).bind(...detailReplyRuleListIds),
    );
  }

  const shareReplyBlockCheck =
    replyPermissionPlan.immediateResult === null &&
    replyPermissionPlan.statements.length > 0;

  const quotePolicy = normalizeQuotePolicy(row.quote_policy);
  const quotePermissionPlan = buildQuotePermissionStatements(c.env.DB, {
    postAuthorId: row.author_id,
    quotePolicy,
    viewerId: user?.id ?? null,
    skipBlockQuery: shareReplyBlockCheck,
  });
  const quotePermissionStart = followUpStmts.length;
  followUpStmts.push(...quotePermissionPlan.statements);

  const threadRootId = row.thread_root_id ?? null;
  let threadPostsStart = -1;
  if (threadRootId) {
    const threadQuery = buildPostSelectQuery({
      includeViewerState: Boolean(user),
      extraSelectSql:
        'CASE WHEN EXISTS (SELECT 1 FROM user_pinned_posts upp WHERE upp.user_id = p.author_id AND upp.post_id = p.id) THEN 1 ELSE 0 END AS is_pinned',
      whereClause: 'WHERE p.thread_root_id = ?',
      orderByClause: 'ORDER BY p.thread_position ASC, p.created_at ASC',
    });
    const threadStmt = user
      ? c.env.DB.prepare(threadQuery).bind(
          user.id,
          user.id,
          user.id,
          user.id,
          threadRootId,
        )
      : c.env.DB.prepare(threadQuery).bind(threadRootId);
    threadPostsStart = followUpStmts.length;
    followUpStmts.push(threadStmt);
  }

  const followUpResults =
    followUpStmts.length > 0 ? await c.env.DB.batch(followUpStmts) : [];

  let quotedPost: QuotedPostSummary | null = null;
  let viewableQuotedRow: QuotedPostRow | null = null;
  if (row.quoted_post_id) {
    const quotedRes = quotedStmt ? followUpResults[quotedStart] : null;
    const quotedRow = quotedRes?.results?.[0] as QuotedPostRow | undefined;
    const detachedRow =
      detachedQuoteIdx >= 0
        ? (followUpResults[detachedQuoteIdx]?.results?.[0] as
            | { ok?: number }
            | undefined)
        : undefined;
    if (detachedRow?.ok) {
      quotedPost = buildUnavailableQuotedPost(row.quoted_post_id, {
        detached: true,
        canRestore: Boolean(
          user && quotedRow && quotedRow.author_id === user.id,
        ),
      });
    } else if (quotedRow) {
      const quotedVisibility = normalizePostVisibility(quotedRow.visibility);
      if (quotedVisibility === 'followers') {
        const canViewQuoted = await checkPostViewAccess(c.env.DB, {
          postId: quotedRow.id,
          postAuthorId: quotedRow.author_id,
          visibility: quotedVisibility,
          viewerId: user?.id ?? null,
        });
        if (canViewQuoted) {
          viewableQuotedRow = quotedRow;
        } else {
          quotedPost = buildUnavailableQuotedPost(row.quoted_post_id);
        }
      } else {
        viewableQuotedRow = quotedRow;
      }
    } else {
      quotedPost = buildUnavailableQuotedPost(row.quoted_post_id);
    }
  }

  let mainPostFilteredBy: PostFilterMatch[] = [];
  let quotedPostFilteredBy: PostFilterMatch[] = [];
  if (user && warnRules.length > 0) {
    const warnFollowedAuthorIds = new Set<string>();
    const hasExcludeFollowingRule = warnRules.some(
      (rule) => rule.actorScope === 'exclude_following',
    );
    if (hasExcludeFollowingRule) {
      const candidateAuthorIds = Array.from(
        new Set(
          [row.author_id, viewableQuotedRow?.author_id].filter(
            (id): id is string => Boolean(id && id !== user.id),
          ),
        ),
      );
      if (candidateAuthorIds.length > 0) {
        const placeholders = candidateAuthorIds.map(() => '?').join(', ');
        const followRows = await c.env.DB.prepare(
          `SELECT following_id AS author_id FROM user_follows WHERE follower_id = ? AND following_id IN (${placeholders})`,
        )
          .bind(user.id, ...candidateAuthorIds)
          .all<{ author_id: string }>();
        for (const fRow of followRows.results ?? []) {
          warnFollowedAuthorIds.add(fRow.author_id);
        }
      }
    }

    mainPostFilteredBy = matchPostMutedWordRules({
      rules: warnRules,
      viewerId: user.id,
      authorId: row.author_id,
      content: row.content,
      tags: parseTagsJson(row.tags_json),
      followedAuthorIds: warnFollowedAuthorIds,
      action: 'warn',
    });

    if (viewableQuotedRow) {
      quotedPostFilteredBy = matchPostMutedWordRules({
        rules: warnRules,
        viewerId: user.id,
        authorId: viewableQuotedRow.author_id,
        content: viewableQuotedRow.content,
        tags: parseTagsJson(viewableQuotedRow.tags_json ?? '[]'),
        followedAuthorIds: warnFollowedAuthorIds,
        action: 'warn',
      });
    }
  }

  if (viewableQuotedRow) {
    quotedPost = serializeQuotedPost(
      viewableQuotedRow,
      quotedPostFilteredBy.length > 0
        ? { filteredBy: quotedPostFilteredBy }
        : undefined,
    );
  }

  if (mainPostFilteredBy.length > 0 || quotedPostFilteredBy.length > 0) {
    c.header('Vary', 'Cookie');
    c.header('Cache-Control', 'private, no-store');
  }

  const hydratedComments = assembleHydratedComments(
    pageComments,
    commentHydrationPlan,
    followUpResults.slice(
      hydrationStart,
      hydrationStart + commentHydrationPlan.statements.length,
    ),
  );

  const detailReplyRuleListsMap =
    detailReplyRuleListsIdx >= 0
      ? new Map(
          (
            (followUpResults[detailReplyRuleListsIdx]?.results ??
              []) as ReplyRuleListRecord[]
          ).map((r) => [r.id, r]),
        )
      : undefined;

  const replyPermissionResults = followUpResults.slice(
    replyPermissionStart,
    replyPermissionStart + replyPermissionPlan.statements.length,
  );
  const rawReplyPermission = resolveReplyPermissionResults(
    replyPermissionPlan,
    replyPermissionResults,
  );
  const allListRulesDeleted =
    detailReplyRuleListsMap !== undefined &&
    effectiveReplyRules !== null &&
    effectiveReplyRules.length > 0 &&
    effectiveReplyRules.every(
      (rule) =>
        rule.type === 'list' &&
        detailReplyRuleListsMap.get(rule.listId)?.owner_id !== row.author_id,
    );
  const replyPermission =
    allListRulesDeleted &&
    !rawReplyPermission.canReply &&
    rawReplyPermission.code !== 'blocked'
      ? {
          ...rawReplyPermission,
          code: 'policy_none' as const,
          reason: REPLY_POLICY_NONE_REASON,
        }
      : rawReplyPermission;

  const sharedIsBlocked = shareReplyBlockCheck
    ? Boolean(
        (replyPermissionResults[0]?.results?.[0] as { ok?: number } | undefined)
          ?.ok,
      )
    : undefined;

  const quotePermission = resolveQuotePermissionResults(
    quotePermissionPlan,
    followUpResults.slice(
      quotePermissionStart,
      quotePermissionStart + quotePermissionPlan.statements.length,
    ),
    shareReplyBlockCheck ? { isBlocked: sharedIsBlocked } : undefined,
  );

  const serializedMainPost = serializePost(
    row,
    postMentions,
    ticketsMap.get(postId) ?? null,
    quotedPost,
    repostedByMe,
    pollsMap.get(postId) ?? null,
    {
      canReply: replyPermission.canReply,
      replyDisabledReason: replyPermission.reason,
    },
    {
      canQuote: quotePermission.canQuote,
      quoteDisabledReason: quotePermission.reason,
    },
    {
      ...(mainPostFilteredBy.length > 0
        ? { filteredBy: mainPostFilteredBy }
        : {}),
      viewerId: user?.id ?? null,
      replyRuleListsMap: detailReplyRuleListsMap,
    },
  );

  let threadPosts: SerializedPost[] = [];
  if (threadPostsStart >= 0) {
    const threadRows = (followUpResults[threadPostsStart]?.results ??
      []) as PostRow[];
    if (threadRows.length > 0) {
      const otherThreadRows = threadRows.filter((item) => item.id !== postId);
      const hydratedOtherById = new Map<string, SerializedPost>();
      if (otherThreadRows.length > 0) {
        const hydratedOthers = await hydratePosts(
          c.env.DB,
          otherThreadRows,
          user?.id,
          {
            nowIso,
            viewerHasActiveHideMutedWords,
            viewerHasActiveWarnMutedWords,
            moderationListGate,
          },
        );
        for (const item of hydratedOthers) {
          hydratedOtherById.set(item.id, item);
        }
      }
      threadPosts = threadRows
        .map((item) =>
          item.id === postId
            ? serializedMainPost
            : hydratedOtherById.get(item.id),
        )
        .filter((item): item is SerializedPost => item !== undefined);
    }
  }

  return c.json({
    post: serializedMainPost,
    comments: hydratedComments,
    commentPagination,
    threadPosts,
  });
});

postRoutes.get('/:id/history', async (c) => {
  const postId = c.req.param('id');
  const limitRaw = c.req.query('limit');
  const limit = limitRaw !== undefined ? Number(limitRaw) : 20;

  if (limitRaw === '' || !Number.isInteger(limit) || limit < 1 || limit > 50) {
    return c.json({ error: '历史记录数量参数无效' }, 400);
  }

  const user = await getSessionUser(c);
  const post = await c.env.DB.prepare(
    `SELECT p.id, p.author_id, p.visibility, p.content, p.image_url, p.images_json, p.tags_json, p.edited_at,
            COALESCE(p.content_warning, '') AS content_warning, COALESCE(p.is_sensitive, 0) AS is_sensitive,
            COALESCE(u.hide_from_logged_out, 0) AS author_hide_from_logged_out
     FROM posts p
     LEFT JOIN users u ON u.id = p.author_id
     WHERE p.id = ?
     LIMIT 1`,
  )
    .bind(postId)
    .first<{
      id: string;
      author_id: string;
      visibility?: string | null;
      content: string;
      image_url: string;
      images_json?: string | null;
      tags_json: string;
      edited_at: string | null;
      content_warning: string;
      is_sensitive: number;
      author_hide_from_logged_out?: number | null;
    }>();

  if (!post) {
    return c.json({ error: '帖子不存在' }, 404);
  }

  if (!user && post.author_hide_from_logged_out) {
    c.header('Vary', 'Cookie');
    c.header('Cache-Control', 'private, no-store');
    return c.json(
      {
        error: '该动态仅登录用户可见，请登录后查看',
        requiresAuth: true,
        restrictedForLoggedOut: true,
      },
      403,
    );
  }

  const postVisibility = normalizePostVisibility(post.visibility);
  if (postVisibility === 'followers') {
    const canView = await checkPostViewAccess(c.env.DB, {
      postId,
      postAuthorId: post.author_id,
      visibility: postVisibility,
      viewerId: user?.id ?? null,
    });
    if (!canView) {
      c.header('Vary', 'Cookie');
      c.header('Cache-Control', 'private, no-store');
      return c.json({ error: '帖子不存在' }, 404);
    }
  }
  if (postVisibility !== 'public') {
    c.header('Vary', 'Cookie');
    c.header('Cache-Control', 'private, no-store');
  }

  const rows = await c.env.DB.prepare(
    `SELECT h.id, h.post_id, h.editor_id, h.previous_content, h.previous_image_url, h.previous_images_json, h.previous_tags_json, h.edited_at,
            u.nickname AS editor_nickname, u.avatar_seed AS editor_avatar_seed,
            COALESCE(up.avatar_url, '') AS editor_avatar_url
     FROM post_edit_history h
     LEFT JOIN users u ON u.id = h.editor_id
     LEFT JOIN user_profiles up ON up.user_id = u.id
     WHERE h.post_id = ?
     ORDER BY h.edited_at DESC
     LIMIT ?`,
  )
    .bind(postId, limit)
    .all<{
      id: string;
      post_id: string;
      editor_id: string;
      previous_content: string;
      previous_image_url: string;
      previous_images_json?: string | null;
      previous_tags_json: string;
      edited_at: string;
      editor_nickname: string | null;
      editor_avatar_seed: string | null;
      editor_avatar_url: string | null;
    }>();

  const history = (rows.results ?? []).map((row) => {
    let previousTags: string[] = [];
    try {
      const parsed = JSON.parse(row.previous_tags_json);
      if (Array.isArray(parsed)) {
        previousTags = parsed.filter((x): x is string => typeof x === 'string');
      }
    } catch {
      previousTags = [];
    }
    const previousImages = parsePostImages(
      row.previous_images_json,
      row.previous_image_url,
    );
    return {
      id: row.id,
      postId: row.post_id,
      editorId: row.editor_id,
      editor: {
        id: row.editor_id,
        nickname: row.editor_nickname ?? '已注销用户',
        avatarSeed: row.editor_avatar_seed ?? row.editor_id,
        avatarUrl: row.editor_avatar_url ?? '',
      },
      previousContent: row.previous_content,
      previousImageUrl: row.previous_image_url ?? '',
      previousImages,
      previousTags,
      editedAt: row.edited_at,
    };
  });

  let currentTags: string[] = [];
  try {
    const parsed = JSON.parse(post.tags_json);
    if (Array.isArray(parsed)) {
      currentTags = parsed.filter((x): x is string => typeof x === 'string');
    }
  } catch {
    currentTags = [];
  }
  const currentImages = parsePostImages(post.images_json, post.image_url);

  return c.json({
    postId: post.id,
    editedAt: post.edited_at ?? null,
    contentWarning: (post.content_warning ?? '').trim(),
    isSensitive: Boolean(post.is_sensitive),
    currentContent: post.content ?? '',
    currentTags,
    currentImages,
    history,
  });
});

postRoutes.patch('/:id', async (c) => {
  const user = await getSessionUser(c);
  if (!user) {
    return c.json({ error: '请先登录后再编辑动态' }, 401);
  }

  const postId = c.req.param('id');
  const existing = await c.env.DB.prepare(
    `SELECT id, author_id, content, image_url, images_json, tags_json, content_warning, self_labels_json, is_sensitive, hide_link_preview, reply_policy, reply_rules_json, quote_policy, visibility, language, created_at, updated_at, edited_at
     FROM posts
     WHERE id = ?
     LIMIT 1`,
  )
    .bind(postId)
    .first<{
      id: string;
      author_id: string;
      content: string;
      image_url: string;
      images_json?: string | null;
      tags_json: string;
      content_warning?: string | null;
      self_labels_json?: string | null;
      is_sensitive?: number | null;
      hide_link_preview?: number | null;
      reply_policy?: string | null;
      reply_rules_json?: string | null;
      quote_policy?: string | null;
      visibility?: string | null;
      language?: string | null;
      created_at: string;
      updated_at: string;
      edited_at: string | null;
    }>();

  if (!existing) {
    return c.json({ error: '帖子不存在' }, 404);
  }
  if (existing.author_id !== user.id) {
    return c.json({ error: '无权编辑他人发布的帖子' }, 403);
  }

  const body = await c.req
    .json<{
      content?: unknown;
      imageUrl?: unknown;
      images?: unknown;
      tags?: unknown;
      contentWarning?: unknown;
      selfLabels?: unknown;
      isSensitive?: unknown;
      hideLinkPreview?: unknown;
      replyPolicy?: unknown;
      replyRules?: unknown;
      quotePolicy?: unknown;
      language?: unknown;
    }>()
    .catch(() => null);
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return c.json({ error: '请求格式错误' }, 400);
  }

  const isPolicyOnlyPayload =
    body.content === undefined &&
    (body.replyPolicy !== undefined ||
      body.replyRules !== undefined ||
      body.quotePolicy !== undefined ||
      body.language !== undefined ||
      body.hideLinkPreview !== undefined ||
      body.selfLabels !== undefined);
  const content =
    typeof body.content === 'string'
      ? body.content.trim()
      : isPolicyOnlyPayload
        ? existing.content
        : '';
  if (content.length < 1 || content.length > 5000) {
    return c.json({ error: '正文长度需在 1 到 5000 个字符之间' }, 400);
  }

  const existingImages = parsePostImages(
    existing.images_json,
    existing.image_url,
  );
  let nextImages: PostImageItem[] = existingImages;
  let imageUrl = existing.image_url;

  if (body.images !== undefined) {
    const imagesResult = sanitizePostImages(body.images);
    if (!imagesResult.ok) {
      return c.json({ error: imagesResult.error }, 400);
    }
    nextImages = imagesResult.images;
    imageUrl = imagesResult.primaryImageUrl;
  } else if (body.imageUrl !== undefined) {
    if (body.imageUrl === null) {
      imageUrl = '';
    } else if (typeof body.imageUrl === 'string') {
      imageUrl = body.imageUrl.trim();
    } else {
      return c.json(
        { error: '图片链接仅支持站内上传路径或 http/https 地址' },
        400,
      );
    }
    if (!isValidImageUrl(imageUrl)) {
      return c.json(
        { error: '图片链接仅支持站内上传路径或 http/https 地址' },
        400,
      );
    }
    if (imageUrl !== existing.image_url) {
      nextImages = imageUrl ? [{ url: imageUrl, alt: '' }] : [];
    }
  }
  if (imageUrl) {
    const existingPoll = await c.env.DB.prepare(
      'SELECT id FROM post_polls WHERE post_id = ? LIMIT 1',
    )
      .bind(postId)
      .first<{ id: string }>();
    if (existingPoll) {
      return c.json({ error: '包含投票的动态不能同时添加配图' }, 400);
    }
  }

  const extraTags = sanitizeTags(body.tags);
  if (extraTags === null) {
    return c.json({ error: '话题标签格式无效' }, 400);
  }

  let contentWarning = existing.content_warning ?? '';
  if (body.contentWarning !== undefined) {
    const cwResult = sanitizeContentWarning(body.contentWarning);
    if (!cwResult.ok) {
      return c.json({ error: cwResult.error }, 400);
    }
    contentWarning = cwResult.value;
  }

  const existingSelfLabels = parsePostSelfLabelsJson(existing.self_labels_json);
  let selfLabels: PostSelfLabel[] = existingSelfLabels;
  if (body.selfLabels !== undefined) {
    const selfLabelsResult = sanitizePostSelfLabels(body.selfLabels);
    if (!selfLabelsResult.ok) {
      return c.json({ error: selfLabelsResult.error }, 400);
    }
    selfLabels = selfLabelsResult.value;
  }

  let isSensitive = Boolean(existing.is_sensitive);
  if (body.isSensitive !== undefined) {
    const sensitiveResult = sanitizeIsSensitive(body.isSensitive);
    if (!sensitiveResult.ok) {
      return c.json({ error: sensitiveResult.error }, 400);
    }
    isSensitive = sensitiveResult.value;
  }
  if (hasMediaSensitiveSelfLabel(selfLabels)) {
    isSensitive = true;
  }

  const existingHideLinkPreview = Boolean(existing.hide_link_preview);
  let hideLinkPreview = existingHideLinkPreview;
  if (body.hideLinkPreview !== undefined) {
    const hideLinkPreviewResult = sanitizeHideLinkPreview(body.hideLinkPreview);
    if (!hideLinkPreviewResult.ok) {
      return c.json({ error: hideLinkPreviewResult.error }, 400);
    }
    hideLinkPreview = hideLinkPreviewResult.value;
  }

  const existingReplyPolicy = normalizeReplyPolicy(existing.reply_policy);
  const existingReplyRulesJson = existing.reply_rules_json ?? null;
  let replyPolicy: ReplyPolicy = existingReplyPolicy;
  let replyRulesJson: string | null = existingReplyRulesJson;

  if (body.replyRules !== undefined) {
    const validatedRules = validateReplyRulesInput(body.replyRules);
    if (!validatedRules.ok) {
      return c.json({ error: validatedRules.error }, 400);
    }
    const ownershipResult = await validateReplyRuleListOwnership(
      c.env.DB,
      user.id,
      validatedRules.rules,
    );
    if (!ownershipResult.ok) {
      return c.json({ error: ownershipResult.error }, ownershipResult.status);
    }
    replyRulesJson = serializeReplyRulesJson(validatedRules.rules);
    replyPolicy = deriveLegacyReplyPolicy(validatedRules.rules);
  } else if (
    body.replyPolicy !== undefined &&
    body.replyPolicy !== null &&
    body.replyPolicy !== ''
  ) {
    if (!isValidReplyPolicy(body.replyPolicy)) {
      return c.json({ error: '评论权限参数无效' }, 400);
    }
    replyPolicy = body.replyPolicy;
    replyRulesJson = null;
  }

  const existingQuotePolicy = normalizeQuotePolicy(existing.quote_policy);
  let quotePolicy: QuotePolicy = existingQuotePolicy;
  if (
    body.quotePolicy !== undefined &&
    body.quotePolicy !== null &&
    body.quotePolicy !== ''
  ) {
    if (!isValidQuotePolicy(body.quotePolicy)) {
      return c.json({ error: '引用权限参数无效' }, 400);
    }
    quotePolicy = body.quotePolicy;
  }

  const existingLanguage = normalizeLanguageCode(existing.language);
  let language: PostLanguageCode | null = existingLanguage;
  if (body.language !== undefined) {
    const languageResult = sanitizePostLanguage(body.language);
    if (!languageResult.ok) {
      return c.json({ error: languageResult.error }, 400);
    }
    language = languageResult.value;
  }

  const nextTags = mergePostTags(content, extraTags);
  let previousTags: string[] = [];
  try {
    const parsed = JSON.parse(existing.tags_json);
    if (Array.isArray(parsed)) {
      previousTags = parsed.filter((x): x is string => typeof x === 'string');
    }
  } catch {
    previousTags = [];
  }

  const existingImagesJson = JSON.stringify(existingImages);
  const nextImagesJson = JSON.stringify(nextImages);

  const nextSelfLabelsJson = JSON.stringify(selfLabels);
  const existingSelfLabelsJson = JSON.stringify(existingSelfLabels);

  const hasContentChanged =
    content !== existing.content ||
    imageUrl !== existing.image_url ||
    nextImagesJson !== existingImagesJson ||
    contentWarning !== (existing.content_warning ?? '') ||
    nextSelfLabelsJson !== existingSelfLabelsJson ||
    isSensitive !== Boolean(existing.is_sensitive) ||
    JSON.stringify(nextTags) !== JSON.stringify(previousTags);
  const hasReplyPolicyChanged =
    replyPolicy !== existingReplyPolicy ||
    replyRulesJson !== existingReplyRulesJson;
  const hasQuotePolicyChanged = quotePolicy !== existingQuotePolicy;
  const hasLanguageChanged = language !== existingLanguage;
  const hasHideLinkPreviewChanged = hideLinkPreview !== existingHideLinkPreview;

  if (hasContentChanged) {
    const mentionTokens = extractMentionTokens(content);
    const [mentions, existingTagRows, existingMentionRows] = await Promise.all([
      resolveMentionedUsers(c.env.DB, mentionTokens),
      c.env.DB.prepare('SELECT tag FROM post_tags WHERE post_id = ?')
        .bind(postId)
        .all<{ tag: string }>(),
      c.env.DB.prepare(
        'SELECT mentioned_user_id FROM post_mentions WHERE post_id = ?',
      )
        .bind(postId)
        .all<{ mentioned_user_id: string }>(),
    ]);

    const existingTags =
      (existingTagRows.results ?? []).length > 0
        ? (existingTagRows.results ?? []).map((r) => r.tag)
        : previousTags;
    const existingMentionIds = new Set(
      (existingMentionRows.results ?? []).map((r) => r.mentioned_user_id),
    );

    const createdAtMs = Date.parse(existing.created_at);
    const nowMs = Date.now();
    const updatedAtIso = Number.isFinite(createdAtMs)
      ? new Date(Math.max(nowMs, createdAtMs + 1)).toISOString()
      : new Date(nowMs).toISOString();
    const historyId = crypto.randomUUID();

    await c.env.DB.batch([
      c.env.DB.prepare(
        `INSERT INTO post_edit_history
           (id, post_id, editor_id, previous_content, previous_image_url, previous_images_json, previous_tags_json, edited_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      ).bind(
        historyId,
        postId,
        user.id,
        existing.content,
        existing.image_url,
        existingImagesJson,
        existing.tags_json,
        updatedAtIso,
      ),
      c.env.DB.prepare(
        `UPDATE posts
         SET content = ?, image_url = ?, images_json = ?, tags_json = ?, content_warning = ?, self_labels_json = ?, is_sensitive = ?, hide_link_preview = ?, reply_policy = ?, reply_rules_json = ?, quote_policy = ?, language = ?, updated_at = ?, edited_at = ?
         WHERE id = ?`,
      ).bind(
        content,
        imageUrl,
        nextImagesJson,
        JSON.stringify(nextTags),
        contentWarning,
        nextSelfLabelsJson,
        isSensitive ? 1 : 0,
        hideLinkPreview ? 1 : 0,
        replyPolicy,
        replyRulesJson,
        quotePolicy,
        language,
        updatedAtIso,
        updatedAtIso,
        postId,
      ),
      ...buildSyncPostTagsStatements(
        c.env.DB,
        postId,
        existingTags,
        nextTags,
        existing.created_at,
        updatedAtIso,
        {
          previousVisibility: normalizePostVisibility(existing.visibility),
          nextVisibility: normalizePostVisibility(existing.visibility),
          authorId: existing.author_id,
        },
      ),
      c.env.DB.prepare('DELETE FROM post_mentions WHERE post_id = ?').bind(
        postId,
      ),
      ...mentions.map((m) =>
        c.env.DB.prepare(
          `INSERT OR IGNORE INTO post_mentions (post_id, mentioned_user_id, matched_text, created_at)
           VALUES (?, ?, ?, ?)`,
        ).bind(postId, m.userId, m.matchedText, updatedAtIso),
      ),
      ...buildSyncPostLinksStatements(c.env.DB, postId, content),
    ]);

    const editPreview = projectProtectedContent({
      content,
      contentWarning,
      selfLabels: nextSelfLabelsJson,
      maxLength: 160,
    }).summaryText;

    const newMentionRecipients = mentions.filter(
      (m) =>
        !existingMentionIds.has(m.userId) &&
        m.userId !== user.id &&
        !m.isOfficial &&
        !m.isFeedbackAccount,
    );
    if (newMentionRecipients.length > 0) {
      runInBackground(
        c,
        async () => {
          await Promise.all(
            newMentionRecipients.map((m) =>
              createOrUpdateNotification(c.env, {
                recipientId: m.userId,
                actorId: user.id,
                type: 'mention',
                postId,
                commentId: null,
                contentPreview: editPreview,
              }),
            ),
          );
        },
        'post-edit-mention-notifications',
      );
    }

    runInBackground(
      c,
      async () => {
        const interactorRows = await c.env.DB.prepare(
          `SELECT user_id
           FROM (
             SELECT user_id, created_at FROM post_reposts WHERE post_id = ? AND user_id != ?
             UNION ALL
             SELECT user_id, created_at FROM post_bookmarks WHERE post_id = ? AND user_id != ?
           )
           GROUP BY user_id
           ORDER BY MAX(created_at) DESC
           LIMIT ?`,
        )
          .bind(
            postId,
            user.id,
            postId,
            user.id,
            POST_EDIT_NOTIFICATION_MAX_RECIPIENTS,
          )
          .all<{ user_id: string }>();

        const recipientIds = (interactorRows.results ?? []).map(
          (row) => row.user_id,
        );
        if (recipientIds.length === 0) {
          return;
        }
        const sharedRealtimeBudget = createSinglePublishRealtimeBudget(
          c.env,
          'post-edit-interactors',
        );
        const sharedWebPushBudget = isWebPushConfigured(c.env)
          ? createWebPushFanoutBudget(c.env)
          : undefined;
        await createOrUpdateNotificationsBatch(c.env, {
          recipientIds,
          actorId: user.id,
          type: 'post_edit',
          postId,
          commentId: null,
          contentPreview: editPreview,
          realtimeBudget: sharedRealtimeBudget,
          webPushBudget: sharedWebPushBudget,
        });
      },
      'post-edit-interactor-notifications',
    );
  } else if (
    hasReplyPolicyChanged ||
    hasQuotePolicyChanged ||
    hasLanguageChanged ||
    hasHideLinkPreviewChanged
  ) {
    const createdAtMs = Date.parse(existing.created_at);
    const nowMs = Date.now();
    const updatedAtIso = Number.isFinite(createdAtMs)
      ? new Date(Math.max(nowMs, createdAtMs + 1)).toISOString()
      : new Date(nowMs).toISOString();

    await c.env.DB.prepare(
      `UPDATE posts
       SET reply_policy = ?, reply_rules_json = ?, quote_policy = ?, language = ?, hide_link_preview = ?, updated_at = ?
       WHERE id = ?`,
    )
      .bind(
        replyPolicy,
        replyRulesJson,
        quotePolicy,
        language,
        hideLinkPreview ? 1 : 0,
        updatedAtIso,
        postId,
      )
      .run();
  }

  invalidatePublicApiCache('posts:');

  const postQuery = buildPostSelectQuery({
    includeViewerState: true,
    whereClause: 'WHERE p.id = ?',
    limitClause: 'LIMIT 1',
  });
  const updatedRow = await c.env.DB.prepare(postQuery)
    .bind(user.id, user.id, user.id, user.id, postId)
    .first<PostRow>();

  if (!updatedRow) {
    return c.json({ error: '帖子不存在' }, 404);
  }

  const [hydratedPost] = await hydratePosts(c.env.DB, [updatedRow], user.id, {
    moderationListGate: getSessionModerationListGate(user),
  });
  return c.json({
    ok: true,
    post: hydratedPost,
  });
});

const DEFAULT_INTERACTIONS_PAGE_LIMIT = 20;
const MAX_INTERACTIONS_PAGE_LIMIT = 50;

interface PostInteractionUserRow {
  id: string;
  nickname: string;
  avatar_seed: string;
  avatar_url: string;
  bio: string;
  is_official: number;
  official_badge: string;
  is_private: number;
  interacted_at: string;
  is_following: number;
  follows_you: number;
  has_requested_follow: number;
}

interface QuoteInteractionPostRow extends PostRow {
  is_detached?: number | null;
}

function parseInteractionPagination(
  c: Context<AppEnv>,
): { ok: true; limit: number; offset: number } | { ok: false; error: string } {
  const limitRaw = c.req.query('limit');
  const offsetRaw = c.req.query('offset');
  const limit =
    limitRaw !== undefined ? Number(limitRaw) : DEFAULT_INTERACTIONS_PAGE_LIMIT;
  const offset = offsetRaw !== undefined ? Number(offsetRaw) : 0;

  if (
    limitRaw === '' ||
    offsetRaw === '' ||
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > MAX_INTERACTIONS_PAGE_LIMIT ||
    !Number.isInteger(offset) ||
    offset < 0
  ) {
    return { ok: false, error: '分页参数无效' };
  }

  return { ok: true, limit, offset };
}

async function resolvePostInteractionAccess(
  c: Context<AppEnv>,
  postId: string,
  viewerId: string | null,
): Promise<
  | { ok: true; post: { id: string; author_id: string; visibility: string } }
  | {
      ok: false;
      status: 403 | 404;
      error: string;
      requiresAuth?: boolean;
      restrictedForLoggedOut?: boolean;
    }
> {
  const post = await c.env.DB.prepare(
    `SELECT p.id, p.author_id, COALESCE(p.visibility, 'public') AS visibility,
            COALESCE(u.hide_from_logged_out, 0) AS author_hide_from_logged_out
     FROM posts p
     LEFT JOIN users u ON u.id = p.author_id
     WHERE p.id = ?
     LIMIT 1`,
  )
    .bind(postId)
    .first<{
      id: string;
      author_id: string;
      visibility: string;
      author_hide_from_logged_out?: number | null;
    }>();

  if (!post) {
    return { ok: false, status: 404, error: '帖子不存在' };
  }

  if (!viewerId && post.author_hide_from_logged_out) {
    c.header('Vary', 'Cookie');
    c.header('Cache-Control', 'private, no-store');
    return {
      ok: false,
      status: 403,
      error: '该动态仅登录用户可见，请登录后查看',
      requiresAuth: true,
      restrictedForLoggedOut: true,
    };
  }

  if (viewerId && viewerId !== post.author_id) {
    const blocked = await hasBlockBetween(c.env.DB, viewerId, post.author_id);
    if (blocked) {
      c.header('Vary', 'Cookie');
      c.header('Cache-Control', 'private, no-store');
      return { ok: false, status: 404, error: '帖子不存在' };
    }
  }

  const visibility = normalizePostVisibility(post.visibility);
  if (visibility === 'followers') {
    const canView = await checkPostViewAccess(c.env.DB, {
      postId,
      postAuthorId: post.author_id,
      visibility,
      viewerId,
    });
    if (!canView) {
      c.header('Vary', 'Cookie');
      c.header('Cache-Control', 'private, no-store');
      return { ok: false, status: 404, error: '帖子不存在' };
    }
  }

  if (viewerId || visibility !== 'public') {
    c.header('Vary', 'Cookie');
    c.header('Cache-Control', 'private, no-store');
  }

  return { ok: true, post };
}

async function handlePostInteractionUsersList(
  c: Context<AppEnv>,
  postId: string,
  tableName: 'post_likes' | 'post_reposts',
) {
  const pagination = parseInteractionPagination(c);
  if (!pagination.ok) {
    return c.json({ error: pagination.error }, 400);
  }

  const user = await getSessionUser(c);
  const viewerId = user?.id ?? null;

  const access = await resolvePostInteractionAccess(c, postId, viewerId);
  if (!access.ok) {
    return c.json(
      {
        error: access.error,
        ...(access.requiresAuth ? { requiresAuth: true } : {}),
        ...(access.restrictedForLoggedOut
          ? { restrictedForLoggedOut: true }
          : {}),
      },
      access.status,
    );
  }

  const nowIso = new Date().toISOString();
  const whereClauses: string[] = ['pi.post_id = ?'];
  const whereParams: string[] = [postId];

  if (viewerId) {
    const safety = buildAuthorVisibilityFilter(
      'pi.user_id',
      viewerId,
      nowIso,
      getSessionModerationListGate(user),
    );
    whereClauses.push(...safety.clauses);
    whereParams.push(...safety.params);
  } else {
    whereClauses.push('COALESCE(u.hide_from_logged_out, 0) = 0');
  }

  const whereSql = whereClauses.join(' AND ');
  const countStmt = c.env.DB.prepare(
    `SELECT COUNT(*) AS total
     FROM ${tableName} pi
     JOIN users u ON u.id = pi.user_id
     WHERE ${whereSql}`,
  ).bind(...whereParams);

  const listStmt = viewerId
    ? c.env.DB.prepare(
        `SELECT u.id, u.nickname, u.avatar_seed,
                COALESCE(up.avatar_url, '') AS avatar_url,
                COALESCE(up.bio, '') AS bio,
                CASE WHEN oa.user_id IS NOT NULL THEN 1 ELSE 0 END AS is_official,
                COALESCE(oa.badge_label, '') AS official_badge,
                COALESCE(u.is_private, 0) AS is_private,
                pi.created_at AS interacted_at,
                CASE WHEN EXISTS (
                  SELECT 1 FROM user_follows uf WHERE uf.follower_id = ? AND uf.following_id = u.id
                ) THEN 1 ELSE 0 END AS is_following,
                CASE WHEN EXISTS (
                  SELECT 1 FROM user_follows uf WHERE uf.follower_id = u.id AND uf.following_id = ?
                ) THEN 1 ELSE 0 END AS follows_you,
                CASE WHEN EXISTS (
                  SELECT 1 FROM follow_requests fr WHERE fr.requester_id = ? AND fr.target_id = u.id
                ) THEN 1 ELSE 0 END AS has_requested_follow
         FROM ${tableName} pi
         JOIN users u ON u.id = pi.user_id
         LEFT JOIN user_profiles up ON up.user_id = u.id
         LEFT JOIN official_accounts oa ON oa.user_id = u.id
         WHERE ${whereSql}
         ORDER BY pi.created_at DESC, u.id ASC
         LIMIT ? OFFSET ?`,
      ).bind(
        viewerId,
        viewerId,
        viewerId,
        ...whereParams,
        pagination.limit,
        pagination.offset,
      )
    : c.env.DB.prepare(
        `SELECT u.id, u.nickname, u.avatar_seed,
                COALESCE(up.avatar_url, '') AS avatar_url,
                COALESCE(up.bio, '') AS bio,
                CASE WHEN oa.user_id IS NOT NULL THEN 1 ELSE 0 END AS is_official,
                COALESCE(oa.badge_label, '') AS official_badge,
                COALESCE(u.is_private, 0) AS is_private,
                pi.created_at AS interacted_at,
                0 AS is_following,
                0 AS follows_you,
                0 AS has_requested_follow
         FROM ${tableName} pi
         JOIN users u ON u.id = pi.user_id
         LEFT JOIN user_profiles up ON up.user_id = u.id
         LEFT JOIN official_accounts oa ON oa.user_id = u.id
         WHERE ${whereSql}
         ORDER BY pi.created_at DESC, u.id ASC
         LIMIT ? OFFSET ?`,
      ).bind(...whereParams, pagination.limit, pagination.offset);

  const [countRes, listRes] = await c.env.DB.batch([countStmt, listStmt]);
  const total = Number(
    (countRes?.results?.[0] as { total?: number } | undefined)?.total ?? 0,
  );
  const rows = (listRes?.results ?? []) as PostInteractionUserRow[];
  const items = rows.map((row) => {
    const isOfficial = Boolean(row.is_official);
    return {
      id: row.id,
      nickname: row.nickname,
      avatarSeed: row.avatar_seed,
      avatarUrl: row.avatar_url ?? '',
      bio: row.bio ?? '',
      isOfficial,
      ...(isOfficial ? { officialBadge: row.official_badge || '官方' } : {}),
      isPrivate: Boolean(row.is_private),
      isFollowing: Boolean(row.is_following),
      followsYou: Boolean(row.follows_you),
      hasRequestedFollow: Boolean(row.has_requested_follow),
      interactedAt: row.interacted_at,
    };
  });

  return c.json({
    items,
    total,
    hasMore: pagination.offset + items.length < total,
  });
}

postRoutes.get('/:id/likes', async (c) =>
  handlePostInteractionUsersList(c, c.req.param('id'), 'post_likes'),
);

postRoutes.get('/:id/reposts', async (c) =>
  handlePostInteractionUsersList(c, c.req.param('id'), 'post_reposts'),
);

postRoutes.get('/:id/quotes', async (c) => {
  const pagination = parseInteractionPagination(c);
  if (!pagination.ok) {
    return c.json({ error: pagination.error }, 400);
  }

  const postId = c.req.param('id');
  const user = await getSessionUser(c);
  const viewerId = user?.id ?? null;

  const access = await resolvePostInteractionAccess(c, postId, viewerId);
  if (!access.ok) {
    return c.json(
      {
        error: access.error,
        ...(access.requiresAuth ? { requiresAuth: true } : {}),
        ...(access.restrictedForLoggedOut
          ? { restrictedForLoggedOut: true }
          : {}),
      },
      access.status,
    );
  }

  const isOriginalAuthor = Boolean(
    viewerId && viewerId === access.post.author_id,
  );
  const nowIso = new Date().toISOString();

  const whereClauses: string[] = ['p.quoted_post_id = ?'];
  const whereParams: string[] = [postId];

  if (!isOriginalAuthor) {
    whereClauses.push('dq.quoting_post_id IS NULL');
  }

  if (viewerId) {
    whereClauses.push(
      `(COALESCE(p.visibility, 'public') != 'followers'
        OR p.author_id = ?
        OR EXISTS (SELECT 1 FROM user_follows uf WHERE uf.follower_id = ? AND uf.following_id = p.author_id)
        OR EXISTS (SELECT 1 FROM post_mentions pm_vis WHERE pm_vis.post_id = p.id AND pm_vis.mentioned_user_id = ?))`,
    );
    whereParams.push(viewerId, viewerId, viewerId);

    const safety = buildAuthorVisibilityFilter(
      'p.author_id',
      viewerId,
      nowIso,
      getSessionModerationListGate(user),
    );
    whereClauses.push(...safety.clauses);
    whereParams.push(...safety.params);
  } else {
    whereClauses.push("COALESCE(p.visibility, 'public') != 'followers'");
    whereClauses.push('COALESCE(u.hide_from_logged_out, 0) = 0');
  }

  const whereSql = whereClauses.join(' AND ');
  const countStmt = c.env.DB.prepare(
    `SELECT COUNT(*) AS total
     FROM posts p
     JOIN users u ON u.id = p.author_id
     LEFT JOIN detached_quotes dq
       ON dq.quoted_post_id = p.quoted_post_id AND dq.quoting_post_id = p.id
     WHERE ${whereSql}`,
  ).bind(...whereParams);

  const listQuery = buildPostSelectQuery({
    includeViewerState: Boolean(viewerId),
    contentMode: 'list',
    extraSelectSql:
      'CASE WHEN dq.quoting_post_id IS NOT NULL THEN 1 ELSE 0 END AS is_detached',
    extraJoinSql:
      'LEFT JOIN detached_quotes dq ON dq.quoted_post_id = p.quoted_post_id AND dq.quoting_post_id = p.id',
    whereClause: whereSql,
    orderByClause: 'p.created_at DESC, p.id DESC',
    limitClause: 'LIMIT ? OFFSET ?',
  });

  const listStmt = viewerId
    ? c.env.DB.prepare(listQuery).bind(
        viewerId,
        viewerId,
        viewerId,
        viewerId,
        ...whereParams,
        pagination.limit,
        pagination.offset,
      )
    : c.env.DB.prepare(listQuery).bind(
        ...whereParams,
        pagination.limit,
        pagination.offset,
      );

  const [countRes, listRes] = await c.env.DB.batch([countStmt, listStmt]);
  const total = Number(
    (countRes?.results?.[0] as { total?: number } | undefined)?.total ?? 0,
  );
  const rows = (listRes?.results ?? []) as QuoteInteractionPostRow[];
  const hydrated = await hydratePosts(c.env.DB, rows, viewerId, {
    mode: 'list',
    skipQuotedPostHydration: true,
    nowIso,
    moderationListGate: getSessionModerationListGate(user),
  });
  const items = hydrated.map((item, idx) => ({
    ...item,
    isDetached: Boolean(rows[idx]?.is_detached),
  }));

  return c.json({
    items,
    total,
    hasMore: pagination.offset + items.length < total,
  });
});

postRoutes.post('/:id/quotes/:quotingPostId/detach', async (c) => {
  const user = await getSessionUser(c);
  if (!user) {
    return c.json({ error: '请先登录后再操作' }, 401);
  }

  const quotedPostId = c.req.param('id');
  const quotingPostId = c.req.param('quotingPostId');

  const [originalPostRes, quotingPostRes] = await c.env.DB.batch([
    c.env.DB.prepare(
      'SELECT id, author_id FROM posts WHERE id = ? LIMIT 1',
    ).bind(quotedPostId),
    c.env.DB.prepare(
      'SELECT id, author_id, quoted_post_id FROM posts WHERE id = ? LIMIT 1',
    ).bind(quotingPostId),
  ]);

  const originalPost = originalPostRes?.results?.[0] as
    | { id: string; author_id: string }
    | undefined;
  const quotingPost = quotingPostRes?.results?.[0] as
    | { id: string; author_id: string; quoted_post_id: string | null }
    | undefined;

  if (!originalPost) {
    return c.json({ error: '原动态不存在或已删除' }, 404);
  }
  if (originalPost.author_id !== user.id) {
    return c.json({ error: '仅原动态作者可以解除引用' }, 403);
  }
  if (!quotingPost || quotingPost.quoted_post_id !== quotedPostId) {
    return c.json({ error: '目标引用动态不存在或未引用该原动态' }, 404);
  }

  const nowIso = new Date().toISOString();
  await c.env.DB.prepare(
    `INSERT OR IGNORE INTO detached_quotes (quoted_post_id, quoting_post_id, detached_by, created_at)
     VALUES (?, ?, ?, ?)`,
  )
    .bind(quotedPostId, quotingPostId, user.id, nowIso)
    .run();

  invalidatePublicApiCache('posts:');

  return c.json({
    ok: true,
    detached: true,
    quotedPostId,
    quotingPostId,
  });
});

postRoutes.delete('/:id/quotes/:quotingPostId/detach', async (c) => {
  const user = await getSessionUser(c);
  if (!user) {
    return c.json({ error: '请先登录后再操作' }, 401);
  }

  const quotedPostId = c.req.param('id');
  const quotingPostId = c.req.param('quotingPostId');

  const originalPost = await c.env.DB.prepare(
    `SELECT p.id, p.author_id, p.content, p.image_url, p.images_json, p.tags_json,
            p.content_warning, p.is_sensitive, p.quote_policy, p.visibility,
            p.created_at, p.edited_at,
            u.nickname AS author_nickname, u.avatar_seed AS author_avatar_seed,
            COALESCE(up.avatar_url, '') AS author_avatar_url,
            CASE WHEN oa.user_id IS NOT NULL THEN 1 ELSE 0 END AS author_is_official,
            COALESCE(oa.badge_label, '') AS author_official_badge
     FROM posts p
     JOIN users u ON u.id = p.author_id
     LEFT JOIN user_profiles up ON up.user_id = u.id
     LEFT JOIN official_accounts oa ON oa.user_id = u.id
     WHERE p.id = ?
     LIMIT 1`,
  )
    .bind(quotedPostId)
    .first<QuotedPostRow>();

  if (!originalPost) {
    return c.json({ error: '原动态不存在或已删除' }, 404);
  }
  if (originalPost.author_id !== user.id) {
    return c.json({ error: '仅原动态作者可以恢复引用' }, 403);
  }

  await c.env.DB.prepare(
    'DELETE FROM detached_quotes WHERE quoted_post_id = ? AND quoting_post_id = ?',
  )
    .bind(quotedPostId, quotingPostId)
    .run();

  invalidatePublicApiCache('posts:');

  return c.json({
    ok: true,
    detached: false,
    quotedPostId,
    quotingPostId,
    quotedPost: serializeQuotedPost(originalPost),
  });
});

postRoutes.delete('/:id', async (c) => {
  const user = await getSessionUser(c);
  if (!user) {
    return c.json({ error: '请先登录' }, 401);
  }

  const postId = c.req.param('id');
  const existing = await c.env.DB.prepare(
    'SELECT id, author_id FROM posts WHERE id = ? LIMIT 1',
  )
    .bind(postId)
    .first<{ id: string; author_id: string }>();

  if (!existing) {
    return c.json({ error: '帖子不存在' }, 404);
  }
  if (existing.author_id !== user.id) {
    return c.json({ error: '无权删除他人发布的帖子' }, 403);
  }

  await deletePostCascade(c.env, postId, c);
  invalidatePublicPostCountCache();

  return c.json({ ok: true });
});

postRoutes.post('/:id/poll/vote', async (c) => {
  const user = await getSessionUser(c);
  if (!user) {
    return c.json({ error: '请先登录后再参与投票' }, 401);
  }

  const postId = c.req.param('id');
  const body = await c.req.json<{ optionIds?: unknown }>().catch(() => null);
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return c.json({ error: '请求格式错误' }, 400);
  }

  if (!Array.isArray(body.optionIds) || body.optionIds.length === 0) {
    return c.json({ error: '请至少选择一个投票选项' }, 400);
  }

  const optionIds: string[] = [];
  const seenOptionIds = new Set<string>();
  for (const rawId of body.optionIds) {
    if (typeof rawId !== 'string' || !rawId.trim()) {
      return c.json({ error: '所选投票选项无效' }, 400);
    }
    const id = rawId.trim();
    if (seenOptionIds.has(id)) {
      return c.json({ error: '不能重复选择同一投票选项' }, 400);
    }
    seenOptionIds.add(id);
    optionIds.push(id);
  }

  const [pollRes, optionsRes, existingVotesRes] = await c.env.DB.batch([
    c.env.DB.prepare(
      `SELECT id, post_id, multiple, hide_totals, expires_at, voters_count, votes_count, created_at
       FROM post_polls
       WHERE post_id = ?
       LIMIT 1`,
    ).bind(postId),
    c.env.DB.prepare(
      `SELECT o.id, o.poll_id, o.position, o.label, o.votes_count
       FROM post_poll_options o
       JOIN post_polls pp ON pp.id = o.poll_id
       WHERE pp.post_id = ?
       ORDER BY o.position ASC`,
    ).bind(postId),
    c.env.DB.prepare(
      `SELECT v.poll_id, v.option_id
       FROM post_poll_votes v
       JOIN post_polls pp ON pp.id = v.poll_id
       WHERE pp.post_id = ? AND v.user_id = ?`,
    ).bind(postId, user.id),
  ]);

  const pollRow = (pollRes.results?.[0] as PostPollRow | undefined) ?? null;
  if (!pollRow) {
    return c.json({ error: '该动态未发起投票' }, 404);
  }

  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  if (Date.parse(pollRow.expires_at) <= nowMs) {
    return c.json({ error: '该投票已结束，无法继续投票' }, 400);
  }

  if (!pollRow.multiple && optionIds.length > 1) {
    return c.json({ error: '该投票为单选模式，只能选择 1 个选项' }, 400);
  }

  const pollOptionRows = (optionsRes.results ?? []) as PostPollOptionRow[];
  const validOptionIds = new Set(pollOptionRows.map((opt) => opt.id));
  for (const id of optionIds) {
    if (!validOptionIds.has(id)) {
      return c.json({ error: '所选投票选项无效' }, 400);
    }
  }

  const existingVotes = (existingVotesRes.results ?? []) as PostPollVoteRow[];
  if (existingVotes.length > 0) {
    return c.json({ error: '您已经参与过该投票，不能重复投票' }, 409);
  }

  const placeholders = optionIds.map(() => '?').join(', ');
  const [updatePollRes, , , latestPollRes, latestOptionsRes, latestVotesRes] =
    await c.env.DB.batch([
      c.env.DB.prepare(
        `UPDATE post_polls
         SET voters_count = voters_count + 1,
             votes_count = votes_count + ?
         WHERE id = ?
           AND expires_at > ?
           AND NOT EXISTS (
             SELECT 1 FROM post_poll_votes
             WHERE poll_id = ? AND user_id = ?
           )`,
      ).bind(optionIds.length, pollRow.id, nowIso, pollRow.id, user.id),
      c.env.DB.prepare(
        `UPDATE post_poll_options
         SET votes_count = votes_count + 1
         WHERE poll_id = ?
           AND id IN (${placeholders})
           AND EXISTS (
             SELECT 1 FROM post_polls
             WHERE id = ? AND expires_at > ?
           )
           AND NOT EXISTS (
             SELECT 1 FROM post_poll_votes
             WHERE poll_id = ? AND user_id = ?
           )`,
      ).bind(pollRow.id, ...optionIds, pollRow.id, nowIso, pollRow.id, user.id),
      c.env.DB.prepare(
        `INSERT INTO post_poll_votes (poll_id, option_id, user_id, created_at)
         SELECT ?, id, ?, ?
         FROM post_poll_options
         WHERE poll_id = ?
           AND id IN (${placeholders})
           AND EXISTS (
             SELECT 1 FROM post_polls
             WHERE id = ? AND expires_at > ?
           )
           AND NOT EXISTS (
             SELECT 1 FROM post_poll_votes
             WHERE poll_id = ? AND user_id = ?
           )`,
      ).bind(
        pollRow.id,
        user.id,
        nowIso,
        pollRow.id,
        ...optionIds,
        pollRow.id,
        nowIso,
        pollRow.id,
        user.id,
      ),
      c.env.DB.prepare(
        `SELECT id, post_id, multiple, hide_totals, expires_at, voters_count, votes_count, created_at
         FROM post_polls
         WHERE id = ?
         LIMIT 1`,
      ).bind(pollRow.id),
      c.env.DB.prepare(
        `SELECT id, poll_id, position, label, votes_count
         FROM post_poll_options
         WHERE poll_id = ?
         ORDER BY position ASC`,
      ).bind(pollRow.id),
      c.env.DB.prepare(
        `SELECT poll_id, option_id
         FROM post_poll_votes
         WHERE poll_id = ? AND user_id = ?`,
      ).bind(pollRow.id, user.id),
    ]);

  const latestPollRow =
    (latestPollRes.results?.[0] as PostPollRow | undefined) ?? pollRow;
  const latestOptionRows = (latestOptionsRes.results ??
    []) as PostPollOptionRow[];
  const latestVoteRows = (latestVotesRes.results ?? []) as PostPollVoteRow[];

  if (Number(updatePollRes.meta.changes ?? 0) === 0) {
    if (latestVoteRows.length > 0) {
      return c.json({ error: '您已经参与过该投票，不能重复投票' }, 409);
    }
    if (Date.parse(latestPollRow.expires_at) <= Date.now()) {
      return c.json({ error: '该投票已结束，无法继续投票' }, 400);
    }
    return c.json({ error: '投票状态已变更，请刷新后重试' }, 409);
  }

  const ownOptionIdSet = new Set(latestVoteRows.map((v) => v.option_id));
  const poll = serializePoll(
    latestPollRow,
    latestOptionRows,
    ownOptionIdSet,
    Date.now(),
  );

  return c.json({ ok: true, poll });
});

postRoutes.post('/:id/like', async (c) => {
  const user = await getSessionUser(c);
  if (!user) {
    return c.json({ error: '请先登录后再点赞' }, 401);
  }

  const postId = c.req.param('id');
  const post = await c.env.DB.prepare(
    `SELECT
       p.id,
       p.author_id,
       ${buildContentPreviewSqlExpr('p.content', 'content', CONTENT_PREVIEW_80_SQL_PREFIX_CHARS)},
       COALESCE(p.content_warning, '') AS content_warning,
       COALESCE(p.self_labels_json, '[]') AS self_labels_json,
       p.likes_count,
       p.visibility,
       EXISTS(
         SELECT 1 FROM post_likes pl
         WHERE pl.post_id = p.id AND pl.user_id = ?
       ) AS already_liked,
       CASE
         WHEN p.visibility = 'followers' THEN EXISTS(
           SELECT 1 FROM user_follows uf
           WHERE uf.follower_id = ? AND uf.following_id = p.author_id
         )
         ELSE 0
       END AS viewer_follows_author,
       CASE
         WHEN p.visibility = 'followers' THEN EXISTS(
           SELECT 1 FROM post_mentions pm
           WHERE pm.post_id = p.id AND pm.mentioned_user_id = ?
         )
         ELSE 0
       END AS viewer_is_mentioned
     FROM posts p
     WHERE p.id = ?
     LIMIT 1`,
  )
    .bind(user.id, user.id, user.id, postId)
    .first<{
      id: string;
      author_id: string;
      content: string;
      content_warning: string;
      self_labels_json?: string | null;
      likes_count: number;
      visibility?: string | null;
      already_liked: number;
      viewer_follows_author: number;
      viewer_is_mentioned: number;
    }>();

  if (!post) {
    return c.json({ error: '帖子不存在' }, 404);
  }

  if (
    !canViewPostVisibility({
      visibility: normalizePostVisibility(post.visibility),
      postAuthorId: post.author_id,
      viewerId: user.id,
      viewerFollowsAuthor: Boolean(post.viewer_follows_author),
      viewerIsMentioned: Boolean(post.viewer_is_mentioned),
    })
  ) {
    return c.json({ error: '帖子不存在' }, 404);
  }

  const alreadyLiked = Boolean(post.already_liked);
  let liked = !alreadyLiked;
  let likesCount = Number(post.likes_count ?? 0);
  const nowIso = new Date().toISOString();

  if (alreadyLiked) {
    const delRes = await c.env.DB.prepare(
      'DELETE FROM post_likes WHERE post_id = ? AND user_id = ?',
    )
      .bind(postId, user.id)
      .run();

    if (delRes.meta.changes && delRes.meta.changes > 0) {
      const [updateRes] = await c.env.DB.batch([
        c.env.DB.prepare(
          'UPDATE posts SET likes_count = MAX(0, likes_count - 1) WHERE id = ? RETURNING likes_count',
        ).bind(postId),
        buildTopicHeatDeltaStatement(
          c.env.DB,
          postId,
          -TOPIC_HEAT_WEIGHTS.like,
          nowIso,
        ),
      ]);
      const updatedRow = updateRes.results?.[0] as
        | { likes_count: number }
        | undefined;
      likesCount = Number(
        updatedRow?.likes_count ?? Math.max(0, likesCount - 1),
      );
      if (post.author_id !== user.id) {
        runInBackground(
          c,
          () =>
            clearUnreadLikeNotification(c.env, {
              recipientId: post.author_id,
              actorId: user.id,
              postId,
            }),
          'post-unlike-notification',
        );
      }
    }
    liked = false;
  } else {
    const insRes = await c.env.DB.prepare(
      'INSERT OR IGNORE INTO post_likes (post_id, user_id, created_at) VALUES (?, ?, ?)',
    )
      .bind(postId, user.id, nowIso)
      .run();

    if (insRes.meta.changes && insRes.meta.changes > 0) {
      const [updateRes] = await c.env.DB.batch([
        c.env.DB.prepare(
          'UPDATE posts SET likes_count = likes_count + 1 WHERE id = ? RETURNING likes_count',
        ).bind(postId),
        buildTopicHeatDeltaStatement(
          c.env.DB,
          postId,
          TOPIC_HEAT_WEIGHTS.like,
          nowIso,
        ),
      ]);
      const updatedRow = updateRes.results?.[0] as
        | { likes_count: number }
        | undefined;
      likesCount = Number(updatedRow?.likes_count ?? likesCount + 1);
      if (post.author_id !== user.id) {
        const preview = projectProtectedContent({
          content: post.content,
          contentWarning: post.content_warning,
          selfLabels: post.self_labels_json,
          maxLength: 80,
        }).summaryText;
        runInBackground(
          c,
          () =>
            createOrUpdateNotification(c.env, {
              recipientId: post.author_id,
              actorId: user.id,
              type: 'like',
              postId,
              contentPreview: preview,
            }),
          'post-like-notification',
        );
      }
    }
    liked = true;
  }

  return c.json({
    ok: true,
    liked,
    likesCount,
  });
});

postRoutes.post('/:id/view', async (c) => {
  const postId = c.req.param('id');
  const post = await c.env.DB.prepare(
    'SELECT id, author_id, visibility FROM posts WHERE id = ? LIMIT 1',
  )
    .bind(postId)
    .first<{ id: string; author_id: string; visibility?: string | null }>();

  if (!post) {
    return c.json({ error: '帖子不存在' }, 404);
  }

  if (normalizePostVisibility(post.visibility) === 'followers') {
    const user = await getSessionUser(c);
    const canView = await checkPostViewAccess(c.env.DB, {
      postId,
      postAuthorId: post.author_id,
      visibility: 'followers',
      viewerId: user?.id ?? null,
    });
    if (!canView) {
      return c.json({ error: '帖子不存在' }, 404);
    }
  }

  const viewsCount = await incrementPostMetricCounter(c.env.DB, postId, 'view');
  if (viewsCount === null) {
    return c.json({ error: '帖子不存在' }, 404);
  }
  return c.json({
    ok: true,
    viewsCount,
  });
});

postRoutes.post('/:id/bookmark', async (c) => {
  const user = await getSessionUser(c);
  if (!user) {
    return c.json({ error: '请先登录后再收藏' }, 401);
  }

  const postId = c.req.param('id');
  const post = await c.env.DB.prepare(
    `SELECT
       p.id,
       p.author_id,
       p.visibility,
       EXISTS(
         SELECT 1 FROM post_bookmarks pb
         WHERE pb.post_id = p.id AND pb.user_id = ?
       ) AS already_bookmarked,
       CASE
         WHEN p.visibility = 'followers' THEN EXISTS(
           SELECT 1 FROM user_follows uf
           WHERE uf.follower_id = ? AND uf.following_id = p.author_id
         )
         ELSE 0
       END AS viewer_follows_author,
       CASE
         WHEN p.visibility = 'followers' THEN EXISTS(
           SELECT 1 FROM post_mentions pm
           WHERE pm.post_id = p.id AND pm.mentioned_user_id = ?
         )
         ELSE 0
       END AS viewer_is_mentioned
     FROM posts p
     WHERE p.id = ?
     LIMIT 1`,
  )
    .bind(user.id, user.id, user.id, postId)
    .first<{
      id: string;
      author_id: string;
      visibility?: string | null;
      already_bookmarked: number;
      viewer_follows_author: number;
      viewer_is_mentioned: number;
    }>();

  if (!post) {
    return c.json({ error: '帖子不存在' }, 404);
  }

  if (
    !canViewPostVisibility({
      visibility: normalizePostVisibility(post.visibility),
      postAuthorId: post.author_id,
      viewerId: user.id,
      viewerFollowsAuthor: Boolean(post.viewer_follows_author),
      viewerIsMentioned: Boolean(post.viewer_is_mentioned),
    })
  ) {
    return c.json({ error: '帖子不存在' }, 404);
  }

  const rawBody = await c.req
    .json<{ restoreCollectionIds?: unknown }>()
    .catch(() => null);
  const hasRestoreCollectionIds = Array.isArray(rawBody?.restoreCollectionIds);
  const requestedRestoreCollectionIds = hasRestoreCollectionIds
    ? Array.from(
        new Set(
          (rawBody.restoreCollectionIds as unknown[])
            .filter((item): item is string => typeof item === 'string')
            .map((item) => item.trim())
            .filter((item) => item.length > 0),
        ),
      ).slice(0, 50)
    : [];

  const alreadyBookmarked = Boolean(post.already_bookmarked);
  const nowIso = new Date().toISOString();
  let bookmarkDelta = 0;
  let nextBookmarked = !alreadyBookmarked;
  let removedCollectionIds: string[] | undefined;
  let restoredCollectionIds: string[] | undefined;

  if (alreadyBookmarked && !hasRestoreCollectionIds) {
    nextBookmarked = false;
    const removedColRows = await c.env.DB.prepare(
      `SELECT collection_id
       FROM bookmark_collection_items
       WHERE user_id = ? AND post_id = ?
       ORDER BY added_at ASC, collection_id ASC`,
    )
      .bind(user.id, postId)
      .all<{ collection_id: string }>();
    removedCollectionIds = (removedColRows.results ?? []).map(
      (row) => row.collection_id,
    );

    const [delRes] = await c.env.DB.batch([
      c.env.DB.prepare(
        'DELETE FROM post_bookmarks WHERE post_id = ? AND user_id = ?',
      ).bind(postId, user.id),
      c.env.DB.prepare(
        'DELETE FROM bookmark_collection_items WHERE user_id = ? AND post_id = ?',
      ).bind(user.id, postId),
    ]);
    if (delRes.meta.changes && delRes.meta.changes > 0) {
      bookmarkDelta = -1;
    }
  } else {
    nextBookmarked = true;
    let validCollectionIds: string[] = [];
    if (requestedRestoreCollectionIds.length > 0) {
      const placeholders = requestedRestoreCollectionIds
        .map(() => '?')
        .join(',');
      const ownedCols = await c.env.DB.prepare(
        `SELECT id
         FROM bookmark_collections
         WHERE owner_id = ? AND id IN (${placeholders})`,
      )
        .bind(user.id, ...requestedRestoreCollectionIds)
        .all<{ id: string }>();
      const ownedSet = new Set((ownedCols.results ?? []).map((row) => row.id));
      validCollectionIds = requestedRestoreCollectionIds.filter((id) =>
        ownedSet.has(id),
      );
    }

    const statements = [
      c.env.DB.prepare(
        'INSERT OR IGNORE INTO post_bookmarks (post_id, user_id, created_at) VALUES (?, ?, ?)',
      ).bind(postId, user.id, nowIso),
      ...validCollectionIds.map((collectionId) =>
        c.env.DB.prepare(
          `INSERT OR IGNORE INTO bookmark_collection_items (collection_id, post_id, user_id, added_at)
           VALUES (?, ?, ?, ?)`,
        ).bind(collectionId, postId, user.id, nowIso),
      ),
      ...(validCollectionIds.length > 0
        ? [
            c.env.DB.prepare(
              `UPDATE bookmark_collections
               SET updated_at = ?
               WHERE owner_id = ? AND id IN (${validCollectionIds.map(() => '?').join(',')})`,
            ).bind(nowIso, user.id, ...validCollectionIds),
          ]
        : []),
    ];

    const [insRes] = await c.env.DB.batch(statements);
    if (insRes.meta.changes && insRes.meta.changes > 0) {
      bookmarkDelta = 1;
    }
    if (hasRestoreCollectionIds) {
      restoredCollectionIds = validCollectionIds;
    }
  }

  const metricsStmt = c.env.DB.prepare(
    `INSERT INTO post_metrics (post_id, views_count, bookmarks_count, shares_count, updated_at)
     VALUES (?, 0, (SELECT COUNT(*) FROM post_bookmarks WHERE post_id = ?), 0, ?)
     ON CONFLICT(post_id) DO UPDATE SET
       bookmarks_count = excluded.bookmarks_count,
       updated_at = excluded.updated_at
     RETURNING bookmarks_count`,
  ).bind(postId, postId, nowIso);

  let metricsRow: { bookmarks_count: number } | undefined;
  if (bookmarkDelta !== 0) {
    const [metricsRes] = await c.env.DB.batch([
      metricsStmt,
      buildTopicHeatDeltaStatement(
        c.env.DB,
        postId,
        bookmarkDelta * TOPIC_HEAT_WEIGHTS.bookmark,
        nowIso,
      ),
    ]);
    metricsRow = metricsRes.results?.[0] as
      | { bookmarks_count: number }
      | undefined;
  } else {
    metricsRow =
      (await metricsStmt.first<{ bookmarks_count: number }>()) ?? undefined;
  }

  const bookmarksCount = Math.max(0, Number(metricsRow?.bookmarks_count ?? 0));

  return c.json({
    ok: true,
    bookmarked: nextBookmarked,
    bookmarksCount,
    ...(removedCollectionIds !== undefined ? { removedCollectionIds } : {}),
    ...(restoredCollectionIds !== undefined ? { restoredCollectionIds } : {}),
  });
});

postRoutes.post('/:id/repost', async (c) => {
  const user = await getSessionUser(c);
  if (!user) {
    return c.json({ error: '请先登录后再转发' }, 401);
  }

  const postId = c.req.param('id');
  const post = await c.env.DB.prepare(
    `SELECT
       p.id,
       p.author_id,
       ${buildContentPreviewSqlExpr('p.content', 'content', CONTENT_PREVIEW_80_SQL_PREFIX_CHARS)},
       COALESCE(p.content_warning, '') AS content_warning,
       COALESCE(p.self_labels_json, '[]') AS self_labels_json,
       p.visibility,
       COALESCE(pm.reposts_count, 0) AS reposts_count,
       COALESCE(pm.quotes_count, 0) AS quotes_count
     FROM posts p
     LEFT JOIN post_metrics pm ON pm.post_id = p.id
     WHERE p.id = ?
     LIMIT 1`,
  )
    .bind(postId)
    .first<{
      id: string;
      author_id: string;
      content: string;
      content_warning: string;
      self_labels_json?: string | null;
      visibility?: string | null;
      reposts_count: number;
      quotes_count: number;
    }>();

  if (!post) {
    return c.json({ error: '帖子不存在' }, 404);
  }

  if (normalizePostVisibility(post.visibility) === 'followers') {
    return c.json({ error: POST_REPOST_FORBIDDEN_FOLLOWERS_ERROR }, 403);
  }

  const nowIso = new Date().toISOString();
  const insRes = await c.env.DB.prepare(
    'INSERT OR IGNORE INTO post_reposts (post_id, user_id, created_at) VALUES (?, ?, ?)',
  )
    .bind(postId, user.id, nowIso)
    .run();

  let repostsCount = Number(post.reposts_count ?? 0);
  let quotesCount = Number(post.quotes_count ?? 0);

  if (insRes.meta.changes && insRes.meta.changes > 0) {
    const [metricsRes] = await c.env.DB.batch([
      c.env.DB.prepare(
        `INSERT INTO post_metrics (post_id, views_count, bookmarks_count, shares_count, reposts_count, quotes_count, updated_at)
         VALUES (?, 0, 0, 0, 1, 0, ?)
         ON CONFLICT(post_id) DO UPDATE SET
           reposts_count = post_metrics.reposts_count + 1,
           updated_at = excluded.updated_at
         RETURNING reposts_count, quotes_count`,
      ).bind(postId, nowIso),
      buildTopicHeatDeltaStatement(
        c.env.DB,
        postId,
        TOPIC_HEAT_WEIGHTS.repost,
        nowIso,
      ),
    ]);
    const updatedRow = metricsRes.results?.[0] as
      | { reposts_count: number; quotes_count: number }
      | undefined;
    repostsCount = Number(updatedRow?.reposts_count ?? repostsCount + 1);
    quotesCount = Number(updatedRow?.quotes_count ?? quotesCount);

    if (post.author_id !== user.id) {
      const preview = projectProtectedContent({
        content: post.content,
        contentWarning: post.content_warning,
        selfLabels: post.self_labels_json,
        maxLength: 80,
      }).summaryText;
      runInBackground(
        c,
        () =>
          createOrUpdateNotification(c.env, {
            recipientId: post.author_id,
            actorId: user.id,
            type: 'repost',
            postId,
            contentPreview: preview,
          }),
        'post-repost-notification',
      );
    }
  }

  return c.json({
    ok: true,
    reposted: true,
    repostsCount,
    quotesCount,
  });
});

postRoutes.delete('/:id/repost', async (c) => {
  const user = await getSessionUser(c);
  if (!user) {
    return c.json({ error: '请先登录' }, 401);
  }

  const postId = c.req.param('id');
  const post = await c.env.DB.prepare(
    `SELECT
       p.id,
       p.author_id,
       COALESCE(pm.reposts_count, 0) AS reposts_count,
       COALESCE(pm.quotes_count, 0) AS quotes_count
     FROM posts p
     LEFT JOIN post_metrics pm ON pm.post_id = p.id
     WHERE p.id = ?
     LIMIT 1`,
  )
    .bind(postId)
    .first<{
      id: string;
      author_id: string;
      reposts_count: number;
      quotes_count: number;
    }>();

  if (!post) {
    return c.json({ error: '帖子不存在' }, 404);
  }

  const nowIso = new Date().toISOString();
  const delRes = await c.env.DB.prepare(
    'DELETE FROM post_reposts WHERE post_id = ? AND user_id = ?',
  )
    .bind(postId, user.id)
    .run();

  let repostsCount = Number(post.reposts_count ?? 0);
  let quotesCount = Number(post.quotes_count ?? 0);

  if (delRes.meta.changes && delRes.meta.changes > 0) {
    const [metricsRes] = await c.env.DB.batch([
      c.env.DB.prepare(
        `UPDATE post_metrics
         SET reposts_count = MAX(0, reposts_count - 1), updated_at = ?
         WHERE post_id = ?
         RETURNING reposts_count, quotes_count`,
      ).bind(nowIso, postId),
      buildTopicHeatDeltaStatement(
        c.env.DB,
        postId,
        -TOPIC_HEAT_WEIGHTS.repost,
        nowIso,
      ),
    ]);
    const updatedRow = metricsRes.results?.[0] as
      | { reposts_count: number; quotes_count: number }
      | undefined;
    repostsCount = Number(updatedRow?.reposts_count ?? 0);
    quotesCount = Number(updatedRow?.quotes_count ?? 0);

    if (post.author_id !== user.id) {
      runInBackground(
        c,
        () =>
          clearUnreadRepostNotification(c.env, {
            recipientId: post.author_id,
            actorId: user.id,
            postId,
          }),
        'post-unrepost-notification',
      );
    }
  }

  return c.json({
    ok: true,
    reposted: false,
    repostsCount,
    quotesCount,
  });
});

const VALID_SHARE_CHANNELS = new Set([
  'copy_link',
  'copy_text',
  'external',
  'embed',
] as const);
type ShareChannel = 'copy_link' | 'copy_text' | 'external' | 'embed';

postRoutes.post('/:id/share', async (c) => {
  const rawBody = await c.req.text().catch(() => '');
  let channel: ShareChannel = 'copy_link';
  if (rawBody.trim().length > 0) {
    let parsed: { channel?: unknown } | null = null;
    try {
      parsed = JSON.parse(rawBody) as { channel?: unknown };
    } catch {
      return c.json({ error: '请求格式错误' }, 400);
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return c.json({ error: '请求格式错误' }, 400);
    }
    if (parsed.channel !== undefined) {
      if (
        typeof parsed.channel !== 'string' ||
        !VALID_SHARE_CHANNELS.has(parsed.channel as ShareChannel)
      ) {
        return c.json({ error: '分享渠道参数无效' }, 400);
      }
      channel = parsed.channel as ShareChannel;
    }
  }

  const postId = c.req.param('id');
  const sharesCount = await incrementPostMetricCounter(
    c.env.DB,
    postId,
    'share',
  );
  if (sharesCount === null) {
    return c.json({ error: '帖子不存在' }, 404);
  }

  return c.json({
    ok: true,
    sharesCount,
    sharePath: `/posts/${postId}`,
    channel,
  });
});

postRoutes.post('/:id/share-dm', async (c) => {
  const user = await getSessionUser(c);
  if (!user) {
    return c.json({ error: '请先登录后再通过私信分享' }, 401);
  }

  const body = await c.req
    .json<{ recipientIds?: unknown; note?: unknown }>()
    .catch(() => null);
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return c.json({ error: '请求格式错误' }, 400);
  }

  if (!Array.isArray(body.recipientIds) || body.recipientIds.length === 0) {
    return c.json({ error: '请至少选择一位好友' }, 400);
  }

  const uniqueRecipients: string[] = [];
  const seenRecipients = new Set<string>();
  for (const rawId of body.recipientIds) {
    if (typeof rawId !== 'string' || !rawId.trim()) {
      return c.json({ error: '接收人参数无效' }, 400);
    }
    const cleanId = rawId.trim();
    if (!seenRecipients.has(cleanId)) {
      seenRecipients.add(cleanId);
      uniqueRecipients.push(cleanId);
    }
  }

  if (uniqueRecipients.length < 1 || uniqueRecipients.length > 10) {
    return c.json({ error: '单次最多可分享给 10 位好友' }, 400);
  }

  if (seenRecipients.has(user.id)) {
    return c.json({ error: '不能将动态私信分享给自己' }, 400);
  }

  if (
    body.note !== undefined &&
    body.note !== null &&
    typeof body.note !== 'string'
  ) {
    return c.json({ error: '附言格式无效' }, 400);
  }
  const note = typeof body.note === 'string' ? body.note.trim() : '';
  if (note.length > 1000) {
    return c.json({ error: '附言长度不能超过 1000 个字符' }, 400);
  }

  const postId = c.req.param('id');
  const recipientPlaceholders = uniqueRecipients.map(() => '?').join(', ');

  const [postRes, recipientRows] = await c.env.DB.batch([
    c.env.DB.prepare(
      `SELECT p.id, ${buildContentPreviewSqlExpr('p.content', 'content', CONTENT_PREVIEW_140_SQL_PREFIX_CHARS)}, p.image_url, p.created_at,
              p.visibility, p.content_warning, COALESCE(p.self_labels_json, '[]') AS self_labels_json, p.is_sensitive,
              u.id AS author_id, u.nickname AS author_nickname, u.avatar_seed AS author_avatar_seed,
              COALESCE(up.avatar_url, '') AS author_avatar_url,
              CASE WHEN oa.user_id IS NOT NULL THEN 1 ELSE 0 END AS author_is_official,
              COALESCE(oa.badge_label, '') AS author_official_badge,
              COALESCE(u.is_bot, 0) AS author_is_bot
       FROM posts p
       JOIN users u ON u.id = p.author_id
       LEFT JOIN user_profiles up ON up.user_id = u.id
       LEFT JOIN official_accounts oa ON oa.user_id = u.id
       WHERE p.id = ?
       LIMIT 1`,
    ).bind(postId),
    c.env.DB.prepare(
      `SELECT id, nickname FROM users WHERE id IN (${recipientPlaceholders})`,
    ).bind(...uniqueRecipients),
  ]);

  const postRow = postRes.results?.[0] as
    | {
        id: string;
        content: string;
        image_url: string;
        created_at: string;
        visibility: string | null;
        content_warning: string | null;
        self_labels_json?: string | null;
        is_sensitive: number | null;
        author_id: string;
        author_nickname: string;
        author_avatar_seed: string;
        author_avatar_url: string;
        author_is_official: number;
        author_official_badge: string;
        author_is_bot?: number | null;
      }
    | undefined;

  if (!postRow) {
    return c.json({ error: '动态不存在或已被删除' }, 404);
  }

  const postVisibility = normalizePostVisibility(postRow.visibility);

  const recipientNameMap = new Map<string, string>();
  for (const r of (recipientRows.results ?? []) as Array<{
    id: string;
    nickname: string;
  }>) {
    recipientNameMap.set(r.id, r.nickname);
  }
  const allRecipientsExist = recipientNameMap.size === uniqueRecipients.length;
  const senderIsAuthor = user.id === postRow.author_id;

  if (senderIsAuthor && !allRecipientsExist) {
    return c.json({ error: '部分接收好友不存在' }, 404);
  }

  const nonAuthorRecipients = uniqueRecipients.filter(
    (id) => id !== postRow.author_id,
  );

  // Build RTT 3 combined preflight batch:
  // sender visibility + DM permissions + recipient post visibility + DM conversation state preflight
  const preflightStatements: D1PreparedStatement[] = [];
  let senderBlockIdx = -1;
  let senderFollowIdx = -1;
  let senderMentionIdx = -1;

  if (!senderIsAuthor) {
    senderBlockIdx = preflightStatements.length;
    preflightStatements.push(
      buildHasBlockBetweenStatement(c.env.DB, user.id, postRow.author_id),
    );
    if (postVisibility === 'followers') {
      senderFollowIdx = preflightStatements.length;
      preflightStatements.push(
        c.env.DB.prepare(
          'SELECT 1 AS ok FROM user_follows WHERE follower_id = ? AND following_id = ? LIMIT 1',
        ).bind(user.id, postRow.author_id),
      );
      senderMentionIdx = preflightStatements.length;
      preflightStatements.push(
        c.env.DB.prepare(
          'SELECT 1 AS ok FROM post_mentions WHERE post_id = ? AND mentioned_user_id = ? LIMIT 1',
        ).bind(postRow.id, user.id),
      );
    }
  }

  let dmPermStartIdx = -1;
  let recipientAuthorBlocksIdx = -1;
  let recipientFollowsAuthorIdx = -1;
  let recipientMentionedIdx = -1;
  let statePreflightStartIdx = -1;
  const statePreflight = allRecipientsExist
    ? buildDmConversationStatePreflightStatements(c.env.DB, {
        senderId: user.id,
        recipientIds: uniqueRecipients,
        includeProfilesAndFollows: false,
      })
    : null;

  if (allRecipientsExist) {
    dmPermStartIdx = preflightStatements.length;
    preflightStatements.push(
      ...buildDmPermissionsBatchStatements(c.env.DB, user.id, uniqueRecipients),
    );

    if (nonAuthorRecipients.length > 0) {
      const nonAuthorPlaceholders = nonAuthorRecipients
        .map(() => '?')
        .join(', ');
      recipientAuthorBlocksIdx = preflightStatements.length;
      preflightStatements.push(
        c.env.DB.prepare(
          `SELECT blocker_id, blocked_id
           FROM user_blocks
           WHERE (blocker_id = ? AND blocked_id IN (${nonAuthorPlaceholders}))
              OR (blocked_id = ? AND blocker_id IN (${nonAuthorPlaceholders}))`,
        ).bind(
          postRow.author_id,
          ...nonAuthorRecipients,
          postRow.author_id,
          ...nonAuthorRecipients,
        ),
      );

      if (postVisibility === 'followers') {
        // When sender IS the author, DM permission preflight already queried
        // user_follows(following_id = user.id, follower_id IN (...)), so reuse it!
        if (!senderIsAuthor) {
          recipientFollowsAuthorIdx = preflightStatements.length;
          preflightStatements.push(
            c.env.DB.prepare(
              `SELECT follower_id
               FROM user_follows
               WHERE following_id = ? AND follower_id IN (${nonAuthorPlaceholders})`,
            ).bind(postRow.author_id, ...nonAuthorRecipients),
          );
        }
        recipientMentionedIdx = preflightStatements.length;
        preflightStatements.push(
          c.env.DB.prepare(
            `SELECT mentioned_user_id
             FROM post_mentions
             WHERE post_id = ? AND mentioned_user_id IN (${nonAuthorPlaceholders})`,
          ).bind(postRow.id, ...nonAuthorRecipients),
        );
      }
    }

    if (statePreflight) {
      statePreflightStartIdx = preflightStatements.length;
      preflightStatements.push(...statePreflight.statements);
    }
  }

  const preflightResults =
    preflightStatements.length > 0
      ? await c.env.DB.batch(preflightStatements)
      : [];

  // 1) Check sender visibility (403) before missing recipients (404)
  if (!senderIsAuthor) {
    const senderBlockedWithAuthor = Boolean(
      (
        preflightResults[senderBlockIdx]?.results?.[0] as
          | { ok?: number }
          | undefined
      )?.ok,
    );
    const senderCanViewPost = canViewPostVisibility({
      visibility: postVisibility,
      postAuthorId: postRow.author_id,
      viewerId: user.id,
      viewerFollowsAuthor:
        senderFollowIdx >= 0
          ? Boolean(
              (
                preflightResults[senderFollowIdx]?.results?.[0] as
                  | { ok?: number }
                  | undefined
              )?.ok,
            )
          : false,
      viewerIsMentioned:
        senderMentionIdx >= 0
          ? Boolean(
              (
                preflightResults[senderMentionIdx]?.results?.[0] as
                  | { ok?: number }
                  | undefined
              )?.ok,
            )
          : false,
    });
    if (senderBlockedWithAuthor || !senderCanViewPost) {
      return c.json({ error: '由于隐私或权限限制，暂时无法分享该动态' }, 403);
    }
  }

  // 2) Check missing recipients (404)
  if (!allRecipientsExist || !statePreflight) {
    return c.json({ error: '部分接收好友不存在' }, 404);
  }

  // 3) Check batch DM permissions (403)
  const dmPermPreflight = parseDmPermissionsBatchResults(
    user.id,
    uniqueRecipients,
    preflightResults.slice(dmPermStartIdx, dmPermStartIdx + 3),
  );
  const disallowed = uniqueRecipients
    .map((id) => ({
      id,
      nickname: recipientNameMap.get(id) ?? id,
      permission: dmPermPreflight.permissions.get(id),
    }))
    .filter((entry) => entry.permission && !entry.permission.canMessage);

  if (disallowed.length > 0) {
    const blockedRecipientIds = disallowed.map((d) => d.id);
    const errorMessage =
      disallowed.length === 1
        ? (disallowed[0].permission?.reason ??
          '由于隐私或安全限制，暂时无法向该用户发送私信')
        : `以下用户暂不接收私信，无法分享：${disallowed.map((d) => d.nickname).join('、')}`;
    return c.json(
      {
        error: errorMessage,
        blockedRecipientIds,
      },
      403,
    );
  }

  // 4) Check recipient post visibility (403)
  if (nonAuthorRecipients.length > 0) {
    const blockedWithAuthorSet = new Set<string>();
    for (const row of (preflightResults[recipientAuthorBlocksIdx]?.results ??
      []) as Array<{
      blocker_id: string;
      blocked_id: string;
    }>) {
      if (row.blocker_id === postRow.author_id) {
        blockedWithAuthorSet.add(row.blocked_id);
      } else if (row.blocked_id === postRow.author_id) {
        blockedWithAuthorSet.add(row.blocker_id);
      }
    }

    const followsAuthorSet = new Set<string>();
    const mentionedSet = new Set<string>();
    if (postVisibility === 'followers') {
      if (senderIsAuthor) {
        for (const followerId of dmPermPreflight.followsSenderSet) {
          followsAuthorSet.add(followerId);
        }
      } else if (recipientFollowsAuthorIdx >= 0) {
        for (const row of (preflightResults[recipientFollowsAuthorIdx]
          ?.results ?? []) as Array<{
          follower_id: string;
        }>) {
          followsAuthorSet.add(row.follower_id);
        }
      }
      if (recipientMentionedIdx >= 0) {
        for (const row of (preflightResults[recipientMentionedIdx]?.results ??
          []) as Array<{
          mentioned_user_id: string;
        }>) {
          mentionedSet.add(row.mentioned_user_id);
        }
      }
    }

    const restrictedRecipients = nonAuthorRecipients
      .filter((recipientId) => {
        if (blockedWithAuthorSet.has(recipientId)) {
          return true;
        }
        if (postVisibility === 'followers') {
          return (
            !followsAuthorSet.has(recipientId) && !mentionedSet.has(recipientId)
          );
        }
        return false;
      })
      .map((id) => ({
        id,
        nickname: recipientNameMap.get(id) ?? id,
      }));

    if (restrictedRecipients.length > 0) {
      const blockedRecipientIds = restrictedRecipients.map((r) => r.id);
      const errorMessage =
        restrictedRecipients.length === 1
          ? '由于隐私或权限限制，暂时无法将该动态分享给该好友'
          : `由于隐私或权限限制，暂时无法将该动态分享给以下好友：${restrictedRecipients.map((r) => r.nickname).join('、')}`;
      return c.json(
        {
          error: errorMessage,
          blockedRecipientIds,
        },
        403,
      );
    }
  }

  const authorIsOfficial = Boolean(postRow.author_is_official);
  const projection = projectProtectedContent({
    content: postRow.content,
    imageUrl: postRow.image_url,
    contentWarning: postRow.content_warning,
    selfLabels: postRow.self_labels_json,
    isSensitive: postRow.is_sensitive,
    maxLength: 140,
  });
  const sharedPost: SharedPostSummary = {
    id: postRow.id,
    unavailable: false,
    contentPreview: projection.summaryText,
    imageUrl: projection.imageUrl,
    ...(projection.hasContentWarning
      ? { contentWarning: projection.contentWarning }
      : {}),
    ...(projection.hasSelfLabels ? { selfLabels: projection.selfLabels } : {}),
    ...(projection.isSensitive ? { isSensitive: true } : {}),
    author: {
      id: postRow.author_id,
      nickname: postRow.author_nickname,
      avatarSeed: postRow.author_avatar_seed,
      avatarUrl: postRow.author_avatar_url ?? '',
      isOfficial: authorIsOfficial,
      ...(authorIsOfficial
        ? { officialBadge: postRow.author_official_badge || '官方' }
        : {}),
      ...(postRow.author_is_bot ? { isBot: true } : {}),
    },
    createdAt: postRow.created_at,
  };

  const nowIso = new Date().toISOString();
  const createdMessages: Array<{
    id: string;
    conversationKey: string;
    senderId: string;
    receiverId: string;
    content: string;
    images: string[];
    sharedPost: SharedPostSummary;
    recalledAt: null;
    reactions: [];
    isRead: false;
    createdAt: string;
  }> = [];

  const { writeStatements: dmStateWriteStatements, outcome: dmStateOutcome } =
    prepareDmConversationStateWrites(c.env.DB, {
      senderId: user.id,
      uniqueRecipientIds: statePreflight.uniqueRecipientIds,
      nowIso,
      preflightResults: preflightResults.slice(
        statePreflightStartIdx,
        statePreflightStartIdx + statePreflight.statements.length,
      ),
      policyMap: dmPermPreflight.policyMap,
      followsSenderSet: dmPermPreflight.followsSenderSet,
    });

  const statements: D1PreparedStatement[] = [...dmStateWriteStatements];
  for (const recipientId of uniqueRecipients) {
    const msgId = crypto.randomUUID();
    const convKey = buildConversationKey(user.id, recipientId);
    statements.push(
      c.env.DB.prepare(
        `INSERT INTO direct_messages (id, conversation_key, sender_id, receiver_id, content, is_read, created_at)
         VALUES (?, ?, ?, ?, ?, 0, ?)`,
      ).bind(msgId, convKey, user.id, recipientId, note, nowIso),
      c.env.DB.prepare(
        `INSERT INTO direct_message_post_shares (message_id, post_id, created_at)
         VALUES (?, ?, ?)`,
      ).bind(msgId, postId, nowIso),
    );
    createdMessages.push({
      id: msgId,
      conversationKey: convKey,
      senderId: user.id,
      receiverId: recipientId,
      content: note,
      images: [],
      sharedPost,
      recalledAt: null,
      reactions: [],
      isRead: false,
      createdAt: nowIso,
    });
  }

  const metricsStmtIdx = statements.length;
  statements.push(
    c.env.DB.prepare(
      `INSERT INTO post_metrics (post_id, views_count, bookmarks_count, shares_count, updated_at)
       VALUES (?, 0, 0, ?, ?)
       ON CONFLICT(post_id) DO UPDATE SET
         shares_count = post_metrics.shares_count + excluded.shares_count,
         updated_at = excluded.updated_at
       RETURNING shares_count`,
    ).bind(postId, uniqueRecipients.length, nowIso),
    buildTopicHeatDeltaStatement(
      c.env.DB,
      postId,
      uniqueRecipients.length * TOPIC_HEAT_WEIGHTS.share,
      nowIso,
    ),
  );

  const writeResults = await c.env.DB.batch(statements);
  const metrics = writeResults[metricsStmtIdx]?.results?.[0] as
    | { shares_count: number }
    | undefined;

  const senderPayload = {
    id: user.id,
    nickname: user.nickname,
    avatarSeed: user.avatarSeed,
    avatarUrl: user.avatarUrl,
    bio: user.bio,
  };

  runInBackground(
    c,
    async () => {
      const countUserIds = [
        user.id,
        ...createdMessages.map((m) => m.receiverId),
      ];
      const [unreadCountsRes, requestCountsRes] = await c.env.DB.batch([
        buildMessagesUnreadCountsBatchStatement(c.env.DB, countUserIds),
        buildDmRequestCountsBatchStatement(c.env.DB, countUserIds),
      ]);
      const unreadMap = parseUserCountResultMap(unreadCountsRes);
      const requestCountMap = parseUserCountResultMap(requestCountsRes);
      const senderUnread = unreadMap.get(user.id) ?? 0;
      const senderRequestCount = requestCountMap.get(user.id) ?? 0;

      const pushResults = await Promise.all(
        createdMessages.flatMap((msg) => {
          const receiverState = dmStateOutcome.recipients.get(
            msg.receiverId,
          ) ?? {
            requestStatus: 'accepted' as const,
            isMuted: false,
          };
          const shouldNotifyReceiver =
            receiverState.requestStatus !== 'declined';
          return [
            shouldNotifyReceiver
              ? pushUserEventWithResult(c.env, msg.receiverId, {
                  type: 'dm:new',
                  message: msg,
                  sender: senderPayload,
                  receiverId: msg.receiverId,
                  totalUnread: unreadMap.get(msg.receiverId) ?? 0,
                  requestStatus: receiverState.requestStatus,
                  isMuted: receiverState.isMuted,
                  requestCount: requestCountMap.get(msg.receiverId) ?? 0,
                })
              : Promise.resolve({ ok: false as const, delivered: 0 }),
            pushUserEvent(c.env, user.id, {
              type: 'dm:new',
              message: msg,
              sender: senderPayload,
              receiverId: msg.receiverId,
              totalUnread: senderUnread,
              requestStatus: 'accepted',
              isMuted: false,
              requestCount: senderRequestCount,
            }),
          ];
        }),
      );

      if (isWebPushConfigured(c.env)) {
        await Promise.allSettled(
          createdMessages.map((msg, idx) => {
            const receiverState = dmStateOutcome.recipients.get(
              msg.receiverId,
            ) ?? {
              requestStatus: 'accepted' as const,
              isMuted: false,
            };
            const receiverPushRes = pushResults[idx * 2];
            if (
              receiverState.requestStatus === 'accepted' &&
              !receiverState.isMuted &&
              receiverPushRes &&
              typeof receiverPushRes === 'object' &&
              receiverPushRes.ok &&
              receiverPushRes.delivered === 0
            ) {
              return deliverOfflineWebPushForUser(c.env, {
                userId: msg.receiverId,
                alertKey: 'dm',
                payload: buildDmWebPushPayload({
                  sender: senderPayload,
                  message: msg,
                }),
              });
            }
            return Promise.resolve();
          }),
        );
      }
    },
    'share-dm-realtime-fanout',
  );

  return c.json(
    {
      ok: true,
      postId,
      sharesCount: Number(metrics?.shares_count ?? createdMessages.length),
      sentCount: createdMessages.length,
      messages: createdMessages,
    },
    201,
  );
});

postRoutes.post('/:id/comments', async (c) => {
  const [user, isAdmin] = await Promise.all([
    getSessionUser(c),
    isConfiguredAdminSession(c),
  ]);

  const body = await c.req
    .json<{
      content?: unknown;
      images?: unknown;
      ticketStatus?: unknown;
      asOfficial?: unknown;
    }>()
    .catch(() => null);
  if (!body || typeof body !== 'object') {
    return c.json({ error: '请求格式错误' }, 400);
  }

  const rawTicketStatus =
    typeof body.ticketStatus === 'string' ? body.ticketStatus.trim() : '';
  const hasTicketStatusUpdate = rawTicketStatus.length > 0;

  if (hasTicketStatusUpdate && !isAdmin) {
    return c.json({ error: '仅管理员账号可操作工单状态变更' }, 403);
  }

  if (!user && !(hasTicketStatusUpdate && isAdmin)) {
    return c.json({ error: '请先登录后再发表评论' }, 401);
  }

  if (hasTicketStatusUpdate && !isValidFeedbackTicketStatus(rawTicketStatus)) {
    return c.json({ error: '工单状态参数无效' }, 400);
  }

  const postId = c.req.param('id');
  const content = typeof body.content === 'string' ? body.content.trim() : '';
  const sanitizedImages = sanitizePostImages(body.images);
  const images = sanitizedImages.ok ? sanitizedImages.images : [];
  const hasImages = images.length > 0;
  const contentLengthValid = hasImages
    ? content.length <= 1000
    : content.length >= 1 && content.length <= 1000;
  const actAsOfficial = Boolean(
    hasTicketStatusUpdate && (!user || body.asOfficial === true),
  );
  const missingRequiredAltText = Boolean(
    !actAsOfficial &&
      user?.requireAltText &&
      images.some((img) => !img.alt.trim()),
  );
  const contentIsValid =
    sanitizedImages.ok && contentLengthValid && !missingRequiredAltText;
  const officialUserPlan =
    !actAsOfficial && user && contentIsValid
      ? buildIsOfficialUserIdStatement(c.env.DB, user.id)
      : null;
  const mentionTokens = contentIsValid ? extractMentionTokens(content) : [];

  // Phase 1 read batch: post metadata (without unused content), optional feedback ticket,
  // optional official account lookup, and optional @mention candidate lookups.
  const round1Statements: D1PreparedStatement[] = [
    c.env.DB.prepare(
      'SELECT id, author_id, reply_policy, reply_rules_json, visibility FROM posts WHERE id = ? LIMIT 1',
    ).bind(postId),
  ];

  let ticketIdx = -1;
  if (hasTicketStatusUpdate && contentIsValid) {
    ticketIdx = round1Statements.length;
    round1Statements.push(
      c.env.DB.prepare(
        `SELECT id, post_id, author_id, feedback_queue_id, status, created_at
         FROM feedback_tickets
         WHERE post_id = ?
         LIMIT 1`,
      ).bind(postId),
    );
  }

  let officialUserIdx = -1;
  if (officialUserPlan?.statement) {
    officialUserIdx = round1Statements.length;
    round1Statements.push(officialUserPlan.statement);
  }

  const mentionStartIdx = round1Statements.length;
  if (mentionTokens.length > 0) {
    round1Statements.push(
      ...buildResolveMentionCandidateStatements(c.env.DB, mentionTokens),
    );
  }
  const mentionEndIdx = round1Statements.length;

  const round1Results = await c.env.DB.batch(round1Statements);
  const post = round1Results[0]?.results?.[0] as
    | {
        id: string;
        author_id: string;
        reply_policy?: string | null;
        reply_rules_json?: string | null;
        visibility?: string | null;
      }
    | undefined;

  if (!post) {
    return c.json({ error: '帖子不存在' }, 404);
  }

  const ticketRow =
    ticketIdx >= 0
      ? ((round1Results[ticketIdx]?.results?.[0] as
          | {
              id: string;
              post_id: string;
              author_id: string;
              feedback_queue_id: string;
              status: string;
              created_at: string;
            }
          | undefined) ?? null)
      : null;

  const shouldCheckViewAccess =
    normalizePostVisibility(post.visibility) === 'followers' &&
    !(hasTicketStatusUpdate && isAdmin);
  const viewAccessPlan = shouldCheckViewAccess
    ? buildPostViewAccessStatements(c.env.DB, {
        postId,
        postAuthorId: post.author_id,
        visibility: 'followers',
        viewerId: user?.id ?? null,
      })
    : null;

  const shouldCheckReplyPermission =
    contentIsValid && (!hasTicketStatusUpdate || Boolean(ticketRow));
  const replyPlan = shouldCheckReplyPermission
    ? buildReplyPermissionStatements(c.env.DB, {
        postId,
        postAuthorId: post.author_id,
        replyPolicy: normalizeReplyPolicy(post.reply_policy),
        replyRulesJson: post.reply_rules_json ?? null,
        viewerId: user?.id ?? null,
        isOfficialExempt: actAsOfficial,
        knownViewerIsMentioned: viewAccessPlan?.needMention ? false : undefined,
      })
    : null;

  // Phase 2 read batch: visibility access + reply permission (with deduplicated post_mentions).
  const round2Statements: D1PreparedStatement[] = [];
  const viewStartIdx = round2Statements.length;
  if (viewAccessPlan) {
    round2Statements.push(...viewAccessPlan.statements);
  }
  const viewEndIdx = round2Statements.length;

  const replyStartIdx = round2Statements.length;
  if (replyPlan) {
    round2Statements.push(...replyPlan.statements);
  }
  const replyEndIdx = round2Statements.length;

  const round2Results =
    round2Statements.length > 0 ? await c.env.DB.batch(round2Statements) : [];

  let resolvedViewerIsMentioned: boolean | undefined;
  if (viewAccessPlan) {
    const viewDetails = resolvePostViewAccessResultDetails(
      viewAccessPlan,
      round2Results.slice(viewStartIdx, viewEndIdx),
    );
    if (!viewDetails.canView) {
      return c.json({ error: '帖子不存在' }, 404);
    }
    resolvedViewerIsMentioned = viewDetails.viewerIsMentioned;
  }

  if (!sanitizedImages.ok) {
    return c.json({ error: sanitizedImages.error }, 400);
  }

  if (!contentLengthValid) {
    return c.json(
      {
        error: hasImages
          ? '评论内容长度不能超过 1000 个字符'
          : '评论内容长度需在 1 到 1000 个字符之间',
      },
      400,
    );
  }

  if (missingRequiredAltText) {
    return c.json(
      {
        error:
          '您已开启强制图片替代文本（Alt）偏好，请为所有图片填写替代文本后再提交',
      },
      400,
    );
  }

  if (hasTicketStatusUpdate && !ticketRow) {
    return c.json({ error: '该动态未关联反馈工单，无法变更工单状态' }, 400);
  }

  if (replyPlan) {
    const effectiveReplyPlan =
      viewAccessPlan?.needMention && resolvedViewerIsMentioned !== undefined
        ? {
            ...replyPlan,
            knownViewerIsMentioned: resolvedViewerIsMentioned,
          }
        : replyPlan;
    const replyPermission = resolveReplyPermissionResults(
      effectiveReplyPlan,
      round2Results.slice(replyStartIdx, replyEndIdx),
    );
    if (!replyPermission.canReply) {
      return c.json(
        { error: replyPermission.reason ?? '暂时无法评论该动态' },
        403,
      );
    }
  }

  const isOfficialAuthor = officialUserPlan
    ? resolveIsOfficialUserIdResult(
        officialUserPlan,
        officialUserIdx >= 0 ? round1Results[officialUserIdx] : undefined,
      )
    : false;

  const commentAuthor = actAsOfficial
    ? getOfficialFeedbackAuthor()
    : {
        id: user!.id,
        nickname: user!.nickname,
        avatarSeed: user!.avatarSeed,
        avatarUrl: user!.avatarUrl,
        isOfficial: isOfficialAuthor,
      };

  const mentionCandidateRows: MentionUserLookupRow[] = [];
  for (let i = mentionStartIdx; i < mentionEndIdx; i += 1) {
    const rows = (round1Results[i]?.results ?? []) as MentionUserLookupRow[];
    for (const row of rows) {
      mentionCandidateRows.push(row);
    }
  }
  const mentions =
    mentionTokens.length > 0
      ? resolveMentionTokensFromCandidates(
          mentionTokens,
          sortMentionCandidates(mentionCandidateRows),
        )
      : [];
  const commentMentionRecipients = mentions.filter(
    (m) =>
      m.userId !== commentAuthor.id &&
      m.userId !== post.author_id &&
      !m.isOfficial &&
      !m.isFeedbackAccount,
  );

  const imagesJson = JSON.stringify(images);

  if (
    hasTicketStatusUpdate &&
    ticketRow &&
    isValidFeedbackTicketStatus(rawTicketStatus)
  ) {
    const transition = await replyAndTransitionFeedbackTicket(c.env, {
      ticket: ticketRow,
      postAuthorId: post.author_id,
      content,
      imagesJson,
      toStatus: rawTicketStatus,
      actorType: 'admin',
      author: commentAuthor,
      skipNotification: true,
      extraStatements: ({ commentId, nowIso }) =>
        buildInsertCommentMentionsStatements(
          c.env.DB,
          'comment',
          commentId,
          postId,
          mentions,
          nowIso,
        ),
    });

    enqueueCommentNotifications(c, {
      postId,
      postAuthorId: post.author_id,
      actorId: commentAuthor.id,
      commentId: transition.commentId,
      contentPreview: transition.notificationPreview,
      mentionRecipients: commentMentionRecipients,
      label: 'feedback-ticket-comment-notifications',
    });

    return c.json(
      {
        ok: true,
        comment: {
          id: transition.commentId,
          postId,
          content,
          images,
          mentions,
          author: transition.author,
          ticketEvent: transition.ticketEvent,
          replies: [],
          editedAt: null,
          createdAt: transition.nowIso,
        },
        feedbackTicket: transition.ticket,
      },
      201,
    );
  }

  const commentId = crypto.randomUUID();
  const nowIso = new Date().toISOString();

  await c.env.DB.batch([
    c.env.DB.prepare(
      'INSERT INTO comments (id, post_id, author_id, content, images_json, created_at) VALUES (?, ?, ?, ?, ?, ?)',
    ).bind(commentId, postId, commentAuthor.id, content, imagesJson, nowIso),
    c.env.DB.prepare(
      'UPDATE posts SET comments_count = comments_count + 1 WHERE id = ?',
    ).bind(postId),
    buildTopicHeatDeltaStatement(
      c.env.DB,
      postId,
      TOPIC_HEAT_WEIGHTS.comment,
      nowIso,
    ),
    ...buildInsertCommentMentionsStatements(
      c.env.DB,
      'comment',
      commentId,
      postId,
      mentions,
      nowIso,
    ),
  ]);

  enqueueCommentNotifications(c, {
    postId,
    postAuthorId: post.author_id,
    actorId: commentAuthor.id,
    commentId,
    contentPreview: content || '[图片]',
    mentionRecipients: commentMentionRecipients,
    label: 'comment-notifications',
  });

  return c.json(
    {
      ok: true,
      comment: {
        id: commentId,
        postId,
        content,
        images,
        mentions,
        author: commentAuthor,
        ticketEvent: null,
        replies: [],
        likesCount: 0,
        likedByMe: false,
        editedAt: null,
        createdAt: nowIso,
      },
    },
    201,
  );
});

postRoutes.post('/:id/comments/:commentId/replies', async (c) => {
  const user = await getSessionUser(c);
  if (!user) {
    return c.json({ error: '请先登录后再回复评论' }, 401);
  }

  const postId = c.req.param('id');
  const commentId = c.req.param('commentId');

  // Parse body upfront so valid replyToUserId and @mention lookups can be batched in Phase 1,
  // while strictly preserving error status precedence (404 post/comment & 403 permissions first).
  const body = await c.req
    .json<{ content?: unknown; images?: unknown; replyToUserId?: unknown }>()
    .catch(() => null);
  const hasValidBody = Boolean(body && typeof body === 'object');
  const content =
    body && typeof body === 'object' && typeof body.content === 'string'
      ? body.content.trim()
      : '';
  const sanitizedImages =
    hasValidBody && body
      ? sanitizePostImages(body.images)
      : {
          ok: true as const,
          images: [] as PostImageItem[],
          primaryImageUrl: '',
        };
  const images = sanitizedImages.ok ? sanitizedImages.images : [];
  const hasImages = images.length > 0;
  const contentLengthValid = hasImages
    ? content.length <= 1000
    : content.length >= 1 && content.length <= 1000;
  const missingRequiredAltText = Boolean(
    user.requireAltText && images.some((img) => !img.alt.trim()),
  );
  const contentIsValid =
    hasValidBody &&
    sanitizedImages.ok &&
    contentLengthValid &&
    !missingRequiredAltText;
  const targetId =
    contentIsValid &&
    body &&
    typeof body === 'object' &&
    typeof body.replyToUserId === 'string' &&
    body.replyToUserId.trim()
      ? body.replyToUserId.trim()
      : '';
  const mentionTokens = contentIsValid ? extractMentionTokens(content) : [];

  // Phase 1 read batch: post, parentComment, optional replyToUser, optional target block check,
  // and optional @mention candidate lookups.
  const round1Statements: D1PreparedStatement[] = [
    c.env.DB.prepare(
      'SELECT id, author_id, reply_policy, reply_rules_json, visibility FROM posts WHERE id = ? LIMIT 1',
    ).bind(postId),
    c.env.DB.prepare(
      'SELECT id, author_id FROM comments WHERE id = ? AND post_id = ? LIMIT 1',
    ).bind(commentId, postId),
  ];

  let targetUserIdx = -1;
  let targetBlockIdx = -1;
  if (targetId) {
    targetUserIdx = round1Statements.length;
    round1Statements.push(
      c.env.DB.prepare(
        'SELECT id, nickname FROM users WHERE id = ? LIMIT 1',
      ).bind(targetId),
    );
    if (targetId !== user.id) {
      targetBlockIdx = round1Statements.length;
      round1Statements.push(
        buildHasBlockBetweenStatement(c.env.DB, user.id, targetId),
      );
    }
  }

  const mentionStartIdx = round1Statements.length;
  if (mentionTokens.length > 0) {
    round1Statements.push(
      ...buildResolveMentionCandidateStatements(c.env.DB, mentionTokens),
    );
  }
  const mentionEndIdx = round1Statements.length;

  const round1Results = await c.env.DB.batch(round1Statements);
  const post = round1Results[0]?.results?.[0] as
    | {
        id: string;
        author_id: string;
        reply_policy?: string | null;
        reply_rules_json?: string | null;
        visibility?: string | null;
      }
    | undefined;
  const parentComment = round1Results[1]?.results?.[0] as
    | { id: string; author_id: string }
    | undefined;

  if (!post || !parentComment) {
    return c.json({ error: '帖子或评论不存在' }, 404);
  }

  const blockedTargetUser =
    targetBlockIdx >= 0
      ? Boolean(
          (
            round1Results[targetBlockIdx]?.results?.[0] as
              | { ok: number }
              | undefined
          )?.ok,
        )
      : false;

  const shouldCheckViewAccess =
    normalizePostVisibility(post.visibility) === 'followers';
  const viewAccessPlan = shouldCheckViewAccess
    ? buildPostViewAccessStatements(c.env.DB, {
        postId,
        postAuthorId: post.author_id,
        visibility: 'followers',
        viewerId: user.id,
      })
    : null;

  const replyPlan = buildReplyPermissionStatements(c.env.DB, {
    postId,
    postAuthorId: post.author_id,
    replyPolicy: normalizeReplyPolicy(post.reply_policy),
    replyRulesJson: post.reply_rules_json ?? null,
    viewerId: user.id,
    knownViewerIsMentioned: viewAccessPlan?.needMention ? false : undefined,
  });

  const reuseTargetBlockForParent =
    targetBlockIdx >= 0 && targetId === parentComment.author_id;
  const needParentAuthorBlockQuery =
    parentComment.author_id !== post.author_id &&
    parentComment.author_id !== user.id &&
    !reuseTargetBlockForParent;

  // Phase 2 read batch: visibility access, reply permission (with deduplicated post_mentions),
  // and conditional parent comment author block check.
  const round2Statements: D1PreparedStatement[] = [];
  const viewStartIdx = round2Statements.length;
  if (viewAccessPlan) {
    round2Statements.push(...viewAccessPlan.statements);
  }
  const viewEndIdx = round2Statements.length;

  const replyStartIdx = round2Statements.length;
  round2Statements.push(...replyPlan.statements);
  const replyEndIdx = round2Statements.length;

  let parentBlockIdx = -1;
  if (needParentAuthorBlockQuery) {
    parentBlockIdx = round2Statements.length;
    round2Statements.push(
      buildHasBlockBetweenStatement(c.env.DB, user.id, parentComment.author_id),
    );
  }

  const round2Results =
    round2Statements.length > 0 ? await c.env.DB.batch(round2Statements) : [];

  let resolvedViewerIsMentioned: boolean | undefined;
  if (viewAccessPlan) {
    const viewDetails = resolvePostViewAccessResultDetails(
      viewAccessPlan,
      round2Results.slice(viewStartIdx, viewEndIdx),
    );
    if (!viewDetails.canView) {
      return c.json({ error: '帖子或评论不存在' }, 404);
    }
    resolvedViewerIsMentioned = viewDetails.viewerIsMentioned;
  }

  const effectiveReplyPlan =
    viewAccessPlan?.needMention && resolvedViewerIsMentioned !== undefined
      ? {
          ...replyPlan,
          knownViewerIsMentioned: resolvedViewerIsMentioned,
        }
      : replyPlan;
  const replyPermission = resolveReplyPermissionResults(
    effectiveReplyPlan,
    round2Results.slice(replyStartIdx, replyEndIdx),
  );
  const blockedParentAuthor = reuseTargetBlockForParent
    ? blockedTargetUser
    : parentBlockIdx >= 0
      ? Boolean(
          (
            round2Results[parentBlockIdx]?.results?.[0] as
              | { ok: number }
              | undefined
          )?.ok,
        )
      : false;

  if (replyPermission.code === 'blocked' || blockedParentAuthor) {
    return c.json({ error: '由于隐私或安全限制，暂时无法回复该评论' }, 403);
  }
  if (!replyPermission.canReply) {
    return c.json(
      { error: replyPermission.reason ?? '暂时无法回复该评论' },
      403,
    );
  }

  if (!hasValidBody) {
    return c.json({ error: '请求格式错误' }, 400);
  }

  if (!sanitizedImages.ok) {
    return c.json({ error: sanitizedImages.error }, 400);
  }

  if (!contentLengthValid) {
    return c.json(
      {
        error: hasImages
          ? '回复内容长度不能超过 1000 个字符'
          : '回复内容长度需在 1 到 1000 个字符之间',
      },
      400,
    );
  }

  if (missingRequiredAltText) {
    return c.json(
      {
        error:
          '您已开启强制图片替代文本（Alt）偏好，请为所有图片填写替代文本后再提交',
      },
      400,
    );
  }

  let replyToUser: { id: string; nickname: string } | null = null;
  if (targetId) {
    const targetRow =
      targetUserIdx >= 0
        ? (round1Results[targetUserIdx]?.results?.[0] as
            | { id: string; nickname: string }
            | undefined)
        : undefined;
    if (!targetRow) {
      return c.json({ error: '被回复的用户不存在' }, 404);
    }
    if (blockedTargetUser) {
      return c.json({ error: '由于隐私或安全限制，暂时无法回复该用户' }, 403);
    }
    replyToUser = { id: targetRow.id, nickname: targetRow.nickname };
  }

  const replyId = crypto.randomUUID();
  const nowIso = new Date().toISOString();
  const mentionCandidateRows: MentionUserLookupRow[] = [];
  for (let i = mentionStartIdx; i < mentionEndIdx; i += 1) {
    const rows = (round1Results[i]?.results ?? []) as MentionUserLookupRow[];
    for (const row of rows) {
      mentionCandidateRows.push(row);
    }
  }
  const mentions =
    mentionTokens.length > 0
      ? resolveMentionTokensFromCandidates(
          mentionTokens,
          sortMentionCandidates(mentionCandidateRows),
        )
      : [];

  const imagesJson = JSON.stringify(images);

  await c.env.DB.batch([
    c.env.DB.prepare(
      `INSERT INTO comment_replies (id, comment_id, post_id, author_id, reply_to_user_id, content, images_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    ).bind(
      replyId,
      commentId,
      postId,
      user.id,
      replyToUser ? replyToUser.id : null,
      content,
      imagesJson,
      nowIso,
    ),
    c.env.DB.prepare(
      'UPDATE posts SET comments_count = comments_count + 1 WHERE id = ?',
    ).bind(postId),
    buildTopicHeatDeltaStatement(
      c.env.DB,
      postId,
      TOPIC_HEAT_WEIGHTS.comment,
      nowIso,
    ),
    ...buildInsertCommentMentionsStatements(
      c.env.DB,
      'reply',
      replyId,
      postId,
      mentions,
      nowIso,
    ),
  ]);

  const recipientIds = new Set<string>();
  if (replyToUser?.id) recipientIds.add(replyToUser.id);
  recipientIds.add(parentComment.author_id);
  recipientIds.add(post.author_id);
  recipientIds.delete(user.id);

  const replyMentionRecipients = mentions.filter(
    (m) =>
      m.userId !== user.id &&
      !m.isOfficial &&
      !m.isFeedbackAccount &&
      !recipientIds.has(m.userId),
  );

  const replyNotificationPreview = content || '[图片]';

  if (recipientIds.size > 0 || replyMentionRecipients.length > 0) {
    const commentRecipientList = Array.from(recipientIds);
    runInBackground(
      c,
      async () => {
        await Promise.all([
          ...commentRecipientList.map((recipientId) =>
            createOrUpdateNotification(c.env, {
              recipientId,
              actorId: user.id,
              type: 'comment',
              postId,
              commentId,
              contentPreview: replyNotificationPreview,
            }),
          ),
          ...replyMentionRecipients.map((m) =>
            createOrUpdateNotification(c.env, {
              recipientId: m.userId,
              actorId: user.id,
              type: 'mention',
              postId,
              commentId,
              contentPreview: replyNotificationPreview,
            }),
          ),
        ]);
      },
      'reply-notifications',
    );
  }

  return c.json(
    {
      ok: true,
      reply: {
        id: replyId,
        commentId,
        postId,
        content,
        images,
        mentions,
        author: {
          id: user.id,
          nickname: user.nickname,
          avatarSeed: user.avatarSeed,
          avatarUrl: user.avatarUrl,
        },
        replyToUser,
        likesCount: 0,
        likedByMe: false,
        hiddenByAuthor: false,
        hiddenAt: null,
        editedAt: null,
        createdAt: nowIso,
      },
    },
    201,
  );
});

interface LikeCommentTargetRow {
  post_id: string;
  post_author_id: string;
  post_visibility?: string | null;
  parent_comment_id?: string | null;
  comment_hidden_by_author: number;
  reply_hidden_by_author?: number;
  target_id: string | null;
  target_author_id: string | null;
  target_content: string | null;
  target_likes_count: number;
  already_liked: number;
  viewer_follows_post_author: number;
  viewer_is_mentioned: number;
  has_block: number;
}

const LIKE_COMMENT_TARGET_CONFIG = {
  comment: {
    notFoundError: '评论不存在',
    blockedError: '由于隐私或安全限制，暂时无法点赞该评论',
    hiddenError: '已隐藏的评论无法点赞',
    deleteLikeSql:
      'DELETE FROM comment_likes WHERE comment_id = ? AND user_id = ?',
    decrementLikesSql:
      'UPDATE comments SET likes_count = MAX(0, likes_count - 1) WHERE id = ? RETURNING likes_count',
    insertLikeSql:
      'INSERT OR IGNORE INTO comment_likes (comment_id, user_id, created_at) VALUES (?, ?, ?)',
    incrementLikesSql:
      'UPDATE comments SET likes_count = likes_count + 1 WHERE id = ? RETURNING likes_count',
    unlikeNotificationTaskLabel: 'comment-unlike-notification',
    likeNotificationTaskLabel: 'comment-like-notification',
  },
  reply: {
    notFoundError: '回复不存在',
    blockedError: '由于隐私或安全限制，暂时无法点赞该回复',
    hiddenError: '已隐藏的回复无法点赞',
    deleteLikeSql:
      'DELETE FROM comment_reply_likes WHERE reply_id = ? AND user_id = ?',
    decrementLikesSql:
      'UPDATE comment_replies SET likes_count = MAX(0, likes_count - 1) WHERE id = ? RETURNING likes_count',
    insertLikeSql:
      'INSERT OR IGNORE INTO comment_reply_likes (reply_id, user_id, created_at) VALUES (?, ?, ?)',
    incrementLikesSql:
      'UPDATE comment_replies SET likes_count = likes_count + 1 WHERE id = ? RETURNING likes_count',
    unlikeNotificationTaskLabel: 'reply-unlike-notification',
    likeNotificationTaskLabel: 'reply-like-notification',
  },
} as const;

async function toggleCommentTargetLike(
  c: Context<AppEnv>,
  targetType: 'comment' | 'reply',
): Promise<Response> {
  const user = await getSessionUser(c);
  if (!user) {
    return c.json({ error: '请先登录后再点赞' }, 401);
  }

  const config = LIKE_COMMENT_TARGET_CONFIG[targetType];
  const postId = c.req.param('id') ?? '';
  const commentId = c.req.param('commentId') ?? '';
  const targetId =
    targetType === 'reply' ? (c.req.param('replyId') ?? '') : commentId;

  const row =
    targetType === 'comment'
      ? await c.env.DB.prepare(
          `SELECT
             p.id AS post_id,
             p.author_id AS post_author_id,
             p.visibility AS post_visibility,
             c.id AS target_id,
             c.author_id AS target_author_id,
             c.content AS target_content,
             COALESCE(c.hidden_by_author, 0) AS comment_hidden_by_author,
             COALESCE(c.likes_count, 0) AS target_likes_count,
             EXISTS(
               SELECT 1 FROM comment_likes cl
               WHERE cl.comment_id = c.id AND cl.user_id = ?
             ) AS already_liked,
             CASE
               WHEN p.visibility = 'followers' THEN EXISTS(
                 SELECT 1 FROM user_follows uf
                 WHERE uf.follower_id = ? AND uf.following_id = p.author_id
               )
               ELSE 0
             END AS viewer_follows_post_author,
             CASE
               WHEN p.visibility = 'followers' THEN EXISTS(
                 SELECT 1 FROM post_mentions pm
                 WHERE pm.post_id = p.id AND pm.mentioned_user_id = ?
               )
               ELSE 0
             END AS viewer_is_mentioned,
             EXISTS(
               SELECT 1 FROM user_blocks ub
               WHERE (ub.blocker_id = ? AND ub.blocked_id IN (p.author_id, c.author_id))
                  OR (ub.blocked_id = ? AND ub.blocker_id IN (p.author_id, c.author_id))
             ) AS has_block
           FROM posts p
           LEFT JOIN comments c ON c.id = ? AND c.post_id = p.id
           WHERE p.id = ?
           LIMIT 1`,
        )
          .bind(user.id, user.id, user.id, user.id, user.id, commentId, postId)
          .first<LikeCommentTargetRow>()
      : await c.env.DB.prepare(
          `SELECT
             p.id AS post_id,
             p.author_id AS post_author_id,
             p.visibility AS post_visibility,
             c.id AS parent_comment_id,
             COALESCE(c.hidden_by_author, 0) AS comment_hidden_by_author,
             r.id AS target_id,
             r.author_id AS target_author_id,
             r.content AS target_content,
             COALESCE(r.hidden_by_author, 0) AS reply_hidden_by_author,
             COALESCE(r.likes_count, 0) AS target_likes_count,
             EXISTS(
               SELECT 1 FROM comment_reply_likes crl
               WHERE crl.reply_id = r.id AND crl.user_id = ?
             ) AS already_liked,
             CASE
               WHEN p.visibility = 'followers' THEN EXISTS(
                 SELECT 1 FROM user_follows uf
                 WHERE uf.follower_id = ? AND uf.following_id = p.author_id
               )
               ELSE 0
             END AS viewer_follows_post_author,
             CASE
               WHEN p.visibility = 'followers' THEN EXISTS(
                 SELECT 1 FROM post_mentions pm
                 WHERE pm.post_id = p.id AND pm.mentioned_user_id = ?
               )
               ELSE 0
             END AS viewer_is_mentioned,
             EXISTS(
               SELECT 1 FROM user_blocks ub
               WHERE (ub.blocker_id = ? AND ub.blocked_id IN (p.author_id, c.author_id, r.author_id))
                  OR (ub.blocked_id = ? AND ub.blocker_id IN (p.author_id, c.author_id, r.author_id))
             ) AS has_block
           FROM posts p
           LEFT JOIN comments c ON c.id = ? AND c.post_id = p.id
           LEFT JOIN comment_replies r ON r.id = ? AND r.comment_id = c.id AND r.post_id = p.id
           WHERE p.id = ?
           LIMIT 1`,
        )
          .bind(
            user.id,
            user.id,
            user.id,
            user.id,
            user.id,
            commentId,
            targetId,
            postId,
          )
          .first<LikeCommentTargetRow>();

  if (!row) {
    return c.json({ error: '帖子不存在' }, 404);
  }

  if (
    !canViewPostVisibility({
      visibility: normalizePostVisibility(row.post_visibility),
      postAuthorId: row.post_author_id,
      viewerId: user.id,
      viewerFollowsAuthor: Boolean(row.viewer_follows_post_author),
      viewerIsMentioned: Boolean(row.viewer_is_mentioned),
    })
  ) {
    return c.json({ error: '帖子不存在' }, 404);
  }

  if (
    (targetType === 'reply' && !row.parent_comment_id) ||
    !row.target_id ||
    !row.target_author_id
  ) {
    return c.json({ error: config.notFoundError }, 404);
  }

  if (row.has_block) {
    return c.json({ error: config.blockedError }, 403);
  }

  if (
    row.comment_hidden_by_author ||
    (targetType === 'reply' && row.reply_hidden_by_author)
  ) {
    return c.json({ error: config.hiddenError }, 403);
  }

  const alreadyLiked = Boolean(row.already_liked);
  let liked = !alreadyLiked;
  let likesCount = Number(row.target_likes_count ?? 0);
  const nowIso = new Date().toISOString();
  const targetAuthorId = row.target_author_id;

  if (alreadyLiked) {
    const delRes = await c.env.DB.prepare(config.deleteLikeSql)
      .bind(targetId, user.id)
      .run();

    if (delRes.meta.changes && delRes.meta.changes > 0) {
      const updatedRow = await c.env.DB.prepare(config.decrementLikesSql)
        .bind(targetId)
        .first<{ likes_count: number }>();
      likesCount = Number(
        updatedRow?.likes_count ?? Math.max(0, likesCount - 1),
      );
      if (targetAuthorId !== user.id) {
        runInBackground(
          c,
          () =>
            clearUnreadLikeNotification(c.env, {
              recipientId: targetAuthorId,
              actorId: user.id,
              postId,
              commentId: targetId,
            }),
          config.unlikeNotificationTaskLabel,
        );
      }
    }
    liked = false;
  } else {
    const insRes = await c.env.DB.prepare(config.insertLikeSql)
      .bind(targetId, user.id, nowIso)
      .run();

    if (insRes.meta.changes && insRes.meta.changes > 0) {
      const updatedRow = await c.env.DB.prepare(config.incrementLikesSql)
        .bind(targetId)
        .first<{ likes_count: number }>();
      likesCount = Number(updatedRow?.likes_count ?? likesCount + 1);
      if (targetAuthorId !== user.id) {
        const preview = ((row.target_content ?? '').trim() || '[图片]').slice(
          0,
          80,
        );
        runInBackground(
          c,
          () =>
            createOrUpdateNotification(c.env, {
              recipientId: targetAuthorId,
              actorId: user.id,
              type: 'like',
              postId,
              commentId: targetId,
              contentPreview: preview,
            }),
          config.likeNotificationTaskLabel,
        );
      }
    }
    liked = true;
  }

  return c.json({
    ok: true,
    liked,
    likesCount,
  });
}

postRoutes.post('/:id/comments/:commentId/like', (c) =>
  toggleCommentTargetLike(c, 'comment'),
);

postRoutes.post('/:id/comments/:commentId/replies/:replyId/like', (c) =>
  toggleCommentTargetLike(c, 'reply'),
);

async function countHiddenItemsForPost(
  db: D1Database,
  postId: string,
): Promise<number> {
  const row = await db
    .prepare(
      `SELECT
         (SELECT COUNT(*) FROM comments WHERE post_id = ? AND hidden_by_author = 1) +
         (SELECT COUNT(*) FROM comment_replies WHERE post_id = ? AND hidden_by_author = 1) AS total_hidden`,
    )
    .bind(postId, postId)
    .first<{ total_hidden?: number | null }>();
  return Number(row?.total_hidden ?? 0);
}

type ModerationSession = {
  user: Awaited<ReturnType<typeof getSessionUser>>;
  isAdmin: boolean;
};

type ModerationPostRow = {
  id: string;
  author_id: string;
};

type CommentModerationRow = {
  id: string;
  post_id: string;
  author_id: string;
  hidden_by_author: number;
  hidden_at: string | null;
};

type ReplyModerationRow = CommentModerationRow & {
  comment_id: string;
  content: string;
};

type CommentModerationContext = ModerationSession & {
  kind: 'comment';
  postId: string;
  commentId: string;
  post: ModerationPostRow;
  target: CommentModerationRow;
  ticketEvent: { id: string } | null;
};

type ReplyModerationContext = ModerationSession & {
  kind: 'reply';
  postId: string;
  commentId: string;
  replyId: string;
  post: ModerationPostRow;
  target: ReplyModerationRow;
  ticketEvent: null;
};

async function requireModerationSession(
  c: Context<AppEnv>,
): Promise<ModerationSession | Response> {
  const [user, isAdmin] = await Promise.all([
    getSessionUser(c),
    isConfiguredAdminSession(c),
  ]);

  if (!user && !isAdmin) {
    return c.json({ error: '请先登录' }, 401);
  }

  return { user, isAdmin };
}

function canAuthorOrAdminModerate(
  session: ModerationSession,
  postAuthorId: string,
): boolean {
  return (
    session.isAdmin || Boolean(session.user && session.user.id === postAuthorId)
  );
}

function canDeleteCommentOrReply(
  session: ModerationSession,
  postAuthorId: string,
  targetAuthorId: string,
): boolean {
  return (
    session.isAdmin ||
    Boolean(
      session.user &&
        (session.user.id === targetAuthorId ||
          session.user.id === postAuthorId),
    )
  );
}

async function loadCommentModerationContext(
  c: Context<AppEnv>,
  options?: { includeTicketEvent?: boolean },
): Promise<CommentModerationContext | Response> {
  const session = await requireModerationSession(c);
  if (session instanceof Response) {
    return session;
  }

  const postId = c.req.param('id') ?? '';
  const commentId = c.req.param('commentId') ?? '';

  const [post, comment, ticketEvent] = await Promise.all([
    c.env.DB.prepare('SELECT id, author_id FROM posts WHERE id = ? LIMIT 1')
      .bind(postId)
      .first<ModerationPostRow>(),
    c.env.DB.prepare(
      `SELECT id, post_id, author_id, COALESCE(hidden_by_author, 0) AS hidden_by_author, hidden_at
       FROM comments
       WHERE id = ? AND post_id = ?
       LIMIT 1`,
    )
      .bind(commentId, postId)
      .first<CommentModerationRow>(),
    options?.includeTicketEvent
      ? c.env.DB.prepare(
          'SELECT id FROM comment_ticket_events WHERE comment_id = ? LIMIT 1',
        )
          .bind(commentId)
          .first<{ id: string }>()
      : Promise.resolve(null),
  ]);

  if (!post || !comment) {
    return c.json({ error: '帖子或评论不存在' }, 404);
  }

  return {
    ...session,
    kind: 'comment',
    postId,
    commentId,
    post,
    target: comment,
    ticketEvent,
  };
}

async function loadReplyModerationContext(
  c: Context<AppEnv>,
): Promise<ReplyModerationContext | Response> {
  const session = await requireModerationSession(c);
  if (session instanceof Response) {
    return session;
  }

  const postId = c.req.param('id') ?? '';
  const commentId = c.req.param('commentId') ?? '';
  const replyId = c.req.param('replyId') ?? '';

  const [post, reply] = await Promise.all([
    c.env.DB.prepare('SELECT id, author_id FROM posts WHERE id = ? LIMIT 1')
      .bind(postId)
      .first<ModerationPostRow>(),
    c.env.DB.prepare(
      `SELECT id, comment_id, post_id, author_id, content, COALESCE(hidden_by_author, 0) AS hidden_by_author, hidden_at
       FROM comment_replies
       WHERE id = ? AND comment_id = ? AND post_id = ?
       LIMIT 1`,
    )
      .bind(replyId, commentId, postId)
      .first<ReplyModerationRow>(),
  ]);

  if (!post || !reply) {
    return c.json({ error: '帖子或回复不存在' }, 404);
  }

  return {
    ...session,
    kind: 'reply',
    postId,
    commentId,
    replyId,
    post,
    target: reply,
    ticketEvent: null,
  };
}

async function hideModerationTarget(
  c: Context<AppEnv>,
  kind: 'comment' | 'reply',
): Promise<Response> {
  const ctx =
    kind === 'comment'
      ? await loadCommentModerationContext(c, { includeTicketEvent: true })
      : await loadReplyModerationContext(c);
  if (ctx instanceof Response) {
    return ctx;
  }

  if (!canAuthorOrAdminModerate(ctx, ctx.post.author_id)) {
    return c.json(
      {
        error:
          ctx.kind === 'comment'
            ? '仅帖子作者或管理员可隐藏评论'
            : '仅帖子作者或管理员可隐藏回复',
      },
      403,
    );
  }

  if (ctx.kind === 'comment' && ctx.ticketEvent && !ctx.isAdmin) {
    return c.json(
      { error: '该评论关联了官方工单状态记录，仅管理员可隐藏' },
      403,
    );
  }

  const targetIds =
    ctx.kind === 'reply'
      ? { commentId: ctx.commentId, replyId: ctx.replyId }
      : { commentId: ctx.commentId };

  if (ctx.target.hidden_by_author) {
    return c.json({
      ok: true,
      ...targetIds,
      hiddenByAuthor: true,
      hiddenAt: ctx.target.hidden_at,
    });
  }

  const hiddenCount = await countHiddenItemsForPost(c.env.DB, ctx.postId);
  if (hiddenCount >= MAX_HIDDEN_REPLIES_PER_POST) {
    return c.json(
      {
        error: `单篇帖子最多可隐藏 ${MAX_HIDDEN_REPLIES_PER_POST} 条评论或回复`,
      },
      400,
    );
  }

  const nowIso = new Date().toISOString();
  if (ctx.kind === 'comment') {
    await c.env.DB.prepare(
      `UPDATE comments
       SET hidden_by_author = 1, hidden_at = ?
       WHERE id = ? AND post_id = ?`,
    )
      .bind(nowIso, ctx.commentId, ctx.postId)
      .run();
  } else {
    await c.env.DB.prepare(
      `UPDATE comment_replies
       SET hidden_by_author = 1, hidden_at = ?
       WHERE id = ? AND comment_id = ? AND post_id = ?`,
    )
      .bind(nowIso, ctx.replyId, ctx.commentId, ctx.postId)
      .run();
  }

  return c.json({
    ok: true,
    ...targetIds,
    hiddenByAuthor: true,
    hiddenAt: nowIso,
  });
}

async function unhideModerationTarget(
  c: Context<AppEnv>,
  kind: 'comment' | 'reply',
): Promise<Response> {
  const ctx =
    kind === 'comment'
      ? await loadCommentModerationContext(c)
      : await loadReplyModerationContext(c);
  if (ctx instanceof Response) {
    return ctx;
  }

  if (!canAuthorOrAdminModerate(ctx, ctx.post.author_id)) {
    return c.json(
      {
        error:
          ctx.kind === 'comment'
            ? '仅帖子作者或管理员可取消隐藏评论'
            : '仅帖子作者或管理员可取消隐藏回复',
      },
      403,
    );
  }

  if (ctx.kind === 'comment') {
    await c.env.DB.prepare(
      `UPDATE comments
       SET hidden_by_author = 0, hidden_at = NULL
       WHERE id = ? AND post_id = ?`,
    )
      .bind(ctx.commentId, ctx.postId)
      .run();
  } else {
    await c.env.DB.prepare(
      `UPDATE comment_replies
       SET hidden_by_author = 0, hidden_at = NULL
       WHERE id = ? AND comment_id = ? AND post_id = ?`,
    )
      .bind(ctx.replyId, ctx.commentId, ctx.postId)
      .run();
  }

  const targetIds =
    ctx.kind === 'reply'
      ? { commentId: ctx.commentId, replyId: ctx.replyId }
      : { commentId: ctx.commentId };

  return c.json({
    ok: true,
    ...targetIds,
    hiddenByAuthor: false,
    hiddenAt: null,
  });
}

postRoutes.post('/:id/comments/:commentId/hide', (c) =>
  hideModerationTarget(c, 'comment'),
);

postRoutes.delete('/:id/comments/:commentId/hide', (c) =>
  unhideModerationTarget(c, 'comment'),
);

postRoutes.post('/:id/comments/:commentId/replies/:replyId/hide', (c) =>
  hideModerationTarget(c, 'reply'),
);

postRoutes.delete('/:id/comments/:commentId/replies/:replyId/hide', (c) =>
  unhideModerationTarget(c, 'reply'),
);

async function loadExistingCommentTargetMentions(
  db: D1Database,
  targetType: 'comment' | 'reply',
  targetId: string,
): Promise<ResolvedMention[]> {
  const rows = await db
    .prepare(
      `SELECT cm.target_type, cm.target_id, cm.mentioned_user_id, cm.matched_text,
              u.nickname,
              CASE WHEN oa.user_id IS NOT NULL THEN 1 ELSE 0 END AS is_official,
              COALESCE(oa.is_feedback_account, 0) AS is_feedback_account,
              COALESCE(oa.badge_label, '') AS official_badge
       FROM comment_mentions cm
       JOIN users u ON u.id = cm.mentioned_user_id
       LEFT JOIN official_accounts oa ON oa.user_id = u.id
       WHERE cm.target_type = ? AND cm.target_id = ?
       ORDER BY is_official DESC, cm.created_at ASC`,
    )
    .bind(targetType, targetId)
    .all<CommentMentionRow>();
  const { commentMentions, replyMentions } = mapCommentMentionRows(
    rows.results ?? [],
  );
  return (
    (targetType === 'comment'
      ? commentMentions.get(targetId)
      : replyMentions.get(targetId)) ?? []
  );
}

function computeNextEditedAtIso(
  createdAt: string,
  previousEditedAt: string | null,
): string {
  const createdAtMs = Date.parse(createdAt);
  const prevEditedAtMs = previousEditedAt
    ? Date.parse(previousEditedAt)
    : Number.NaN;
  const minAnchorMs = Math.max(
    Number.isFinite(createdAtMs) ? createdAtMs : 0,
    Number.isFinite(prevEditedAtMs) ? prevEditedAtMs : 0,
  );
  const nowMs = Date.now();
  return minAnchorMs > 0
    ? new Date(Math.max(nowMs, minAnchorMs + 1)).toISOString()
    : new Date(nowMs).toISOString();
}

interface EditableCommentTargetRow {
  id: string;
  comment_id?: string;
  post_id: string;
  author_id: string;
  content: string;
  images_json: string | null;
  created_at: string;
  edited_at: string | null;
}

const EDIT_COMMENT_TARGET_CONFIG = {
  comment: {
    unauthorizedError: '请先登录后再编辑评论',
    notFoundError: '帖子或评论不存在',
    forbiddenError: '仅评论作者本人可编辑',
    contentTooLongError: '评论内容不能超过 1000 字',
    contentLengthError: '评论内容需在 1 到 1000 字之间',
    notificationTaskLabel: 'comment-edit-mention-notifications',
  },
  reply: {
    unauthorizedError: '请先登录后再编辑回复',
    notFoundError: '帖子或回复不存在',
    forbiddenError: '仅回复作者本人可编辑',
    contentTooLongError: '回复内容不能超过 1000 字',
    contentLengthError: '回复内容需在 1 到 1000 字之间',
    notificationTaskLabel: 'reply-edit-mention-notifications',
  },
} as const;

async function editCommentTarget(
  c: Context<AppEnv>,
  targetType: 'comment' | 'reply',
): Promise<Response> {
  const config = EDIT_COMMENT_TARGET_CONFIG[targetType];
  const user = await getSessionUser(c);
  if (!user) {
    return c.json({ error: config.unauthorizedError }, 401);
  }

  const postId = c.req.param('id') ?? '';
  const commentId = c.req.param('commentId') ?? '';
  const targetId =
    targetType === 'reply' ? (c.req.param('replyId') ?? '') : commentId;

  const [post, existing, ticketEvent] = await Promise.all([
    c.env.DB.prepare('SELECT id, author_id FROM posts WHERE id = ? LIMIT 1')
      .bind(postId)
      .first<{ id: string; author_id: string }>(),
    targetType === 'comment'
      ? c.env.DB.prepare(
          `SELECT id, post_id, author_id, content, images_json, created_at, edited_at
           FROM comments
           WHERE id = ? AND post_id = ?
           LIMIT 1`,
        )
          .bind(commentId, postId)
          .first<EditableCommentTargetRow>()
      : c.env.DB.prepare(
          `SELECT id, comment_id, post_id, author_id, content, images_json, created_at, edited_at
           FROM comment_replies
           WHERE id = ? AND comment_id = ? AND post_id = ?
           LIMIT 1`,
        )
          .bind(targetId, commentId, postId)
          .first<EditableCommentTargetRow>(),
    targetType === 'comment'
      ? c.env.DB.prepare(
          'SELECT id FROM comment_ticket_events WHERE comment_id = ? LIMIT 1',
        )
          .bind(commentId)
          .first<{ id: string }>()
      : Promise.resolve(null),
  ]);

  if (!post || !existing) {
    return c.json({ error: config.notFoundError }, 404);
  }
  if (ticketEvent) {
    return c.json({ error: '该评论关联了官方工单状态记录，暂不支持编辑' }, 403);
  }
  if (existing.author_id !== user.id) {
    return c.json({ error: config.forbiddenError }, 403);
  }

  const body = await c.req.json<{ content?: unknown }>().catch(() => null);
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return c.json({ error: '请求格式错误' }, 400);
  }

  const existingImages = parsePostImages(existing.images_json, null);
  const content = typeof body.content === 'string' ? body.content.trim() : '';
  if (
    existingImages.length > 0
      ? content.length > 1000
      : content.length < 1 || content.length > 1000
  ) {
    return c.json(
      {
        error:
          existingImages.length > 0
            ? config.contentTooLongError
            : config.contentLengthError,
      },
      400,
    );
  }

  const buildResponsePayload = (
    nextContent: string,
    nextMentions: ResolvedMention[],
    nextEditedAt: string | null,
  ) =>
    targetType === 'comment'
      ? {
          ok: true,
          comment: {
            id: existing.id,
            postId: existing.post_id,
            content: nextContent,
            images: existingImages,
            mentions: nextMentions,
            editedAt: nextEditedAt,
            createdAt: existing.created_at,
          },
        }
      : {
          ok: true,
          reply: {
            id: existing.id,
            commentId: existing.comment_id ?? commentId,
            postId: existing.post_id,
            content: nextContent,
            images: existingImages,
            mentions: nextMentions,
            editedAt: nextEditedAt,
            createdAt: existing.created_at,
          },
        };

  if (content === existing.content) {
    const currentMentions = await loadExistingCommentTargetMentions(
      c.env.DB,
      targetType,
      targetId,
    );
    return c.json(
      buildResponsePayload(
        existing.content,
        currentMentions,
        existing.edited_at ?? null,
      ),
    );
  }

  const mentionTokens = extractMentionTokens(content);
  const [mentions, existingMentionRows] = await Promise.all([
    resolveMentionedUsers(c.env.DB, mentionTokens),
    c.env.DB.prepare(
      `SELECT mentioned_user_id
       FROM comment_mentions
       WHERE target_type = ? AND target_id = ?`,
    )
      .bind(targetType, targetId)
      .all<{ mentioned_user_id: string }>(),
  ]);

  const existingMentionIds = new Set(
    (existingMentionRows.results ?? []).map((r) => r.mentioned_user_id),
  );
  const editedAtIso = computeNextEditedAtIso(
    existing.created_at,
    existing.edited_at,
  );

  const updateTargetStatement =
    targetType === 'comment'
      ? c.env.DB.prepare(
          `UPDATE comments
           SET content = ?, edited_at = ?
           WHERE id = ? AND post_id = ?`,
        ).bind(content, editedAtIso, commentId, postId)
      : c.env.DB.prepare(
          `UPDATE comment_replies
           SET content = ?, edited_at = ?
           WHERE id = ? AND comment_id = ? AND post_id = ?`,
        ).bind(content, editedAtIso, targetId, commentId, postId);

  await c.env.DB.batch([
    updateTargetStatement,
    c.env.DB.prepare(
      `DELETE FROM comment_mentions
       WHERE target_type = ? AND target_id = ?`,
    ).bind(targetType, targetId),
    ...buildInsertCommentMentionsStatements(
      c.env.DB,
      targetType,
      targetId,
      postId,
      mentions,
      editedAtIso,
    ),
  ]);

  invalidatePublicApiCache('posts:');

  const newMentionRecipients = mentions.filter(
    (m) =>
      !existingMentionIds.has(m.userId) &&
      m.userId !== user.id &&
      !m.isOfficial &&
      !m.isFeedbackAccount,
  );
  if (newMentionRecipients.length > 0) {
    runInBackground(
      c,
      async () => {
        await Promise.all(
          newMentionRecipients.map((m) =>
            createOrUpdateNotification(c.env, {
              recipientId: m.userId,
              actorId: user.id,
              type: 'mention',
              postId,
              commentId,
              contentPreview: content,
            }),
          ),
        );
      },
      config.notificationTaskLabel,
    );
  }

  return c.json(buildResponsePayload(content, mentions, editedAtIso));
}

postRoutes.patch('/:id/comments/:commentId', (c) =>
  editCommentTarget(c, 'comment'),
);

postRoutes.patch('/:id/comments/:commentId/replies/:replyId', (c) =>
  editCommentTarget(c, 'reply'),
);

postRoutes.delete('/:id/comments/:commentId', async (c) => {
  const ctx = await loadCommentModerationContext(c, {
    includeTicketEvent: true,
  });
  if (ctx instanceof Response) {
    return ctx;
  }

  if (ctx.ticketEvent && !ctx.isAdmin) {
    return c.json(
      { error: '该评论关联了官方工单状态记录，仅管理员可删除' },
      403,
    );
  }

  if (!canDeleteCommentOrReply(ctx, ctx.post.author_id, ctx.target.author_id)) {
    return c.json({ error: '无权删除该评论' }, 403);
  }

  const { deletedCount, deletedRepliesCount, commentsCount } =
    await deleteCommentCascade(c.env, ctx.postId, ctx.commentId, c);

  return c.json({
    ok: true,
    deletedCount,
    deletedCommentId: ctx.commentId,
    deletedRepliesCount,
    commentsCount,
  });
});

postRoutes.delete('/:id/comments/:commentId/replies/:replyId', async (c) => {
  const ctx = await loadReplyModerationContext(c);
  if (ctx instanceof Response) {
    return ctx;
  }

  if (!canDeleteCommentOrReply(ctx, ctx.post.author_id, ctx.target.author_id)) {
    return c.json({ error: '无权删除该回复' }, 403);
  }

  const { deletedCount, commentsCount } = await deleteCommentReplyCascade(
    c.env,
    {
      postId: ctx.postId,
      commentId: ctx.commentId,
      replyId: ctx.replyId,
      replyAuthorId: ctx.target.author_id,
      replyContent: ctx.target.content,
    },
    c,
  );

  return c.json({
    ok: true,
    deletedCount,
    deletedReplyId: ctx.replyId,
    commentId: ctx.commentId,
    commentsCount,
  });
});

async function resolveAccessiblePost(
  c: Context<AppEnv>,
  postId: string,
  viewerId: string,
): Promise<{ id: string; authorId: string; rootPostId: string } | null> {
  const post = await c.env.DB.prepare(
    `SELECT id, author_id, visibility, thread_root_id
     FROM posts
     WHERE id = ?
     LIMIT 1`,
  )
    .bind(postId)
    .first<{
      id: string;
      author_id: string;
      visibility: string | null;
      thread_root_id: string | null;
    }>();

  if (!post) {
    return null;
  }

  if (post.author_id !== viewerId) {
    const blocked = await hasBlockBetween(c.env.DB, viewerId, post.author_id);
    if (blocked) {
      return null;
    }
    const visibility = normalizePostVisibility(post.visibility);
    const canView = await checkPostViewAccess(c.env.DB, {
      postId: post.id,
      postAuthorId: post.author_id,
      visibility,
      viewerId,
    });
    if (!canView) {
      return null;
    }
  }

  return {
    id: post.id,
    authorId: post.author_id,
    rootPostId: post.thread_root_id ?? post.id,
  };
}

async function handleThreadMuteToggle(
  c: Context<AppEnv>,
  muted: boolean,
): Promise<Response> {
  const user = await getSessionUser(c);
  if (!user) {
    return c.json({ error: '请先登录' }, 401);
  }

  const postId = c.req.param('id') ?? '';
  const resolved = await resolveAccessiblePost(c, postId, user.id);
  if (!resolved) {
    return c.json({ error: '帖子不存在或无权访问' }, 404);
  }

  const nowIso = new Date().toISOString();
  if (muted) {
    await c.env.DB.prepare(
      `INSERT OR IGNORE INTO user_muted_threads (user_id, root_post_id, created_at)
       VALUES (?, ?, ?)`,
    )
      .bind(user.id, resolved.rootPostId, nowIso)
      .run();
  } else {
    await c.env.DB.prepare(
      'DELETE FROM user_muted_threads WHERE user_id = ? AND root_post_id = ?',
    )
      .bind(user.id, resolved.rootPostId)
      .run();
  }

  const unreadByType = await getNotificationsUnreadByType(c.env.DB, user.id, {
    nowIso,
  });
  const unreadCount = sumUnreadByType(unreadByType);

  runInBackground(
    c,
    () =>
      pushUserEvent(c.env, user.id, {
        type: 'notification:read',
        unreadCount,
        unreadByType,
      }),
    muted ? 'thread-mute-notification-sync' : 'thread-unmute-notification-sync',
  );

  return c.json({
    ok: true,
    rootPostId: resolved.rootPostId,
    isThreadMuted: muted,
    unreadCount,
    unreadByType,
  });
}

postRoutes.post('/:id/mute-thread', (c) => handleThreadMuteToggle(c, true));

postRoutes.delete('/:id/mute-thread', (c) => handleThreadMuteToggle(c, false));

postRoutes.post('/:id/hide', async (c) => {
  const user = await getSessionUser(c);
  if (!user) {
    return c.json({ error: '请先登录' }, 401);
  }

  const postId = c.req.param('id');
  const resolved = await resolveAccessiblePost(c, postId, user.id);
  if (!resolved) {
    return c.json({ error: '帖子不存在或无权访问' }, 404);
  }

  if (resolved.authorId === user.id) {
    return c.json({ error: '不能隐藏自己发布的动态' }, 400);
  }

  const nowIso = new Date().toISOString();
  await c.env.DB.prepare(
    `INSERT OR IGNORE INTO user_hidden_posts (user_id, post_id, created_at)
     VALUES (?, ?, ?)`,
  )
    .bind(user.id, resolved.id, nowIso)
    .run();

  return c.json({
    ok: true,
    postId: resolved.id,
    isHiddenByMe: true,
  });
});

postRoutes.delete('/:id/hide', async (c) => {
  const user = await getSessionUser(c);
  if (!user) {
    return c.json({ error: '请先登录' }, 401);
  }

  const postId = c.req.param('id');
  const resolved = await resolveAccessiblePost(c, postId, user.id);
  if (!resolved) {
    return c.json({ error: '帖子不存在或无权访问' }, 404);
  }

  await c.env.DB.prepare(
    'DELETE FROM user_hidden_posts WHERE user_id = ? AND post_id = ?',
  )
    .bind(user.id, resolved.id)
    .run();

  return c.json({
    ok: true,
    postId: resolved.id,
    isHiddenByMe: false,
  });
});

postRoutes.post('/:id/translate', async (c) => {
  c.header('Vary', 'Cookie');
  c.header('Cache-Control', 'private, no-store');

  const postId = c.req.param('id');
  const user = await getSessionUser(c);
  const viewerId = user?.id ?? null;

  let body: { targetLang?: unknown } = {};
  const rawBody = await c.req.text();
  if (rawBody.trim().length > 0) {
    try {
      const parsed = JSON.parse(rawBody) as unknown;
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        body = parsed as { targetLang?: unknown };
      } else {
        return c.json({ error: '请求体格式无效' }, 400);
      }
    } catch {
      return c.json({ error: '请求体必须为有效的 JSON' }, 400);
    }
  }

  const resolvedTarget = resolveTargetLanguage({
    requestedTargetLang: body.targetLang,
    userPreferredLanguages: user?.preferredLanguages ?? null,
    acceptLanguageHeader: c.req.header('accept-language'),
  });
  if (!resolvedTarget.ok) {
    return c.json({ error: resolvedTarget.error }, 400);
  }

  type TranslatePostLookupRow = {
    id: string;
    author_id: string;
    content: string;
    language: string | null;
    visibility: string;
    is_blocked: number;
    viewer_follows_author: number;
    viewer_is_mentioned: number;
    cached_content_hash: string | null;
    cached_source_lang: string | null;
    cached_target_lang: string | null;
    cached_translated_content: string | null;
    cached_provider: string | null;
    cached_updated_at: string | null;
  };

  let post: TranslatePostLookupRow | null;
  if (viewerId) {
    const blockFilter = buildBidirectionalBlockFilter('p.author_id', viewerId);
    post = await c.env.DB.prepare(
      `SELECT
         p.id,
         p.author_id,
         p.content,
         p.language,
         COALESCE(p.visibility, 'public') AS visibility,
         CASE
           WHEN p.author_id != ? AND NOT (${blockFilter.clauses.join(' AND ')}) THEN 1
           ELSE 0
         END AS is_blocked,
         CASE
           WHEN p.visibility = 'followers' AND p.author_id != ? THEN EXISTS(
             SELECT 1 FROM user_follows uf
             WHERE uf.follower_id = ? AND uf.following_id = p.author_id
           )
           ELSE 0
         END AS viewer_follows_author,
         CASE
           WHEN p.visibility = 'followers' AND p.author_id != ? THEN EXISTS(
             SELECT 1 FROM post_mentions pm
             WHERE pm.post_id = p.id AND pm.mentioned_user_id = ?
           )
           ELSE 0
         END AS viewer_is_mentioned,
         pt.content_hash AS cached_content_hash,
         pt.source_lang AS cached_source_lang,
         pt.target_lang AS cached_target_lang,
         pt.translated_content AS cached_translated_content,
         pt.provider AS cached_provider,
         pt.updated_at AS cached_updated_at
       FROM posts p
       LEFT JOIN post_translations pt
         ON pt.id = (
           SELECT pt2.id
           FROM post_translations pt2
           WHERE pt2.post_id = p.id AND pt2.target_lang = ?
           ORDER BY pt2.updated_at DESC, pt2.rowid DESC
           LIMIT 1
         )
       WHERE p.id = ?
       LIMIT 1`,
    )
      .bind(
        viewerId,
        ...blockFilter.params,
        viewerId,
        viewerId,
        viewerId,
        viewerId,
        resolvedTarget.targetLang,
        postId,
      )
      .first<TranslatePostLookupRow>();
  } else {
    post = await c.env.DB.prepare(
      `SELECT
         p.id,
         p.author_id,
         p.content,
         p.language,
         COALESCE(p.visibility, 'public') AS visibility,
         0 AS is_blocked,
         0 AS viewer_follows_author,
         0 AS viewer_is_mentioned,
         pt.content_hash AS cached_content_hash,
         pt.source_lang AS cached_source_lang,
         pt.target_lang AS cached_target_lang,
         pt.translated_content AS cached_translated_content,
         pt.provider AS cached_provider,
         pt.updated_at AS cached_updated_at
       FROM posts p
       LEFT JOIN post_translations pt
         ON pt.id = (
           SELECT pt2.id
           FROM post_translations pt2
           WHERE pt2.post_id = p.id AND pt2.target_lang = ?
           ORDER BY pt2.updated_at DESC, pt2.rowid DESC
           LIMIT 1
         )
       WHERE p.id = ?
       LIMIT 1`,
    )
      .bind(resolvedTarget.targetLang, postId)
      .first<TranslatePostLookupRow>();
  }

  if (!post) {
    return c.json({ error: '帖子不存在' }, 404);
  }

  if (viewerId && viewerId !== post.author_id && post.is_blocked) {
    return c.json({ error: '帖子不存在' }, 404);
  }

  const visibility = normalizePostVisibility(post.visibility);
  if (
    !canViewPostVisibility({
      visibility,
      postAuthorId: post.author_id,
      viewerId,
      viewerFollowsAuthor: Boolean(post.viewer_follows_author),
      viewerIsMentioned: Boolean(post.viewer_is_mentioned),
    })
  ) {
    return c.json({ error: '帖子不存在' }, 404);
  }

  if (!post.content || !post.content.trim()) {
    return c.json({ error: '该动态暂无可翻译的文本内容' }, 400);
  }

  const cfConnectingIp = c.req.header('cf-connecting-ip')?.trim();
  const forwardedFor = c.req.header('x-forwarded-for')?.split(',')[0]?.trim();
  const actorKey = await buildTranslationRateLimitActorKey({
    viewerId,
    clientIp: cfConnectingIp || forwardedFor || null,
  });

  const preloadedCache: PreloadedCachedTranslationRow | null =
    post.cached_content_hash !== null &&
    post.cached_target_lang !== null &&
    post.cached_translated_content !== null &&
    post.cached_provider !== null &&
    post.cached_updated_at !== null
      ? {
          content_hash: post.cached_content_hash,
          source_lang: post.cached_source_lang,
          target_lang: post.cached_target_lang,
          translated_content: post.cached_translated_content,
          provider: post.cached_provider,
          updated_at: post.cached_updated_at,
        }
      : null;

  const result = await translatePostRecord({
    env: c.env,
    postId: post.id,
    content: post.content,
    sourceLang: normalizeLanguageCode(post.language),
    targetLang: resolvedTarget.targetLang,
    actorKey,
    preloadedCache,
  });

  if (!result.ok) {
    if (result.status === 429) {
      c.header('Retry-After', String(result.retryAfterSeconds));
      return c.json(
        {
          error: result.error,
          retryAfterSeconds: result.retryAfterSeconds,
          nextAvailableAt: result.nextAvailableAt,
        },
        429,
      );
    }
    return c.json({ error: result.error, code: result.code }, 503);
  }

  return c.json(result.data, 200);
});
