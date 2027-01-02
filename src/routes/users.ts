import type {
  D1Database,
  D1PreparedStatement,
} from '@cloudflare/workers-types';
import { type Context, Hono } from 'hono';
import {
  type ContrastModePreference,
  type FontFamilyPreference,
  type FontScalePreference,
  isValidContrastModePreference,
  isValidFontFamilyPreference,
  isValidFontScalePreference,
  isValidReduceMotionPreference,
  normalizeAutoplayGifs,
  normalizeContrastModePreference,
  normalizeFontFamilyPreference,
  normalizeFontScalePreference,
  normalizeReduceMotionPreference,
  type ReduceMotionPreference,
} from '../../shared/accessibility-preferences';
import { isValidCommentSort } from '../../shared/comments';
import {
  isValidMediaDisplayMode,
  type LabelPreferences,
  type MediaDisplayMode,
  normalizeLabelPreferences,
  normalizeMediaDisplayMode,
} from '../../shared/display-preferences';
import {
  type EndorsedAccountItem,
  MAX_ENDORSED_ACCOUNTS,
} from '../../shared/endorsed-accounts';
import {
  type FeaturedTagItem,
  type FeaturedTagSuggestionItem,
  MAX_FEATURED_TAGS,
  normalizeFeaturedTagInput,
} from '../../shared/featured-tags';
import {
  sanitizePostLanguage,
  sanitizePreferredLanguages,
} from '../../shared/languages';
import { MAX_PINNED_POSTS } from '../../shared/pinned-posts';
import { runInBackground } from '../lib/background';
import {
  buildContentPreviewSqlExpr,
  CONTENT_PREVIEW_80_SQL_PREFIX_CHARS,
  projectProtectedContent,
} from '../lib/content-protection';
import { evaluateDmPermission, normalizeDmPolicy } from '../lib/dm-privacy';
import { executeBatchFollow } from '../lib/follow-batch';
import {
  buildNotificationsUnreadByTypeStatement,
  clearUnreadFollowNotification,
  clearUnreadFollowRequestNotification,
  createOrUpdateNotification,
  createOrUpdateNotificationsBatch,
  getNotificationsUnreadByType,
  mapUnreadByTypeRows,
  sumUnreadByType,
  type UnreadByTypeRow,
} from '../lib/notifications';
import { isOfficialUserId } from '../lib/official';
import { getOrderedUserPinnedPostIds } from '../lib/pinned-posts';
import {
  getUserPostCleanupPolicy,
  previewPostCleanup,
  upsertUserPostCleanupPolicy,
  validatePostCleanupPolicyPayload,
} from '../lib/post-cleanup';
import {
  appendPostSearchConditions,
  type ResolvedPostSearchUserFilters,
  resolvePostSearchUserFilters,
} from '../lib/post-search-filter';
import {
  evaluatePostSubscriptionPermission,
  isValidPostSubscriptionPolicy,
  normalizePostSubscriptionPolicy,
  type PostSubscriptionPolicy,
} from '../lib/post-subscriptions';
import {
  isValidPostVisibility,
  normalizePostVisibility,
  type PostVisibility,
} from '../lib/post-visibility';
import {
  type BuildPostSelectQueryOptions,
  buildPostSelectQuery,
  hydratePosts,
  type LeanSerializedPost,
  type PostRow,
} from '../lib/posts-query';
import { invalidatePublicApiCache } from '../lib/public-api-cache';
import {
  isValidQuotePolicy,
  normalizeQuotePolicy,
  type QuotePolicy,
} from '../lib/quote-policy';
import { pushUserEvent } from '../lib/realtime';
import {
  deriveLegacyReplyPolicy,
  isValidReplyPolicy,
  normalizeReplyPolicy,
  type ReplyPolicy,
  type ReplyRule,
  serializeReplyRulesJson,
  validateReplyRuleListOwnership,
  validateReplyRulesInput,
} from '../lib/reply-policy';
import {
  buildAuthorVisibilityFilter,
  buildBidirectionalBlockFilter,
  buildCommentMutedWordsFilter,
  buildHasBlockBetweenStatement,
  buildNotOfficialUserSql,
  buildPostMutedWordsFilter,
  canonicalizeMutedWordContexts,
  DEFAULT_MUTED_WORD_ACTION,
  DEFAULT_MUTED_WORD_CONTEXTS,
  getActiveMutedWords,
  hasBlockBetween,
  isValidMutedWordAction,
  isValidMutedWordActorScope,
  isValidMutedWordContext,
  isValidMutedWordTarget,
  MAX_MUTED_WORD_LENGTH,
  MAX_MUTED_WORDS_PER_USER,
  type ModerationListSafetyGate,
  type MutedWordAction,
  type MutedWordActorScope,
  type MutedWordContext,
  type MutedWordRow,
  type MutedWordTarget,
  normalizeMutedWordKeyword,
  serializeMutedWordContexts,
  serializeMutedWordRow,
} from '../lib/safety';
import {
  type ParsedPostSearchQuery,
  parsePostSearchQuery,
} from '../lib/search-query';
import {
  escapeSqlLike,
  parseProfileLinksJson,
  validateLabelPreferencesInput,
} from '../lib/validation';
import {
  createWebPushFanoutBudget,
  isWebPushConfigured,
} from '../lib/web-push';
import type { AppEnv } from '../types';
import {
  getSessionModerationListGate,
  getSessionUser,
  getSessionUserForFeed,
  getSessionUserForNotifications,
} from './auth';
import { invalidatePublicPostCountCache } from './posts';

// Force SQLite to drive follow_requests queries from idx_follow_requests_target_created
// via CROSS JOIN users, and split bidirectional user_blocks checks into two covering
// index NOT EXISTS probes instead of a MULTI-INDEX OR subquery.
const ACTIVE_FOLLOW_REQUESTS_FROM_CLAUSE = `FROM follow_requests fr
CROSS JOIN users u ON u.id = fr.requester_id`;

const ACTIVE_FOLLOW_REQUESTS_WHERE_CLAUSE = `WHERE fr.target_id = ?
  AND u.status = 'active'
  AND NOT EXISTS (
    SELECT 1 FROM user_blocks ub
    WHERE ub.blocker_id = ? AND ub.blocked_id = fr.requester_id
  )
  AND NOT EXISTS (
    SELECT 1 FROM user_blocks ub
    WHERE ub.blocker_id = fr.requester_id AND ub.blocked_id = ?
  )`;

function buildPendingFollowRequestsCountStatement(
  db: D1Database,
  targetId: string,
  countAlias: 'cnt' | 'total' = 'cnt',
): D1PreparedStatement {
  return db
    .prepare(
      `SELECT COUNT(*) AS ${countAlias}
       ${ACTIVE_FOLLOW_REQUESTS_FROM_CLAUSE}
       ${ACTIVE_FOLLOW_REQUESTS_WHERE_CLAUSE}`,
    )
    .bind(targetId, targetId, targetId);
}

const MATCHED_REPLIES_CTE = `WITH matched_replies AS (
  SELECT cr.id
  FROM comment_replies cr
  WHERE cr.author_id = ?
  UNION
  SELECT cr.id
  FROM comment_replies cr
  WHERE cr.reply_to_user_id = ?
  UNION
  SELECT cr.id
  FROM comments cm
  JOIN comment_replies cr ON cr.comment_id = cm.id
  WHERE cm.author_id = ?
)`;

type ProfilePostsVisibilityMode = 'all' | 'public_only' | 'public_or_mentioned';

function buildProfileOwnPostsVisibilityClause(
  mode: ProfilePostsVisibilityMode,
): string {
  return mode === 'all'
    ? ''
    : mode === 'public_or_mentioned'
      ? " AND (p.visibility IN ('public', 'unlisted') OR EXISTS (SELECT 1 FROM post_mentions pm_vis WHERE pm_vis.post_id = p.id AND pm_vis.mentioned_user_id = ?))"
      : " AND p.visibility IN ('public', 'unlisted')";
}

function buildProfilePostsEventsCte(mode: ProfilePostsVisibilityMode): string {
  const ownPostsVisibilityClause = buildProfileOwnPostsVisibilityClause(mode);
  return `WITH target_pin AS (
  SELECT post_id, pin_order
  FROM user_pinned_posts
  WHERE user_id = ?
),
profile_events AS (
  SELECT p.id AS post_id, p.created_at AS event_at, NULL AS repost_user_id, 0 AS is_repost
  FROM posts p
  WHERE p.author_id = ?${ownPostsVisibilityClause}
  UNION ALL
  SELECT pr.post_id AS post_id, pr.created_at AS event_at, pr.user_id AS repost_user_id, 1 AS is_repost
  FROM post_reposts pr
  JOIN posts p ON p.id = pr.post_id
  WHERE pr.user_id = ? AND p.visibility IN ('public', 'unlisted')
),
ranked_events AS (
  SELECT pe.post_id, pe.event_at, pe.repost_user_id,
         CASE WHEN tp.post_id IS NOT NULL AND pe.is_repost = 0 THEN 1 ELSE 0 END AS is_pinned,
         CASE WHEN tp.post_id IS NOT NULL AND pe.is_repost = 0 THEN tp.pin_order ELSE 999999 END AS pin_order,
         ROW_NUMBER() OVER (
           PARTITION BY pe.post_id
           ORDER BY CASE WHEN tp.post_id IS NOT NULL THEN pe.is_repost ELSE 0 END ASC,
                    pe.event_at DESC,
                    pe.is_repost ASC
         ) AS rn
  FROM profile_events pe
  LEFT JOIN target_pin tp ON tp.post_id = pe.post_id
),
deduped_events AS (
  SELECT post_id, event_at, repost_user_id, is_pinned, pin_order
  FROM ranked_events
  WHERE rn = 1
)`;
}

function buildBoundedProfilePostsEventsCte(
  mode: ProfilePostsVisibilityMode,
): string {
  const ownPostsVisibilityClause = buildProfileOwnPostsVisibilityClause(mode);
  return `WITH target_pin AS MATERIALIZED (
  SELECT post_id, pin_order
  FROM user_pinned_posts
  WHERE user_id = ?
),
profile_events AS (
  SELECT p.id AS post_id, p.created_at AS event_at, NULL AS repost_user_id, 0 AS is_repost, 2 AS branch_type
  FROM target_pin tp
  CROSS JOIN posts p ON p.id = tp.post_id
  WHERE p.author_id = ?${ownPostsVisibilityClause}
  UNION ALL
  SELECT post_id, event_at, repost_user_id, is_repost, branch_type
  FROM (
    SELECT p.id AS post_id, p.created_at AS event_at, NULL AS repost_user_id, 0 AS is_repost, 0 AS branch_type
    FROM posts p
    WHERE p.author_id = ?${ownPostsVisibilityClause}
    ORDER BY p.created_at DESC
    LIMIT ?
  )
  UNION ALL
  SELECT post_id, event_at, repost_user_id, is_repost, branch_type
  FROM (
    SELECT pr.post_id AS post_id, pr.created_at AS event_at, pr.user_id AS repost_user_id, 1 AS is_repost, 1 AS branch_type
    FROM post_reposts pr
    JOIN posts p ON p.id = pr.post_id
    WHERE pr.user_id = ? AND p.visibility IN ('public', 'unlisted')
    ORDER BY pr.created_at DESC
    LIMIT ?
  )
),
branch_counts AS (
  SELECT
    COALESCE(SUM(CASE WHEN branch_type = 0 THEN 1 ELSE 0 END), 0) AS posts_branch_count,
    COALESCE(SUM(CASE WHEN branch_type = 1 THEN 1 ELSE 0 END), 0) AS reposts_branch_count
  FROM profile_events
),
ranked_events AS (
  SELECT pe.post_id, pe.event_at, pe.repost_user_id,
         CASE WHEN tp.post_id IS NOT NULL AND pe.is_repost = 0 THEN 1 ELSE 0 END AS is_pinned,
         CASE WHEN tp.post_id IS NOT NULL AND pe.is_repost = 0 THEN tp.pin_order ELSE 999999 END AS pin_order,
         ROW_NUMBER() OVER (
           PARTITION BY pe.post_id
           ORDER BY CASE WHEN tp.post_id IS NOT NULL THEN pe.is_repost ELSE 0 END ASC,
                    pe.event_at DESC,
                    pe.is_repost ASC
         ) AS rn
  FROM profile_events pe
  LEFT JOIN target_pin tp ON tp.post_id = pe.post_id
),
deduped_events AS (
  SELECT post_id, event_at, repost_user_id, is_pinned, pin_order
  FROM ranked_events
  WHERE rn = 1
)`;
}

function buildProfilePostsCountQuery(
  mode: ProfilePostsVisibilityMode,
  mutedWordsClauses: readonly string[] = [],
): string {
  const ownPostsVisibilityClause = buildProfileOwnPostsVisibilityClause(mode);
  const mutedWordsClause =
    mutedWordsClauses.length > 0
      ? ` AND ${mutedWordsClauses.join(' AND ')}`
      : '';
  return `SELECT (
  SELECT COUNT(*)
  FROM posts p
  WHERE p.author_id = ?${ownPostsVisibilityClause}${mutedWordsClause}
) + (
  SELECT COUNT(*)
  FROM post_reposts pr
  JOIN posts p ON p.id = pr.post_id
  WHERE pr.user_id = ? AND p.author_id != ? AND p.visibility IN ('public', 'unlisted')${mutedWordsClause}
) AS total`;
}

function computeProfilePostsBranchLimit(offset: number, limit: number): number {
  return Math.max((offset + limit) * 2 + 10, 60);
}

function buildViewerPostVisibilityCondition(viewerId: string | null): {
  clause: string;
  params: string[];
} {
  if (!viewerId) {
    return {
      clause: "p.visibility IN ('public', 'unlisted')",
      params: [],
    };
  }
  return {
    clause: `(p.visibility IN ('public', 'unlisted') OR p.author_id = ? OR EXISTS (SELECT 1 FROM user_follows uf_vis WHERE uf_vis.follower_id = ? AND uf_vis.following_id = p.author_id) OR EXISTS (SELECT 1 FROM post_mentions pm_vis WHERE pm_vis.post_id = p.id AND pm_vis.mentioned_user_id = ?))`,
    params: [viewerId, viewerId, viewerId],
  };
}

const POST_HAS_MEDIA_CONDITION =
  "(COALESCE(p.image_url, '') != '' OR COALESCE(p.images_json, '') NOT IN ('', '[]'))";

const PROFILE_POSTS_EVENTS_CTE = buildProfilePostsEventsCte('all');
const PROFILE_POSTS_EVENTS_CTE_PUBLIC_ONLY =
  buildProfilePostsEventsCte('public_only');
const PROFILE_POSTS_EVENTS_CTE_PUBLIC_OR_MENTIONED = buildProfilePostsEventsCte(
  'public_or_mentioned',
);

const PROFILE_POSTS_BOUNDED_EVENTS_CTE =
  buildBoundedProfilePostsEventsCte('all');
const PROFILE_POSTS_BOUNDED_EVENTS_CTE_PUBLIC_ONLY =
  buildBoundedProfilePostsEventsCte('public_only');
const PROFILE_POSTS_BOUNDED_EVENTS_CTE_PUBLIC_OR_MENTIONED =
  buildBoundedProfilePostsEventsCte('public_or_mentioned');

const PROFILE_POSTS_WITH_REPOSTS_COUNT = buildProfilePostsCountQuery('all');
const PROFILE_POSTS_WITH_REPOSTS_COUNT_PUBLIC_ONLY =
  buildProfilePostsCountQuery('public_only');
const PROFILE_POSTS_WITH_REPOSTS_COUNT_PUBLIC_OR_MENTIONED =
  buildProfilePostsCountQuery('public_or_mentioned');

const PROFILE_POSTS_WITH_REPOSTS_EXTRA_SELECT = [
  'de.is_pinned AS is_pinned,',
  'de.pin_order AS pin_order,',
  'de.repost_user_id AS reposted_by_id,',
  'ru.nickname AS reposted_by_nickname,',
  'ru.avatar_seed AS reposted_by_avatar_seed,',
  "COALESCE(rup.avatar_url, '') AS reposted_by_avatar_url,",
  'CASE WHEN de.repost_user_id IS NOT NULL THEN de.event_at ELSE NULL END AS reposted_at',
].join('\n       ');

const PROFILE_POSTS_WITH_REPOSTS_BOUNDED_EXTRA_SELECT = [
  `${PROFILE_POSTS_WITH_REPOSTS_EXTRA_SELECT},`,
  'bc.posts_branch_count AS posts_branch_count,',
  'bc.reposts_branch_count AS reposts_branch_count',
].join('\n       ');

const PROFILE_POSTS_WITH_REPOSTS_EXTRA_JOIN = [
  'LEFT JOIN users ru ON ru.id = de.repost_user_id',
  'LEFT JOIN user_profiles rup ON rup.user_id = ru.id',
].join('\n');

const PROFILE_POSTS_WITH_REPOSTS_BOUNDED_EXTRA_JOIN = [
  PROFILE_POSTS_WITH_REPOSTS_EXTRA_JOIN,
  'CROSS JOIN branch_counts bc',
].join('\n');

function buildAuthAnonPostSelectQueries(
  options: Omit<BuildPostSelectQueryOptions, 'includeViewerState'>,
  ctePrefix?: string,
): { auth: string; anon: string } {
  const build = (includeViewerState: boolean): string => {
    const query = buildPostSelectQuery({ ...options, includeViewerState });
    return ctePrefix ? `${ctePrefix}\n${query}` : query;
  };
  return {
    auth: build(true),
    anon: build(false),
  };
}

const PROFILE_POSTS_WITH_REPOSTS_LIST_OPTIONS: Omit<
  BuildPostSelectQueryOptions,
  'includeViewerState'
> = {
  fromClause: 'FROM deduped_events de JOIN posts p ON p.id = de.post_id',
  contentMode: 'list',
  extraSelectSql: PROFILE_POSTS_WITH_REPOSTS_EXTRA_SELECT,
  extraJoinSql: PROFILE_POSTS_WITH_REPOSTS_EXTRA_JOIN,
  orderByClause:
    'ORDER BY de.is_pinned DESC, de.pin_order ASC, de.event_at DESC, p.id DESC',
  limitClause: 'LIMIT ? OFFSET ?',
};

const PROFILE_POSTS_WITH_REPOSTS_BOUNDED_LIST_OPTIONS: Omit<
  BuildPostSelectQueryOptions,
  'includeViewerState'
> = {
  ...PROFILE_POSTS_WITH_REPOSTS_LIST_OPTIONS,
  extraSelectSql: PROFILE_POSTS_WITH_REPOSTS_BOUNDED_EXTRA_SELECT,
  extraJoinSql: PROFILE_POSTS_WITH_REPOSTS_BOUNDED_EXTRA_JOIN,
};

const { auth: PROFILE_POSTS_WITH_REPOSTS_LIST_AUTH } =
  buildAuthAnonPostSelectQueries(
    PROFILE_POSTS_WITH_REPOSTS_LIST_OPTIONS,
    PROFILE_POSTS_EVENTS_CTE,
  );

const { anon: PROFILE_POSTS_WITH_REPOSTS_LIST_ANON } =
  buildAuthAnonPostSelectQueries(
    PROFILE_POSTS_WITH_REPOSTS_LIST_OPTIONS,
    PROFILE_POSTS_EVENTS_CTE_PUBLIC_ONLY,
  );

const { auth: PROFILE_POSTS_WITH_REPOSTS_LIST_AUTH_PUBLIC_OR_MENTIONED } =
  buildAuthAnonPostSelectQueries(
    PROFILE_POSTS_WITH_REPOSTS_LIST_OPTIONS,
    PROFILE_POSTS_EVENTS_CTE_PUBLIC_OR_MENTIONED,
  );

const { auth: PROFILE_POSTS_WITH_REPOSTS_BOUNDED_LIST_AUTH } =
  buildAuthAnonPostSelectQueries(
    PROFILE_POSTS_WITH_REPOSTS_BOUNDED_LIST_OPTIONS,
    PROFILE_POSTS_BOUNDED_EVENTS_CTE,
  );

const { anon: PROFILE_POSTS_WITH_REPOSTS_BOUNDED_LIST_ANON } =
  buildAuthAnonPostSelectQueries(
    PROFILE_POSTS_WITH_REPOSTS_BOUNDED_LIST_OPTIONS,
    PROFILE_POSTS_BOUNDED_EVENTS_CTE_PUBLIC_ONLY,
  );

const {
  auth: PROFILE_POSTS_WITH_REPOSTS_BOUNDED_LIST_AUTH_PUBLIC_OR_MENTIONED,
} = buildAuthAnonPostSelectQueries(
  PROFILE_POSTS_WITH_REPOSTS_BOUNDED_LIST_OPTIONS,
  PROFILE_POSTS_BOUNDED_EVENTS_CTE_PUBLIC_OR_MENTIONED,
);

interface UserProfileRow {
  id: string;
  email: string;
  nickname: string;
  avatar_seed: string;
  avatar_url: string;
  bio: string;
  banner_url: string;
  links_json: string;
  dm_policy: string | null;
  pinned_post_id: string | null;
  pinned_post_visibility?: string | null;
  is_bot?: number;
  is_private: number;
  hide_collections?: number;
  noindex?: number;
  hide_from_logged_out?: number;
  post_subscription_policy?: string | null;
  is_official: number;
  official_badge: string;
  official_handle: string;
  created_at: string;
}

interface MentionCandidateRow {
  id: string;
  nickname: string;
  avatar_seed: string;
  avatar_url: string;
  bio: string;
  is_official: number;
  official_badge: string;
  official_handle: string;
}

interface OfficialMentionCandidateRow extends MentionCandidateRow {
  is_feedback_account: number;
  match_rank: number;
  followers_count: number;
  created_at: string;
}

export const MENTION_CANDIDATE_QUERIES = {
  officialAll: `SELECT u.id, u.nickname, u.avatar_seed,
       COALESCE(up.avatar_url, '') AS avatar_url,
       COALESCE(up.bio, '') AS bio,
       1 AS is_official,
       COALESCE(oa.badge_label, '') AS official_badge,
       COALESCE(oa.handle, '') AS official_handle,
       oa.is_feedback_account,
       0 AS match_rank,
       u.followers_count,
       u.created_at
FROM official_accounts oa
CROSS JOIN users u ON u.id = oa.user_id
LEFT JOIN user_profiles up ON up.user_id = u.id
ORDER BY oa.is_feedback_account DESC, u.followers_count DESC, u.created_at DESC
LIMIT ?`,
  officialMatch: `SELECT u.id, u.nickname, u.avatar_seed,
       COALESCE(up.avatar_url, '') AS avatar_url,
       COALESCE(up.bio, '') AS bio,
       1 AS is_official,
       COALESCE(oa.badge_label, '') AS official_badge,
       COALESCE(oa.handle, '') AS official_handle,
       oa.is_feedback_account,
       CASE WHEN (u.nickname_lower >= ? AND u.nickname_lower < ?)
              OR (LOWER(oa.handle) >= ? AND LOWER(oa.handle) < ?)
            THEN 0 ELSE 1 END AS match_rank,
       u.followers_count,
       u.created_at
FROM official_accounts oa
CROSS JOIN users u ON u.id = oa.user_id
LEFT JOIN user_profiles up ON up.user_id = u.id
WHERE u.nickname_lower LIKE ? ESCAPE '\\'
   OR LOWER(oa.handle) LIKE ? ESCAPE '\\'
   OR LOWER(oa.badge_label) LIKE ? ESCAPE '\\'
   OR LOWER(oa.description) LIKE ? ESCAPE '\\'
ORDER BY oa.is_feedback_account DESC,
         match_rank ASC,
         u.followers_count DESC,
         u.created_at DESC
LIMIT ?`,
  emptyTopUsers: `SELECT u.id, u.nickname, u.avatar_seed,
       COALESCE(up.avatar_url, '') AS avatar_url,
       COALESCE(up.bio, '') AS bio,
       0 AS is_official,
       '' AS official_badge,
       '' AS official_handle
FROM users u
LEFT JOIN official_accounts oa ON oa.user_id = u.id
LEFT JOIN user_profiles up ON up.user_id = u.id
WHERE oa.user_id IS NULL
ORDER BY u.followers_count DESC, u.created_at DESC
LIMIT ?`,
  prefixUsers: `SELECT u.id, u.nickname, u.avatar_seed,
       COALESCE(up.avatar_url, '') AS avatar_url,
       COALESCE(up.bio, '') AS bio,
       0 AS is_official,
       '' AS official_badge,
       '' AS official_handle
FROM users u
LEFT JOIN official_accounts oa ON oa.user_id = u.id
LEFT JOIN user_profiles up ON up.user_id = u.id
WHERE u.nickname_lower >= ?
  AND u.nickname_lower < ?
  AND oa.user_id IS NULL
ORDER BY u.followers_count DESC, u.created_at DESC
LIMIT ?`,
  infixUsers: `SELECT u.id, u.nickname, u.avatar_seed,
       COALESCE(up.avatar_url, '') AS avatar_url,
       COALESCE(up.bio, '') AS bio,
       0 AS is_official,
       '' AS official_badge,
       '' AS official_handle
FROM users u
LEFT JOIN official_accounts oa ON oa.user_id = u.id
LEFT JOIN user_profiles up ON up.user_id = u.id
WHERE oa.user_id IS NULL
  AND u.nickname_lower LIKE ? ESCAPE '\\'
  AND (u.nickname_lower < ? OR u.nickname_lower >= ?)
ORDER BY u.followers_count DESC, u.created_at DESC
LIMIT ?`,
} as const;

const UNICODE_PREFIX_UPPER_SUFFIX = '\u{10FFFF}';

function demoteSelf(
  rows: MentionCandidateRow[],
  viewerId: string,
): MentionCandidateRow[] {
  if (!viewerId) return rows;
  const nonSelf: MentionCandidateRow[] = [];
  const self: MentionCandidateRow[] = [];
  for (const row of rows) {
    if (row.id === viewerId) {
      self.push(row);
    } else {
      nonSelf.push(row);
    }
  }
  return self.length > 0 ? [...nonSelf, ...self] : rows;
}

function sortOfficialCandidates(
  rows: OfficialMentionCandidateRow[],
  viewerId: string,
): OfficialMentionCandidateRow[] {
  if (!viewerId || rows.length <= 1) return rows;
  return [...rows].sort((a, b) => {
    const fbDiff =
      Number(b.is_feedback_account ?? 0) - Number(a.is_feedback_account ?? 0);
    if (fbDiff !== 0) return fbDiff;
    const rankDiff = Number(a.match_rank ?? 0) - Number(b.match_rank ?? 0);
    if (rankDiff !== 0) return rankDiff;
    const selfDiff = (a.id === viewerId ? 1 : 0) - (b.id === viewerId ? 1 : 0);
    if (selfDiff !== 0) return selfDiff;
    const followersDiff =
      Number(b.followers_count ?? 0) - Number(a.followers_count ?? 0);
    if (followersDiff !== 0) return followersDiff;
    return b.created_at.localeCompare(a.created_at);
  });
}

interface UserPaginationQueryOptions {
  defaultLimit: number;
  maxLimit: number;
  rejectEmptyString: boolean;
  errorMessage: string;
}

type UserPaginationQueryResult =
  { ok: true; limit: number; offset: number } | { ok: false; error: string };

function parseUserPaginationQuery(
  limitRaw: string | undefined,
  offsetRaw: string | undefined,
  options: UserPaginationQueryOptions,
): UserPaginationQueryResult {
  const limit =
    limitRaw !== undefined ? Number(limitRaw) : options.defaultLimit;
  const offset = offsetRaw !== undefined ? Number(offsetRaw) : 0;

  if (
    (options.rejectEmptyString && (limitRaw === '' || offsetRaw === '')) ||
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > options.maxLimit ||
    !Number.isInteger(offset) ||
    offset < 0
  ) {
    return { ok: false, error: options.errorMessage };
  }

  return { ok: true, limit, offset };
}

interface BasicAccountSummaryRow {
  id: string;
  nickname: string;
  avatar_seed: string;
  avatar_url: string;
  bio: string;
  is_bot?: number;
  is_official: number;
  official_badge: string;
}

function serializeBasicAccountSummary(row: BasicAccountSummaryRow) {
  const isOfficial = Boolean(row.is_official);
  return {
    id: row.id,
    nickname: row.nickname,
    avatarSeed: row.avatar_seed,
    avatarUrl: row.avatar_url ?? '',
    bio: row.bio ?? '',
    ...(row.is_bot ? { isBot: true } : {}),
    isOfficial,
    ...(isOfficial ? { officialBadge: row.official_badge || '官方' } : {}),
  };
}

interface FollowUserRow extends BasicAccountSummaryRow {
  is_private: number;
  is_following: number;
  follows_you: number;
  has_requested_follow: number;
  followed_at: string;
}

function serializeFollowUserRow(row: FollowUserRow) {
  const isFollowing = Boolean(row.is_following);
  return {
    ...serializeBasicAccountSummary(row),
    isPrivate: Boolean(row.is_private),
    isFollowing,
    followsYou: Boolean(row.follows_you),
    hasRequestedFollow: !isFollowing && Boolean(row.has_requested_follow),
    followedAt: row.followed_at,
  };
}

interface RunFollowListBatchQueryOptions {
  db: D1Database;
  targetId: string;
  viewerId: string;
  requireActiveTarget: boolean;
  countStmt: D1PreparedStatement;
  listStmt: D1PreparedStatement;
}

type FollowListBatchQueryResult =
  | { kind: 'not_found' }
  | { kind: 'blocked' }
  | { kind: 'hidden' }
  | { kind: 'logged_out_restricted' }
  | {
      kind: 'ok';
      users: ReturnType<typeof serializeFollowUserRow>[];
      total: number;
    };

async function runFollowListBatchQuery(
  options: RunFollowListBatchQueryOptions,
): Promise<FollowListBatchQueryResult> {
  const { db, targetId, viewerId, requireActiveTarget, countStmt, listStmt } =
    options;
  const targetUserSql = requireActiveTarget
    ? "SELECT id, COALESCE(hide_collections, 0) AS hide_collections, COALESCE(hide_from_logged_out, 0) AS hide_from_logged_out FROM users WHERE id = ? AND status = 'active' LIMIT 1"
    : 'SELECT id, COALESCE(hide_collections, 0) AS hide_collections, COALESCE(hide_from_logged_out, 0) AS hide_from_logged_out FROM users WHERE id = ? LIMIT 1';

  const [targetUserRes, blockRes, countRes, listRes] = await db.batch([
    db.prepare(targetUserSql).bind(targetId),
    db
      .prepare(
        `SELECT 1 AS ok FROM user_blocks
         WHERE ? != ''
           AND (
             (blocker_id = ? AND blocked_id = ?)
             OR (blocker_id = ? AND blocked_id = ?)
           )
         LIMIT 1`,
      )
      .bind(viewerId, viewerId, targetId, targetId, viewerId),
    countStmt,
    listStmt,
  ]);

  const targetUser =
    (targetUserRes.results?.[0] as
      | {
          id: string;
          hide_collections?: number | null;
          hide_from_logged_out?: number | null;
        }
      | undefined) ?? null;
  if (!targetUser) {
    return { kind: 'not_found' };
  }

  if (!viewerId && targetUser.hide_from_logged_out) {
    return { kind: 'logged_out_restricted' };
  }

  const isBlocked = Boolean(
    (blockRes.results?.[0] as { ok: number } | undefined)?.ok,
  );
  if (isBlocked) {
    return { kind: 'blocked' };
  }

  if (targetUser.hide_collections && viewerId !== targetId) {
    return { kind: 'hidden' };
  }

  const countRow =
    (countRes.results?.[0] as { total: number } | undefined) ?? null;
  const rows = (listRes.results ?? []) as FollowUserRow[];

  return {
    kind: 'ok',
    users: rows.map(serializeFollowUserRow),
    total: Number(countRow?.total ?? 0),
  };
}

type PostMutedWordsFilter = ReturnType<typeof buildPostMutedWordsFilter>;

type ProfileActivitySearchParseResult =
  | {
      ok: true;
      parsedSearch: ParsedPostSearchQuery;
      hasFilters: boolean;
      mutedWords: PostMutedWordsFilter | null;
    }
  | { ok: false; error: string };

function parseProfileActivitySearch(options: {
  qRaw: string | undefined;
  tagRaw: string | undefined;
  hasRaw?: string | undefined;
  excludeRaw?: string | undefined;
  mentionsRaw?: string | undefined;
  domainRaw?: string | undefined;
  viewerHasActiveMutedWords: boolean;
  viewerId: string | null;
  nowIso: string;
}): ProfileActivitySearchParseResult {
  const qRaw = (options.qRaw || '').trim();
  const tagRaw = (options.tagRaw || '').trim();
  const hasRaw = (options.hasRaw || '').trim();
  const excludeRaw = (options.excludeRaw || '').trim();
  const mentionsRaw = (options.mentionsRaw || '').trim();
  const domainRaw = (options.domainRaw || '').trim();
  const parsedSearch = parsePostSearchQuery({
    q: qRaw,
    tag: tagRaw,
    has: hasRaw,
    exclude: excludeRaw,
    mentions: mentionsRaw,
    domain: domainRaw,
  });
  if (!parsedSearch.ok) {
    return { ok: false, error: parsedSearch.error };
  }

  // Scope strictly to the target profile user: ignore any cross-author `from:` / `-from:`
  // or `in:bookmarks` operators that would attempt to widen or alter author scope.
  const profileParsedSearch: ParsedPostSearchQuery = {
    ...parsedSearch,
    authors: [],
    excludeAuthors: [],
    requireCurrentUser: false,
    excludeCurrentUser: false,
    inBookmarks: false,
  };
  const hasFilters = Boolean(
    profileParsedSearch.explicitTag ||
      profileParsedSearch.keywords.length > 0 ||
      profileParsedSearch.excludeKeywords.length > 0 ||
      profileParsedSearch.inlineTags.length > 0 ||
      profileParsedSearch.excludeTags.length > 0 ||
      profileParsedSearch.sinceIso !== null ||
      profileParsedSearch.untilIso !== null ||
      profileParsedSearch.languages.length > 0 ||
      profileParsedSearch.hasTypes.length > 0 ||
      profileParsedSearch.excludeHasTypes.length > 0 ||
      profileParsedSearch.mentions.length > 0 ||
      profileParsedSearch.excludeMentions.length > 0 ||
      profileParsedSearch.requireMentionCurrentUser ||
      profileParsedSearch.excludeMentionCurrentUser ||
      profileParsedSearch.domains.length > 0 ||
      profileParsedSearch.excludeDomains.length > 0,
  );
  const mutedWords =
    options.viewerHasActiveMutedWords && options.viewerId
      ? buildPostMutedWordsFilter(
          'p',
          options.viewerId,
          options.nowIso,
          'profile',
        )
      : null;

  return {
    ok: true,
    parsedSearch: profileParsedSearch,
    hasFilters,
    mutedWords,
  };
}

function appendProfileActivitySearchFilters(
  conditions: string[],
  filterParams: (string | number)[],
  search: {
    parsedSearch: ParsedPostSearchQuery;
    hasFilters: boolean;
    mutedWords: PostMutedWordsFilter | null;
  },
  options?: {
    resolvedUsers?: ResolvedPostSearchUserFilters | null;
    currentUserId?: string | null;
  },
): void {
  if (search.hasFilters) {
    appendPostSearchConditions(conditions, filterParams, {
      parsedSearch: search.parsedSearch,
      resolvedAuthorIds: null,
      resolvedMentionUserGroups:
        options?.resolvedUsers?.resolvedMentionUserGroups ?? null,
      resolvedExcludeMentionUserIds:
        options?.resolvedUsers?.resolvedExcludeMentionUserIds ?? null,
      currentUserId: options?.currentUserId ?? null,
      explicitTagMode: 'exists',
    });
  }
  if (search.mutedWords) {
    conditions.push(...search.mutedWords.clauses);
    filterParams.push(...search.mutedWords.params);
  }
}

interface UserHoverCardRow {
  id: string;
  nickname: string;
  avatar_seed: string;
  avatar_url: string;
  bio: string;
  is_bot?: number;
  is_private: number;
  hide_collections?: number;
  hide_from_logged_out?: number;
  is_official: number;
  official_badge: string;
  official_handle: string;
  following_count: number;
  followers_count: number;
}

interface ViewerRelationRow {
  is_following: number;
  hide_reposts?: number;
  notify_on_post?: number;
  has_requested_follow: number;
  follows_you: number;
  is_directly_blocked_by_me: number;
  is_blocked_by_mod_list: number;
  has_blocked_me: number;
  is_directly_muted_by_me?: number;
  is_muted_by_mod_list?: number;
  mute_notifications?: number | null;
  mute_expires_at?: string | null;
  private_note?: string | null;
}

interface ModerationListRelationSourceRow {
  id: string;
  name: string;
  action_mode: string;
}

const MAX_USER_PRIVATE_NOTE_LENGTH = 500;

interface KnownFollowerPreviewRow {
  id: string;
  nickname: string;
  avatar_seed: string;
  avatar_url: string;
  is_official: number;
  official_badge: string;
  total_count: number;
}

const KNOWN_FOLLOWERS_FROM_CLAUSE = `FROM user_follows uf_me
JOIN user_follows uf_target ON uf_target.follower_id = uf_me.following_id
CROSS JOIN users u ON u.id = uf_me.following_id`;

const KNOWN_FOLLOWERS_WHERE_CLAUSE = `WHERE uf_me.follower_id = ?
  AND uf_target.following_id = ?
  AND u.status = 'active'
  AND NOT EXISTS (
    SELECT 1 FROM user_blocks ub
    WHERE ub.blocker_id = ? AND ub.blocked_id = u.id
  )
  AND NOT EXISTS (
    SELECT 1 FROM user_blocks ub
    WHERE ub.blocker_id = u.id AND ub.blocked_id = ?
  )
  AND NOT EXISTS (
    SELECT 1 FROM user_blocks ub
    WHERE ub.blocker_id = ? AND ub.blocked_id = u.id
  )
  AND NOT EXISTS (
    SELECT 1 FROM user_blocks ub
    WHERE ub.blocker_id = u.id AND ub.blocked_id = ?
  )`;

function buildKnownFollowersFilterParams(
  viewerId: string,
  targetId: string,
): [string, string, string, string, string, string] {
  return [viewerId, targetId, viewerId, viewerId, targetId, targetId];
}

export const KNOWN_FOLLOWERS_PREVIEW_QUERY = `SELECT u.id, u.nickname, u.avatar_seed,
       COALESCE(up.avatar_url, '') AS avatar_url,
       CASE WHEN oa.user_id IS NOT NULL THEN 1 ELSE 0 END AS is_official,
       COALESCE(oa.badge_label, '') AS official_badge,
       COUNT(*) OVER() AS total_count
${KNOWN_FOLLOWERS_FROM_CLAUSE}
LEFT JOIN user_profiles up ON up.user_id = u.id
LEFT JOIN official_accounts oa ON oa.user_id = u.id
${KNOWN_FOLLOWERS_WHERE_CLAUSE}
ORDER BY uf_target.created_at DESC, u.id ASC
LIMIT 3`;

function buildUserPostsCountStatement(
  db: D1Database,
  targetId: string,
  viewerId: string | null,
  isSelf: boolean,
): D1PreparedStatement {
  if (isSelf) {
    return db
      .prepare(
        `SELECT COUNT(*) AS cnt FROM (
           SELECT id AS post_id FROM posts WHERE author_id = ?
           UNION
           SELECT pr.post_id AS post_id
           FROM post_reposts pr
           JOIN posts p ON p.id = pr.post_id
           WHERE pr.user_id = ? AND p.visibility IN ('public', 'unlisted')
         )`,
      )
      .bind(targetId, targetId);
  }
  if (viewerId) {
    return db
      .prepare(
        `SELECT COUNT(*) AS cnt FROM (
           SELECT id AS post_id FROM posts p
           WHERE p.author_id = ?
             AND (
               p.visibility IN ('public', 'unlisted')
               OR EXISTS (
                 SELECT 1 FROM user_follows uf_vis
                 WHERE uf_vis.follower_id = ? AND uf_vis.following_id = p.author_id
               )
               OR EXISTS (
                 SELECT 1 FROM post_mentions pm_vis
                 WHERE pm_vis.post_id = p.id AND pm_vis.mentioned_user_id = ?
               )
             )
           UNION
           SELECT pr.post_id AS post_id
           FROM post_reposts pr
           JOIN posts p ON p.id = pr.post_id
           WHERE pr.user_id = ? AND p.visibility IN ('public', 'unlisted')
         )`,
      )
      .bind(targetId, viewerId, viewerId, targetId);
  }
  return db
    .prepare(
      `SELECT COUNT(*) AS cnt FROM (
         SELECT id AS post_id FROM posts WHERE author_id = ? AND visibility IN ('public', 'unlisted')
         UNION
         SELECT pr.post_id AS post_id
         FROM post_reposts pr
         JOIN posts p ON p.id = pr.post_id
         WHERE pr.user_id = ? AND p.visibility IN ('public', 'unlisted')
       )`,
    )
    .bind(targetId, targetId);
}

export function buildViewerRelationSql(includeMute: boolean): string {
  const notOfficialMember = buildNotOfficialUserSql('mlm.member_user_id');
  const muteSelectClause = includeMute
    ? `
       CASE WHEN um.muted_id IS NOT NULL THEN 1 ELSE 0 END AS is_directly_muted_by_me,
       EXISTS(
         SELECT 1
         FROM moderation_list_subscriptions mls
         JOIN moderation_list_members mlm ON mlm.list_id = mls.list_id
         WHERE mls.subscriber_id = ?
           AND mls.action_mode = 'mute'
           AND mlm.member_user_id = ?
       ) AS is_muted_by_mod_list,
       um.mute_notifications AS mute_notifications,
       um.expires_at AS mute_expires_at,`
    : '';
  const muteJoinClause = includeMute
    ? `
     LEFT JOIN user_mutes um
       ON um.muter_id = ?
      AND um.muted_id = ?
      AND (um.expires_at IS NULL OR um.expires_at > ?)`
    : '';

  return `SELECT
       CASE WHEN uf_rel.following_id IS NOT NULL THEN 1 ELSE 0 END AS is_following,
       COALESCE(uf_rel.hide_reposts, 0) AS hide_reposts,
       COALESCE(uf_rel.notify_on_post, 0) AS notify_on_post,
       EXISTS(SELECT 1 FROM follow_requests WHERE requester_id = ? AND target_id = ?) AS has_requested_follow,
       EXISTS(SELECT 1 FROM user_follows WHERE follower_id = ? AND following_id = ?) AS follows_you,
       EXISTS(SELECT 1 FROM user_blocks WHERE blocker_id = ? AND blocked_id = ?) AS is_directly_blocked_by_me,
       EXISTS(
         SELECT 1
         FROM moderation_list_subscriptions mls
         JOIN moderation_list_members mlm ON mlm.list_id = mls.list_id
         WHERE mls.subscriber_id = ?
           AND mls.action_mode = 'block'
           AND mlm.member_user_id = ?
           AND ${notOfficialMember}
       ) AS is_blocked_by_mod_list,
       CASE
         WHEN EXISTS(SELECT 1 FROM user_blocks WHERE blocker_id = ? AND blocked_id = ?)
           OR EXISTS(
             SELECT 1
             FROM moderation_list_subscriptions mls
             JOIN moderation_list_members mlm ON mlm.list_id = mls.list_id
             WHERE mls.subscriber_id = ?
               AND mls.action_mode = 'block'
               AND mlm.member_user_id = ?
               AND ${notOfficialMember}
           )
         THEN 1 ELSE 0
       END AS has_blocked_me,${muteSelectClause}
       (SELECT note FROM user_private_notes WHERE author_id = ? AND target_user_id = ? LIMIT 1) AS private_note
     FROM (SELECT 1) AS _rel
     LEFT JOIN user_follows uf_rel
       ON uf_rel.follower_id = ?
      AND uf_rel.following_id = ?${muteJoinClause}
     LIMIT 1`;
}

function buildViewerRelationStatement(
  db: D1Database,
  viewerId: string,
  targetId: string,
  options: { includeMute: boolean; nowIso?: string },
): D1PreparedStatement {
  const baseRelationParams: string[] = [
    viewerId,
    targetId,
    targetId,
    viewerId,
    viewerId,
    targetId,
    viewerId,
    targetId,
    targetId,
    viewerId,
    targetId,
    viewerId,
  ];
  const trailingRelationParams: string[] = [
    viewerId,
    targetId,
    viewerId,
    targetId,
  ];
  const params = options.includeMute
    ? [
        ...baseRelationParams,
        viewerId,
        targetId,
        ...trailingRelationParams,
        viewerId,
        targetId,
        options.nowIso ?? new Date().toISOString(),
      ]
    : [...baseRelationParams, ...trailingRelationParams];

  return db
    .prepare(buildViewerRelationSql(options.includeMute))
    .bind(...params);
}

function deriveViewerProfileRelation(
  relationRow: ViewerRelationRow | undefined,
  options: {
    isSelf: boolean;
    maskFollowingWhenBlocked: boolean;
  },
) {
  const { isSelf, maskFollowingWhenBlocked } = options;
  const isDirectlyBlockedByMe = Boolean(relationRow?.is_directly_blocked_by_me);
  const isBlockedByModList = Boolean(relationRow?.is_blocked_by_mod_list);
  const isBlockedByMe = isDirectlyBlockedByMe || isBlockedByModList;
  const hasBlockedMe = Boolean(relationRow?.has_blocked_me);
  const hasBlock = isBlockedByMe || hasBlockedMe;
  const rawIsFollowing = Boolean(relationRow?.is_following);
  const isFollowing = maskFollowingWhenBlocked
    ? !hasBlock && rawIsFollowing
    : rawIsFollowing;
  const followsYou = !isSelf && !hasBlock && Boolean(relationRow?.follows_you);
  const isMutualFollow = !isSelf && !hasBlock && isFollowing && followsYou;
  const hasRequestedFollow =
    !isSelf && !hasBlock && Boolean(relationRow?.has_requested_follow);

  return {
    isDirectlyBlockedByMe,
    isBlockedByModList,
    isBlockedByMe,
    hasBlockedMe,
    hasBlock,
    isFollowing,
    followsYou,
    isMutualFollow,
    hasRequestedFollow,
  };
}

function buildKnownFollowersPreviewStatement(
  db: D1Database,
  viewerId: string,
  targetId: string,
): D1PreparedStatement {
  return db
    .prepare(KNOWN_FOLLOWERS_PREVIEW_QUERY)
    .bind(...buildKnownFollowersFilterParams(viewerId, targetId));
}

function buildKnownFollowersCountStatement(
  db: D1Database,
  viewerId: string,
  targetId: string,
): D1PreparedStatement {
  return db
    .prepare(
      `SELECT COUNT(*) AS total
       ${KNOWN_FOLLOWERS_FROM_CLAUSE}
       ${KNOWN_FOLLOWERS_WHERE_CLAUSE}`,
    )
    .bind(...buildKnownFollowersFilterParams(viewerId, targetId));
}

function buildKnownFollowersListStatement(
  db: D1Database,
  viewerId: string,
  targetId: string,
  limit: number,
  offset: number,
): D1PreparedStatement {
  return db
    .prepare(
      `SELECT u.id, u.nickname, u.avatar_seed,
              COALESCE(up.avatar_url, '') AS avatar_url,
              COALESCE(up.bio, '') AS bio,
              COALESCE(u.is_bot, 0) AS is_bot,
              CASE WHEN oa.user_id IS NOT NULL THEN 1 ELSE 0 END AS is_official,
              COALESCE(oa.badge_label, '') AS official_badge,
              COALESCE(u.is_private, 0) AS is_private,
              uf_target.created_at AS followed_at,
              1 AS is_following,
              CASE WHEN EXISTS (
                SELECT 1 FROM user_follows f3 WHERE f3.follower_id = u.id AND f3.following_id = ?
              ) THEN 1 ELSE 0 END AS follows_you,
              CASE WHEN EXISTS (
                SELECT 1 FROM follow_requests fr WHERE fr.requester_id = ? AND fr.target_id = u.id
              ) THEN 1 ELSE 0 END AS has_requested_follow
       ${KNOWN_FOLLOWERS_FROM_CLAUSE}
       LEFT JOIN user_profiles up ON up.user_id = u.id
       LEFT JOIN official_accounts oa ON oa.user_id = u.id
       ${KNOWN_FOLLOWERS_WHERE_CLAUSE}
       ORDER BY uf_target.created_at DESC, u.id ASC
       LIMIT ? OFFSET ?`,
    )
    .bind(
      viewerId,
      viewerId,
      ...buildKnownFollowersFilterParams(viewerId, targetId),
      limit,
      offset,
    );
}

function mapKnownFollowersSummary(
  rows: KnownFollowerPreviewRow[],
  enabled: boolean,
) {
  if (!enabled) {
    return {
      knownFollowersCount: 0,
      knownFollowers: [] as Array<{
        id: string;
        nickname: string;
        avatarSeed: string;
        avatarUrl: string;
        isOfficial: boolean;
        officialBadge?: string;
      }>,
    };
  }
  const knownFollowersCount = Number(rows[0]?.total_count ?? 0);
  const knownFollowers = rows.map((kf) => {
    const kfOfficial = Boolean(kf.is_official);
    return {
      id: kf.id,
      nickname: kf.nickname,
      avatarSeed: kf.avatar_seed,
      avatarUrl: kf.avatar_url ?? '',
      isOfficial: kfOfficial,
      ...(kfOfficial ? { officialBadge: kf.official_badge || '官方' } : {}),
    };
  });
  return { knownFollowersCount, knownFollowers };
}

interface CommentActivityRow {
  id: string;
  post_id: string;
  post_content: string;
  post_content_warning?: string | null;
  post_self_labels_json?: string | null;
  post_is_sensitive?: number | boolean | null;
  content: string;
  created_at: string;
  author_id: string;
  author_nickname: string;
  author_avatar_seed: string;
  author_avatar_url: string;
}

interface ReplyActivityRow {
  id: string;
  comment_id: string;
  post_id: string;
  post_content: string;
  post_content_warning?: string | null;
  post_self_labels_json?: string | null;
  post_is_sensitive?: number | boolean | null;
  parent_comment_content: string;
  content: string;
  created_at: string;
  author_id: string;
  author_nickname: string;
  author_avatar_seed: string;
  author_avatar_url: string;
  reply_to_user_id: string | null;
  reply_to_nickname: string | null;
}

export const userRoutes = new Hono<AppEnv>();

userRoutes.get('/mention-candidates', async (c) => {
  const q = (c.req.query('q') || '').trim().slice(0, 30);
  const limitRaw = c.req.query('limit');
  const limit = limitRaw !== undefined ? Number(limitRaw) : 8;

  if (limitRaw === '' || !Number.isInteger(limit) || limit < 1 || limit > 20) {
    return c.json({ error: 'limit 参数需为 1 到 20 的整数' }, 400);
  }

  const sessionPromise = getSessionUser(c);
  const fetchLimit = limit + 1;

  let candidates: MentionCandidateRow[];

  if (!q) {
    const [sessionUser, batchResults] = await Promise.all([
      sessionPromise,
      c.env.DB.batch([
        c.env.DB.prepare(MENTION_CANDIDATE_QUERIES.officialAll).bind(limit),
        c.env.DB.prepare(MENTION_CANDIDATE_QUERIES.emptyTopUsers).bind(
          fetchLimit,
        ),
      ]),
    ]);

    const viewerId = sessionUser?.id ?? '';
    const officialRows = sortOfficialCandidates(
      (batchResults[0]?.results ?? []) as OfficialMentionCandidateRow[],
      viewerId,
    );
    const topUsers = demoteSelf(
      (batchResults[1]?.results ?? []) as MentionCandidateRow[],
      viewerId,
    );
    candidates = [...officialRows, ...topUsers].slice(0, limit);
  } else {
    const qLower = q.toLowerCase();
    const prefixUpper = `${qLower}${UNICODE_PREFIX_UPPER_SUFFIX}`;
    const likePattern = `%${escapeSqlLike(qLower)}%`;

    const [sessionUser, batchResults] = await Promise.all([
      sessionPromise,
      c.env.DB.batch([
        c.env.DB.prepare(MENTION_CANDIDATE_QUERIES.officialMatch).bind(
          qLower,
          prefixUpper,
          qLower,
          prefixUpper,
          likePattern,
          likePattern,
          likePattern,
          likePattern,
          limit,
        ),
        c.env.DB.prepare(MENTION_CANDIDATE_QUERIES.prefixUsers).bind(
          qLower,
          prefixUpper,
          fetchLimit,
        ),
      ]),
    ]);

    const viewerId = sessionUser?.id ?? '';
    const officialRows = sortOfficialCandidates(
      (batchResults[0]?.results ?? []) as OfficialMentionCandidateRow[],
      viewerId,
    );
    const prefixUsers = demoteSelf(
      (batchResults[1]?.results ?? []) as MentionCandidateRow[],
      viewerId,
    );

    candidates = [...officialRows, ...prefixUsers];

    if (candidates.length < limit) {
      const remaining = limit - candidates.length;
      const infixRes = await c.env.DB.prepare(
        MENTION_CANDIDATE_QUERIES.infixUsers,
      )
        .bind(likePattern, qLower, prefixUpper, remaining + 1)
        .all<MentionCandidateRow>();
      const infixUsers = demoteSelf(infixRes.results ?? [], viewerId);
      candidates = [...candidates, ...infixUsers];
    }

    candidates = candidates.slice(0, limit);
  }

  return c.json({
    users: candidates.map((u) => {
      const isOfficial = Boolean(u.is_official);
      return {
        id: u.id,
        nickname: u.nickname,
        ...(u.official_handle ? { handle: u.official_handle } : {}),
        avatarSeed: u.avatar_seed,
        avatarUrl: u.avatar_url ?? '',
        bio: u.bio ?? '',
        isOfficial,
        ...(isOfficial ? { officialBadge: u.official_badge || '官方' } : {}),
      };
    }),
  });
});

userRoutes.get('/me/blocks', async (c) => {
  const sessionUser = await getSessionUser(c);
  if (!sessionUser) {
    return c.json({ error: '请先登录' }, 401);
  }

  const rows = await c.env.DB.prepare(
    `SELECT u.id, u.nickname, u.avatar_seed,
            COALESCE(up.avatar_url, '') AS avatar_url,
            COALESCE(up.bio, '') AS bio,
            ub.created_at AS blocked_at
     FROM user_blocks ub
     JOIN users u ON u.id = ub.blocked_id
     LEFT JOIN user_profiles up ON up.user_id = u.id
     WHERE ub.blocker_id = ?
     ORDER BY ub.created_at DESC
     LIMIT 200`,
  )
    .bind(sessionUser.id)
    .all<{
      id: string;
      nickname: string;
      avatar_seed: string;
      avatar_url: string;
      bio: string;
      blocked_at: string;
    }>();

  return c.json({
    users: (rows.results ?? []).map((r) => ({
      id: r.id,
      nickname: r.nickname,
      avatarSeed: r.avatar_seed,
      avatarUrl: r.avatar_url ?? '',
      bio: r.bio ?? '',
      blockedAt: r.blocked_at,
    })),
  });
});

userRoutes.get('/me/mutes', async (c) => {
  const sessionUser = await getSessionUser(c);
  if (!sessionUser) {
    return c.json({ error: '请先登录' }, 401);
  }

  const nowIso = new Date().toISOString();
  const rows = await c.env.DB.prepare(
    `SELECT u.id, u.nickname, u.avatar_seed,
            COALESCE(up.avatar_url, '') AS avatar_url,
            COALESCE(up.bio, '') AS bio,
            CASE WHEN oa.user_id IS NOT NULL THEN 1 ELSE 0 END AS is_official,
            COALESCE(oa.badge_label, '') AS official_badge,
            um.mute_notifications,
            um.expires_at,
            um.created_at AS muted_at
     FROM user_mutes um
     JOIN users u ON u.id = um.muted_id
     LEFT JOIN user_profiles up ON up.user_id = u.id
     LEFT JOIN official_accounts oa ON oa.user_id = u.id
     WHERE um.muter_id = ?
       AND (um.expires_at IS NULL OR um.expires_at > ?)
     ORDER BY um.created_at DESC
     LIMIT 200`,
  )
    .bind(sessionUser.id, nowIso)
    .all<{
      id: string;
      nickname: string;
      avatar_seed: string;
      avatar_url: string;
      bio: string;
      is_official: number;
      official_badge: string;
      mute_notifications: number;
      expires_at: string | null;
      muted_at: string;
    }>();

  return c.json({
    users: (rows.results ?? []).map((r) => {
      const isOfficial = Boolean(r.is_official);
      return {
        id: r.id,
        nickname: r.nickname,
        avatarSeed: r.avatar_seed,
        avatarUrl: r.avatar_url ?? '',
        bio: r.bio ?? '',
        isOfficial,
        ...(isOfficial ? { officialBadge: r.official_badge || '官方' } : {}),
        muteNotifications: Boolean(r.mute_notifications),
        expiresAt: r.expires_at ?? null,
        mutedAt: r.muted_at,
      };
    }),
  });
});

userRoutes.get('/me/muted-words', async (c) => {
  const sessionUser = await getSessionUser(c);
  if (!sessionUser) {
    return c.json({ error: '请先登录' }, 401);
  }

  const rules = await getActiveMutedWords(c.env.DB, sessionUser.id);
  return c.json({
    rules,
    maxRules: MAX_MUTED_WORDS_PER_USER,
  });
});

type ParsedMutedWordPayload =
  | {
      ok: true;
      data: {
        keyword: string;
        target: MutedWordTarget;
        actorScope: MutedWordActorScope;
        action: MutedWordAction;
        contexts: MutedWordContext[];
        contextsJson: string;
        muteNotifications: boolean;
        wholeWord: boolean;
        expiresAt: string | null;
      };
    }
  | { ok: false; error: string };

function parseMutedWordPayload(body: unknown): ParsedMutedWordPayload {
  if (!body || typeof body !== 'object') {
    return { ok: false, error: '请求格式错误' };
  }

  const record = body as {
    keyword?: unknown;
    target?: unknown;
    actorScope?: unknown;
    action?: unknown;
    contexts?: unknown;
    muteNotifications?: unknown;
    wholeWord?: unknown;
    durationHours?: unknown;
  };

  if (typeof record.keyword !== 'string') {
    return { ok: false, error: '请输入要屏蔽的关键词或话题' };
  }

  const keyword = normalizeMutedWordKeyword(record.keyword);
  if (!keyword) {
    return { ok: false, error: '请输入要屏蔽的关键词或话题' };
  }
  if (keyword.length > MAX_MUTED_WORD_LENGTH) {
    return {
      ok: false,
      error: `屏蔽词长度不能超过 ${MAX_MUTED_WORD_LENGTH} 个字符`,
    };
  }

  let target: MutedWordTarget = 'both';
  if (record.target !== undefined) {
    if (
      typeof record.target !== 'string' ||
      !isValidMutedWordTarget(record.target)
    ) {
      return { ok: false, error: '屏蔽生效范围参数无效' };
    }
    target = record.target;
  }

  let actorScope: MutedWordActorScope = 'all';
  if (record.actorScope !== undefined) {
    if (
      typeof record.actorScope !== 'string' ||
      !isValidMutedWordActorScope(record.actorScope)
    ) {
      return { ok: false, error: '用户范围参数无效' };
    }
    actorScope = record.actorScope;
  }

  let action: MutedWordAction = DEFAULT_MUTED_WORD_ACTION;
  if (record.action !== undefined) {
    if (
      typeof record.action !== 'string' ||
      !isValidMutedWordAction(record.action)
    ) {
      return { ok: false, error: '处理方式参数无效' };
    }
    action = record.action;
  }

  let hasExplicitContexts = false;
  let contexts: MutedWordContext[] = [...DEFAULT_MUTED_WORD_CONTEXTS];
  if (record.contexts !== undefined) {
    if (!Array.isArray(record.contexts) || record.contexts.length === 0) {
      return { ok: false, error: '请至少选择一个生效场景' };
    }
    const validContexts: MutedWordContext[] = [];
    for (const item of record.contexts) {
      if (typeof item !== 'string' || !isValidMutedWordContext(item)) {
        return { ok: false, error: '生效场景参数无效' };
      }
      validContexts.push(item);
    }
    contexts = canonicalizeMutedWordContexts(validContexts);
    hasExplicitContexts = true;
  }

  let muteNotifications = false;
  if (record.muteNotifications !== undefined) {
    if (typeof record.muteNotifications !== 'boolean') {
      return { ok: false, error: '通知静音参数无效' };
    }
    muteNotifications = record.muteNotifications;
  }

  let wholeWord = false;
  if (record.wholeWord !== undefined) {
    if (typeof record.wholeWord !== 'boolean') {
      return { ok: false, error: '整词匹配参数无效' };
    }
    wholeWord = record.wholeWord;
  }

  if (hasExplicitContexts) {
    muteNotifications = contexts.includes('notifications');
  } else if (record.muteNotifications === true) {
    contexts = [...DEFAULT_MUTED_WORD_CONTEXTS];
  } else if (record.muteNotifications === false) {
    contexts = ['home', 'discover', 'profile'];
  }

  const contextsJson = serializeMutedWordContexts(contexts);

  let expiresAt: string | null = null;
  if (record.durationHours !== undefined && record.durationHours !== null) {
    const hours = Number(record.durationHours);
    if (!Number.isFinite(hours) || hours <= 0 || hours > 8760) {
      return {
        ok: false,
        error: '屏蔽有效期需为 1 到 8760 小时之间的数值',
      };
    }
    expiresAt = new Date(Date.now() + hours * 60 * 60 * 1000).toISOString();
  }

  return {
    ok: true,
    data: {
      keyword,
      target,
      actorScope,
      action,
      contexts,
      contextsJson,
      muteNotifications,
      wholeWord,
      expiresAt,
    },
  };
}

userRoutes.post('/me/muted-words', async (c) => {
  const sessionUser = await getSessionUser(c);
  if (!sessionUser) {
    return c.json({ error: '请先登录后再管理屏蔽词' }, 401);
  }

  const body = await c.req.json<unknown>().catch(() => null);
  const parsed = parseMutedWordPayload(body);
  if (!parsed.ok) {
    return c.json({ error: parsed.error }, 400);
  }

  const {
    keyword,
    target,
    actorScope,
    action,
    contextsJson,
    muteNotifications,
    wholeWord,
    expiresAt,
  } = parsed.data;

  const nowIso = new Date().toISOString();

  const [existingActiveRow, activeCountRow] = await Promise.all([
    c.env.DB.prepare(
      `SELECT id FROM user_muted_words
       WHERE user_id = ? AND keyword = ?
         AND (expires_at IS NULL OR expires_at > ?)
       LIMIT 1`,
    )
      .bind(sessionUser.id, keyword, nowIso)
      .first<{ id: string }>(),
    c.env.DB.prepare(
      `SELECT COUNT(*) AS cnt FROM user_muted_words
       WHERE user_id = ?
         AND (expires_at IS NULL OR expires_at > ?)`,
    )
      .bind(sessionUser.id, nowIso)
      .first<{ cnt: number }>(),
  ]);

  const isUpdatingActive = Boolean(existingActiveRow?.id);
  const activeCount = Number(activeCountRow?.cnt ?? 0);
  if (!isUpdatingActive && activeCount >= MAX_MUTED_WORDS_PER_USER) {
    return c.json(
      {
        error: `最多只能同时生效 ${MAX_MUTED_WORDS_PER_USER} 条屏蔽词规则，请先删除部分规则`,
      },
      400,
    );
  }

  const newId = crypto.randomUUID();
  await c.env.DB.prepare(
    `INSERT INTO user_muted_words (id, user_id, keyword, target, actor_scope, action, contexts, mute_notifications, whole_word, expires_at, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(user_id, keyword) DO UPDATE SET
       target = excluded.target,
       actor_scope = excluded.actor_scope,
       action = excluded.action,
       contexts = excluded.contexts,
       mute_notifications = excluded.mute_notifications,
       whole_word = excluded.whole_word,
       expires_at = excluded.expires_at,
       created_at = excluded.created_at`,
  )
    .bind(
      newId,
      sessionUser.id,
      keyword,
      target,
      actorScope,
      action,
      contextsJson,
      muteNotifications ? 1 : 0,
      wholeWord ? 1 : 0,
      expiresAt,
      nowIso,
    )
    .run();

  const savedRow = await c.env.DB.prepare(
    `SELECT id, keyword, target, actor_scope, action, contexts, mute_notifications, whole_word, expires_at, created_at
     FROM user_muted_words
     WHERE user_id = ? AND keyword = ?
     LIMIT 1`,
  )
    .bind(sessionUser.id, keyword)
    .first<MutedWordRow>();

  if (!savedRow) {
    return c.json({ error: '保存屏蔽词失败，请稍后重试' }, 500);
  }

  return c.json({
    ok: true,
    updated: isUpdatingActive,
    rule: serializeMutedWordRow(savedRow),
  });
});

userRoutes.patch('/me/muted-words/:id', async (c) => {
  const sessionUser = await getSessionUser(c);
  if (!sessionUser) {
    return c.json({ error: '请先登录后再管理屏蔽词' }, 401);
  }

  const ruleId = c.req.param('id')?.trim();
  if (!ruleId) {
    return c.json({ error: '无效的规则 ID' }, 400);
  }

  const body = await c.req.json<unknown>().catch(() => null);
  const parsed = parseMutedWordPayload(body);
  if (!parsed.ok) {
    return c.json({ error: parsed.error }, 400);
  }

  const {
    keyword,
    target,
    actorScope,
    action,
    contextsJson,
    muteNotifications,
    wholeWord,
    expiresAt,
  } = parsed.data;

  const nowIso = new Date().toISOString();

  const [existingRule, conflictRow] = await Promise.all([
    c.env.DB.prepare(
      `SELECT id, expires_at FROM user_muted_words
       WHERE id = ? AND user_id = ?
       LIMIT 1`,
    )
      .bind(ruleId, sessionUser.id)
      .first<{ id: string; expires_at: string | null }>(),
    c.env.DB.prepare(
      `SELECT id, expires_at FROM user_muted_words
       WHERE user_id = ? AND keyword = ? AND id != ?
       LIMIT 1`,
    )
      .bind(sessionUser.id, keyword, ruleId)
      .first<{ id: string; expires_at: string | null }>(),
  ]);

  if (!existingRule) {
    return c.json({ error: '屏蔽词规则不存在或已被删除' }, 404);
  }

  const isExistingExpired =
    existingRule.expires_at !== null && existingRule.expires_at <= nowIso;
  if (isExistingExpired) {
    const activeCountRow = await c.env.DB.prepare(
      `SELECT COUNT(*) AS cnt FROM user_muted_words
       WHERE user_id = ?
         AND (expires_at IS NULL OR expires_at > ?)`,
    )
      .bind(sessionUser.id, nowIso)
      .first<{ cnt: number }>();
    const activeCount = Number(activeCountRow?.cnt ?? 0);
    if (activeCount >= MAX_MUTED_WORDS_PER_USER) {
      return c.json(
        {
          error: `最多只能同时生效 ${MAX_MUTED_WORDS_PER_USER} 条屏蔽词规则，请先删除部分规则`,
        },
        400,
      );
    }
  }

  if (conflictRow) {
    const isConflictActive =
      conflictRow.expires_at === null || conflictRow.expires_at > nowIso;
    if (isConflictActive) {
      return c.json(
        {
          error: '已存在相同关键词的屏蔽词规则，请先删除或直接编辑原有规则',
        },
        409,
      );
    }
  }

  const updateStmt = c.env.DB.prepare(
    `UPDATE user_muted_words
     SET keyword = ?,
         target = ?,
         actor_scope = ?,
         action = ?,
         contexts = ?,
         mute_notifications = ?,
         whole_word = ?,
         expires_at = ?
     WHERE id = ? AND user_id = ?`,
  ).bind(
    keyword,
    target,
    actorScope,
    action,
    contextsJson,
    muteNotifications ? 1 : 0,
    wholeWord ? 1 : 0,
    expiresAt,
    ruleId,
    sessionUser.id,
  );

  try {
    if (conflictRow) {
      await c.env.DB.batch([
        c.env.DB.prepare(
          'DELETE FROM user_muted_words WHERE id = ? AND user_id = ?',
        ).bind(conflictRow.id, sessionUser.id),
        updateStmt,
      ]);
    } else {
      await updateStmt.run();
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';
    if (msg.includes('UNIQUE')) {
      return c.json(
        {
          error: '已存在相同关键词的屏蔽词规则，请先删除或直接编辑原有规则',
        },
        409,
      );
    }
    throw err;
  }

  const savedRow = await c.env.DB.prepare(
    `SELECT id, keyword, target, actor_scope, action, contexts, mute_notifications, whole_word, expires_at, created_at
     FROM user_muted_words
     WHERE id = ? AND user_id = ?
     LIMIT 1`,
  )
    .bind(ruleId, sessionUser.id)
    .first<MutedWordRow>();

  if (!savedRow) {
    return c.json({ error: '更新屏蔽词失败，请稍后重试' }, 500);
  }

  return c.json({
    ok: true,
    updated: true,
    rule: serializeMutedWordRow(savedRow),
  });
});

userRoutes.delete('/me/muted-words/:id', async (c) => {
  const sessionUser = await getSessionUser(c);
  if (!sessionUser) {
    return c.json({ error: '请先登录' }, 401);
  }

  const ruleId = c.req.param('id')?.trim();
  if (!ruleId) {
    return c.json({ error: '无效的规则 ID' }, 400);
  }

  const res = await c.env.DB.prepare(
    'DELETE FROM user_muted_words WHERE id = ? AND user_id = ?',
  )
    .bind(ruleId, sessionUser.id)
    .run();

  return c.json({
    ok: true,
    deleted: Boolean(res.meta.changes && res.meta.changes > 0),
  });
});

const MAX_BATCH_FOLLOW_IDS = 30;

userRoutes.post('/follow-batch', async (c) => {
  const sessionUser = await getSessionUser(c);
  if (!sessionUser) {
    return c.json({ error: '请先登录后再关注用户' }, 401);
  }

  const body = await c.req.json<{ userIds?: unknown }>().catch(() => null);
  if (!body || !Array.isArray(body.userIds)) {
    return c.json({ error: 'userIds 需为非空用户 ID 数组' }, 400);
  }
  if (body.userIds.length === 0) {
    return c.json({ error: '请至少选择一位要关注的用户' }, 400);
  }
  if (body.userIds.length > MAX_BATCH_FOLLOW_IDS) {
    return c.json(
      { error: `单次最多批量关注 ${MAX_BATCH_FOLLOW_IDS} 位用户` },
      400,
    );
  }

  const result = await executeBatchFollow(
    c,
    sessionUser.id,
    body.userIds,
    'user-follow-batch-notifications',
  );

  return c.json({
    ok: result.ok,
    followedCount: result.followedCount,
    followedUserIds: result.followedUserIds,
    requestedCount: result.requestedCount,
    requestedUserIds: result.requestedUserIds,
    alreadyFollowingUserIds: result.alreadyFollowingUserIds,
    skippedUserIds: result.skippedUserIds,
    followingCount: result.followingCount,
  });
});

export { MAX_PINNED_POSTS };

function buildSyncUserPrimaryPinnedPostStatement(
  db: D1Database,
  userId: string,
  primaryPostId: string | null,
  nowIso: string,
): D1PreparedStatement {
  return db
    .prepare(
      `INSERT INTO user_profiles (user_id, avatar_url, bio, pinned_post_id, updated_at)
       VALUES (?, '', '', ?, ?)
       ON CONFLICT(user_id) DO UPDATE SET
         pinned_post_id = excluded.pinned_post_id,
         updated_at = excluded.updated_at`,
    )
    .bind(userId, primaryPostId, nowIso);
}

type OwnedPinnedPostTargetResult =
  | {
      ok: true;
      sessionUser: NonNullable<Awaited<ReturnType<typeof getSessionUser>>>;
      post: { id: string; author_id: string };
    }
  | {
      ok: false;
      response: Response;
    };

async function resolveOwnedPinnedPostTarget(
  c: Context<AppEnv>,
): Promise<OwnedPinnedPostTargetResult> {
  const sessionUser = await getSessionUser(c);
  if (!sessionUser) {
    return { ok: false, response: c.json({ error: '请先登录' }, 401) };
  }

  const body = await c.req.json<{ postId?: unknown }>().catch(() => null);
  const postId = typeof body?.postId === 'string' ? body.postId.trim() : '';
  if (!postId) {
    return {
      ok: false,
      response: c.json({ error: '请提供要置顶的动态 ID' }, 400),
    };
  }

  const post = await c.env.DB.prepare(
    'SELECT id, author_id FROM posts WHERE id = ? LIMIT 1',
  )
    .bind(postId)
    .first<{ id: string; author_id: string }>();

  if (!post) {
    return { ok: false, response: c.json({ error: '动态不存在' }, 404) };
  }

  if (post.author_id !== sessionUser.id) {
    return {
      ok: false,
      response: c.json({ error: '只能置顶自己发布的动态' }, 403),
    };
  }

  return { ok: true, sessionUser, post };
}

async function persistOrderedPinnedPosts(
  db: D1Database,
  userId: string,
  pinnedPostIds: string[],
): Promise<{
  ok: true;
  pinnedPostIds: string[];
  pinnedPostId: string | null;
}> {
  const nowIso = new Date().toISOString();
  const primaryPostId = pinnedPostIds[0] ?? null;
  const statements: D1PreparedStatement[] = pinnedPostIds.map((id, idx) =>
    db
      .prepare(
        `UPDATE user_pinned_posts
         SET pin_order = ?
         WHERE user_id = ? AND post_id = ?`,
      )
      .bind(idx, userId, id),
  );
  statements.push(
    buildSyncUserPrimaryPinnedPostStatement(db, userId, primaryPostId, nowIso),
  );
  await db.batch(statements);

  return {
    ok: true,
    pinnedPostIds,
    pinnedPostId: primaryPostId,
  };
}

userRoutes.post('/me/pinned-posts', async (c) => {
  const target = await resolveOwnedPinnedPostTarget(c);
  if (!target.ok) {
    return target.response;
  }
  const { sessionUser, post } = target;

  const nowIso = new Date().toISOString();
  await c.env.DB.prepare(
    `INSERT OR IGNORE INTO user_pinned_posts (user_id, post_id, pin_order, pinned_at)
     SELECT ?, ?, COALESCE((SELECT MAX(pin_order) + 1 FROM user_pinned_posts WHERE user_id = ?), 0), ?
     WHERE (
       SELECT COUNT(*)
       FROM user_pinned_posts upp
       JOIN posts p ON p.id = upp.post_id AND p.author_id = upp.user_id
       WHERE upp.user_id = ?
     ) < ?`,
  )
    .bind(
      sessionUser.id,
      post.id,
      sessionUser.id,
      nowIso,
      sessionUser.id,
      MAX_PINNED_POSTS,
    )
    .run();

  const pinnedPostIds = await getOrderedUserPinnedPostIds(
    c.env.DB,
    sessionUser.id,
  );
  if (!pinnedPostIds.includes(post.id)) {
    return c.json({ error: `最多只能置顶 ${MAX_PINNED_POSTS} 条动态` }, 400);
  }

  const primaryPostId = pinnedPostIds[0] ?? null;
  await buildSyncUserPrimaryPinnedPostStatement(
    c.env.DB,
    sessionUser.id,
    primaryPostId,
    nowIso,
  ).run();

  return c.json({
    ok: true,
    pinnedPostIds,
    pinnedPostId: primaryPostId,
  });
});

userRoutes.put('/me/pinned-posts/order', async (c) => {
  const sessionUser = await getSessionUser(c);
  if (!sessionUser) {
    return c.json({ error: '请先登录' }, 401);
  }

  const body = await c.req.json<{ postIds?: unknown }>().catch(() => null);
  if (!Array.isArray(body?.postIds)) {
    return c.json({ error: '请提供有效的置顶动态排序列表' }, 400);
  }

  const postIds: string[] = [];
  for (const rawId of body.postIds) {
    if (typeof rawId !== 'string' || !rawId.trim()) {
      return c.json({ error: '置顶排序列表中包含无效的动态 ID' }, 400);
    }
    postIds.push(rawId.trim());
  }

  if (new Set(postIds).size !== postIds.length) {
    return c.json({ error: '置顶排序列表不能包含重复的动态 ID' }, 400);
  }

  const currentPinnedPostIds = await getOrderedUserPinnedPostIds(
    c.env.DB,
    sessionUser.id,
  );
  const currentSet = new Set(currentPinnedPostIds);
  if (
    postIds.length !== currentPinnedPostIds.length ||
    postIds.some((id) => !currentSet.has(id))
  ) {
    return c.json({ error: '置顶排序列表与当前已置顶动态不一致' }, 400);
  }

  return c.json(
    await persistOrderedPinnedPosts(c.env.DB, sessionUser.id, postIds),
  );
});

userRoutes.delete('/me/pinned-posts/:postId', async (c) => {
  const sessionUser = await getSessionUser(c);
  if (!sessionUser) {
    return c.json({ error: '请先登录' }, 401);
  }

  const postId = c.req.param('postId').trim();
  if (!postId) {
    return c.json({ error: '请提供要取消置顶的动态 ID' }, 400);
  }

  await c.env.DB.prepare(
    'DELETE FROM user_pinned_posts WHERE user_id = ? AND post_id = ?',
  )
    .bind(sessionUser.id, postId)
    .run();

  const pinnedPostIds = await getOrderedUserPinnedPostIds(
    c.env.DB,
    sessionUser.id,
  );
  return c.json(
    await persistOrderedPinnedPosts(c.env.DB, sessionUser.id, pinnedPostIds),
  );
});

userRoutes.put('/me/pinned-post', async (c) => {
  const target = await resolveOwnedPinnedPostTarget(c);
  if (!target.ok) {
    return target.response;
  }
  const { sessionUser, post } = target;

  const nowIso = new Date().toISOString();
  await c.env.DB.batch([
    c.env.DB.prepare('DELETE FROM user_pinned_posts WHERE user_id = ?').bind(
      sessionUser.id,
    ),
    c.env.DB.prepare(
      `INSERT INTO user_pinned_posts (user_id, post_id, pin_order, pinned_at)
       VALUES (?, ?, 0, ?)`,
    ).bind(sessionUser.id, post.id, nowIso),
    buildSyncUserPrimaryPinnedPostStatement(
      c.env.DB,
      sessionUser.id,
      post.id,
      nowIso,
    ),
  ]);

  return c.json({ ok: true, pinnedPostId: post.id });
});

userRoutes.delete('/me/pinned-post', async (c) => {
  const sessionUser = await getSessionUser(c);
  if (!sessionUser) {
    return c.json({ error: '请先登录' }, 401);
  }

  const nowIso = new Date().toISOString();
  await c.env.DB.batch([
    c.env.DB.prepare('DELETE FROM user_pinned_posts WHERE user_id = ?').bind(
      sessionUser.id,
    ),
    buildSyncUserPrimaryPinnedPostStatement(
      c.env.DB,
      sessionUser.id,
      null,
      nowIso,
    ),
  ]);

  return c.json({ ok: true, pinnedPostId: null });
});

export const PRIVACY_APPROVE_ALL_CHUNK_SIZE = 50;
export const PRIVACY_APPROVE_ALL_MAX_REQUESTS = 500;

userRoutes.put('/me/privacy', async (c) => {
  const sessionUser = await getSessionUser(c);
  if (!sessionUser) {
    return c.json({ error: '请先登录' }, 401);
  }

  const body = await c.req
    .json<{
      isPrivate?: unknown;
      pendingAction?: unknown;
      postSubscriptionPolicy?: unknown;
      hideCollections?: unknown;
      noindex?: unknown;
      hideFromLoggedOut?: unknown;
    }>()
    .catch(() => null);
  if (!body || typeof body !== 'object') {
    return c.json({ error: '请求格式错误' }, 400);
  }

  const hasIsPrivate = body.isPrivate !== undefined;
  const hasPostSubscriptionPolicy = body.postSubscriptionPolicy !== undefined;
  const hasHideCollections = body.hideCollections !== undefined;
  const hasNoindex = body.noindex !== undefined;
  const hasHideFromLoggedOut = body.hideFromLoggedOut !== undefined;
  if (
    !hasIsPrivate &&
    !hasPostSubscriptionPolicy &&
    !hasHideCollections &&
    !hasNoindex &&
    !hasHideFromLoggedOut
  ) {
    return c.json({ error: '请提供要更新的隐私设置参数' }, 400);
  }
  if (hasIsPrivate && typeof body.isPrivate !== 'boolean') {
    return c.json({ error: 'isPrivate 参数需为布尔值' }, 400);
  }
  if (
    hasPostSubscriptionPolicy &&
    !isValidPostSubscriptionPolicy(body.postSubscriptionPolicy)
  ) {
    return c.json({ error: 'postSubscriptionPolicy 参数无效' }, 400);
  }
  if (hasHideCollections && typeof body.hideCollections !== 'boolean') {
    return c.json({ error: 'hideCollections 参数需为布尔值' }, 400);
  }
  if (hasNoindex && typeof body.noindex !== 'boolean') {
    return c.json({ error: 'noindex 参数需为布尔值' }, 400);
  }
  if (hasHideFromLoggedOut && typeof body.hideFromLoggedOut !== 'boolean') {
    return c.json({ error: 'hideFromLoggedOut 参数需为布尔值' }, 400);
  }

  const pendingAction =
    body.pendingAction === undefined ? 'keep' : body.pendingAction;
  if (pendingAction !== 'keep' && pendingAction !== 'approve_all') {
    return c.json({ error: 'pendingAction 参数无效' }, 400);
  }

  const nextIsPrivate = hasIsPrivate
    ? (body.isPrivate as boolean)
    : Boolean(sessionUser.isPrivate);
  const nextPostSubscriptionPolicy: PostSubscriptionPolicy =
    hasPostSubscriptionPolicy
      ? (body.postSubscriptionPolicy as PostSubscriptionPolicy)
      : normalizePostSubscriptionPolicy(sessionUser.postSubscriptionPolicy);
  const nextHideCollections = hasHideCollections
    ? (body.hideCollections as boolean)
    : Boolean(sessionUser.hideCollections);
  const nextNoindex = hasNoindex
    ? (body.noindex as boolean)
    : Boolean(sessionUser.noindex);
  const nextHideFromLoggedOut = hasHideFromLoggedOut
    ? (body.hideFromLoggedOut as boolean)
    : Boolean(sessionUser.hideFromLoggedOut);

  const nowIso = new Date().toISOString();
  await c.env.DB.prepare(
    'UPDATE users SET is_private = ?, post_subscription_policy = ?, hide_collections = ?, noindex = ?, hide_from_logged_out = ?, updated_at = ? WHERE id = ?',
  )
    .bind(
      nextIsPrivate ? 1 : 0,
      nextPostSubscriptionPolicy,
      nextHideCollections ? 1 : 0,
      nextNoindex ? 1 : 0,
      nextHideFromLoggedOut ? 1 : 0,
      nowIso,
      sessionUser.id,
    )
    .run();

  if (hasHideFromLoggedOut) {
    invalidatePublicPostCountCache();
    invalidatePublicApiCache('discover:');
  }

  const newlyApprovedRequesterIds: string[] = [];

  if (hasIsPrivate && !nextIsPrivate && pendingAction === 'approve_all') {
    let lastRequesterId = '';
    let processedCount = 0;
    let truncated = false;

    while (processedCount < PRIVACY_APPROVE_ALL_MAX_REQUESTS) {
      const remaining = PRIVACY_APPROVE_ALL_MAX_REQUESTS - processedCount;
      const chunkCapacity = Math.min(PRIVACY_APPROVE_ALL_CHUNK_SIZE, remaining);
      const queryLimit = chunkCapacity + 1;

      const pendingRes = await c.env.DB.prepare(
        `SELECT fr.requester_id
         ${ACTIVE_FOLLOW_REQUESTS_FROM_CLAUSE}
         ${ACTIVE_FOLLOW_REQUESTS_WHERE_CLAUSE}
           AND fr.requester_id > ?
         ORDER BY fr.requester_id ASC
         LIMIT ?`,
      )
        .bind(
          sessionUser.id,
          sessionUser.id,
          sessionUser.id,
          lastRequesterId,
          queryLimit,
        )
        .all<{ requester_id: string }>();

      const rawRows = pendingRes.results ?? [];
      if (rawRows.length === 0) {
        break;
      }

      const hasMoreRows = rawRows.length > chunkCapacity;
      const pageRows = hasMoreRows ? rawRows.slice(0, chunkCapacity) : rawRows;
      const pageRequesterIds = pageRows.map((r) => r.requester_id);
      lastRequesterId = pageRequesterIds[pageRequesterIds.length - 1];

      const chunkPlaceholders = pageRequesterIds.map(() => '?').join(', ');
      const chunkStatements: D1PreparedStatement[] = [
        ...pageRequesterIds.map((requesterId) =>
          c.env.DB.prepare(
            'INSERT OR IGNORE INTO user_follows (follower_id, following_id, created_at) VALUES (?, ?, ?)',
          ).bind(requesterId, sessionUser.id, nowIso),
        ),
        c.env.DB.prepare(
          `DELETE FROM follow_requests
           WHERE target_id = ? AND requester_id IN (${chunkPlaceholders})`,
        ).bind(sessionUser.id, ...pageRequesterIds),
        c.env.DB.prepare(
          `UPDATE notifications
           SET is_read = 1
           WHERE recipient_id = ?
             AND type = 'follow_request'
             AND is_read = 0
             AND actor_id IN (${chunkPlaceholders})`,
        ).bind(sessionUser.id, ...pageRequesterIds),
      ];

      const chunkResults = await c.env.DB.batch(chunkStatements);
      for (let i = 0; i < pageRequesterIds.length; i += 1) {
        if ((chunkResults[i]?.meta?.changes ?? 0) > 0) {
          newlyApprovedRequesterIds.push(pageRequesterIds[i]);
        }
      }

      processedCount += pageRequesterIds.length;

      if (!hasMoreRows) {
        break;
      }
      if (processedCount >= PRIVACY_APPROVE_ALL_MAX_REQUESTS) {
        truncated = true;
        break;
      }
    }

    if (truncated) {
      console.warn(
        JSON.stringify({
          event: 'privacy_approve_all_truncated',
          userId: sessionUser.id,
          processedCount,
          approvedCount: newlyApprovedRequesterIds.length,
          maxRequests: PRIVACY_APPROVE_ALL_MAX_REQUESTS,
        }),
      );
    }

    const cleanupStatements: D1PreparedStatement[] = [];
    if (newlyApprovedRequesterIds.length > 0) {
      cleanupStatements.push(
        c.env.DB.prepare(
          'UPDATE users SET followers_count = followers_count + ? WHERE id = ?',
        ).bind(newlyApprovedRequesterIds.length, sessionUser.id),
      );
    }
    if (!truncated) {
      cleanupStatements.push(
        c.env.DB.prepare(
          'DELETE FROM follow_requests WHERE target_id = ?',
        ).bind(sessionUser.id),
        c.env.DB.prepare(
          `UPDATE notifications
           SET is_read = 1
           WHERE recipient_id = ? AND type = 'follow_request' AND is_read = 0`,
        ).bind(sessionUser.id),
      );
    }
    if (cleanupStatements.length > 0) {
      await c.env.DB.batch(cleanupStatements);
    }

    const notifyIds = [...newlyApprovedRequesterIds];
    runInBackground(
      c,
      async () => {
        const sharedWebPushBudget = isWebPushConfigured(c.env)
          ? createWebPushFanoutBudget(c.env)
          : undefined;
        await Promise.allSettled([
          notifyIds.length > 0
            ? createOrUpdateNotificationsBatch(c.env, {
                recipientIds: notifyIds,
                actorId: sessionUser.id,
                type: 'follow',
                contentPreview: '通过了你的关注申请',
                webPushBudget: sharedWebPushBudget,
              })
            : Promise.resolve(),
          (async () => {
            const unreadByType = await getNotificationsUnreadByType(
              c.env.DB,
              sessionUser.id,
            );
            await pushUserEvent(c.env, sessionUser.id, {
              type: 'notification:read',
              unreadCount: sumUnreadByType(unreadByType),
              unreadByType,
              category: 'follow_request',
            });
          })(),
        ]);
      },
      'privacy-disable-approve-all-notifications',
    );
  }

  const [followersRes, pendingCountRes] = await c.env.DB.batch([
    c.env.DB.prepare(
      'SELECT COUNT(*) AS cnt FROM user_follows WHERE following_id = ?',
    ).bind(sessionUser.id),
    buildPendingFollowRequestsCountStatement(c.env.DB, sessionUser.id),
  ]);

  const followersRow = followersRes.results?.[0] as { cnt: number } | undefined;
  const pendingRow = pendingCountRes.results?.[0] as
    | { cnt: number }
    | undefined;

  return c.json({
    ok: true,
    isPrivate: nextIsPrivate,
    hideCollections: nextHideCollections,
    noindex: nextNoindex,
    hideFromLoggedOut: nextHideFromLoggedOut,
    postSubscriptionPolicy: nextPostSubscriptionPolicy,
    approvedCount: newlyApprovedRequesterIds.length,
    pendingFollowRequestsCount: Number(pendingRow?.cnt ?? 0),
    followersCount: Number(followersRow?.cnt ?? 0),
  });
});

userRoutes.get('/me/post-cleanup-policy', async (c) => {
  const sessionUser = await getSessionUser(c);
  if (!sessionUser) {
    return c.json({ error: '请先登录' }, 401);
  }

  const policy = await getUserPostCleanupPolicy(c.env.DB, sessionUser.id);
  return c.json({
    ok: true,
    policy,
  });
});

userRoutes.put('/me/post-cleanup-policy', async (c) => {
  const sessionUser = await getSessionUser(c);
  if (!sessionUser) {
    return c.json({ error: '请先登录' }, 401);
  }

  const body = await c.req.json<unknown>().catch(() => null);
  const validated = validatePostCleanupPolicyPayload(body, {
    requireEnabled: true,
  });
  if (!validated.ok) {
    return c.json({ error: validated.error }, 400);
  }

  const policy = await upsertUserPostCleanupPolicy(
    c.env.DB,
    sessionUser.id,
    validated.value,
  );
  return c.json({
    ok: true,
    policy,
  });
});

userRoutes.post('/me/post-cleanup-policy/preview', async (c) => {
  const sessionUser = await getSessionUser(c);
  if (!sessionUser) {
    return c.json({ error: '请先登录' }, 401);
  }

  const body = await c.req.json<unknown>().catch(() => null);
  const validated = validatePostCleanupPolicyPayload(body, {
    requireEnabled: false,
  });
  if (!validated.ok) {
    return c.json({ error: validated.error }, 400);
  }

  const preview = await previewPostCleanup(
    c.env.DB,
    sessionUser.id,
    validated.value,
  );
  return c.json({
    ok: true,
    matchedCount: preview.matchedCount,
    oldestMatchedAt: preview.oldestMatchedAt,
    cutoffIso: preview.cutoffIso,
  });
});

userRoutes.put('/me/accessibility', async (c) => {
  const sessionUser = await getSessionUser(c);
  if (!sessionUser) {
    return c.json({ error: '请先登录' }, 401);
  }

  const body = await c.req
    .json<{
      requireAltText?: unknown;
      autoplayGifs?: unknown;
      reduceMotion?: unknown;
      fontScale?: unknown;
      fontFamily?: unknown;
      contrastMode?: unknown;
    }>()
    .catch(() => null);
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return c.json({ error: '请求格式错误' }, 400);
  }

  const hasRequireAltText = body.requireAltText !== undefined;
  const hasAutoplayGifs = body.autoplayGifs !== undefined;
  const hasReduceMotion = body.reduceMotion !== undefined;
  const hasFontScale = body.fontScale !== undefined;
  const hasFontFamily = body.fontFamily !== undefined;
  const hasContrastMode = body.contrastMode !== undefined;
  if (
    !hasRequireAltText &&
    !hasAutoplayGifs &&
    !hasReduceMotion &&
    !hasFontScale &&
    !hasFontFamily &&
    !hasContrastMode
  ) {
    return c.json(
      {
        error:
          '请至少提供 requireAltText、autoplayGifs、reduceMotion、fontScale、fontFamily 或 contrastMode 参数',
      },
      400,
    );
  }

  if (hasRequireAltText && typeof body.requireAltText !== 'boolean') {
    return c.json({ error: 'requireAltText 参数需为布尔值' }, 400);
  }
  if (hasAutoplayGifs && typeof body.autoplayGifs !== 'boolean') {
    return c.json({ error: 'autoplayGifs 参数需为布尔值' }, 400);
  }
  if (hasReduceMotion && !isValidReduceMotionPreference(body.reduceMotion)) {
    return c.json(
      { error: 'reduceMotion 参数无效，仅支持 system、on 或 off' },
      400,
    );
  }
  if (hasFontScale && !isValidFontScalePreference(body.fontScale)) {
    return c.json(
      { error: 'fontScale 参数无效，仅支持 sm、md、lg 或 xl' },
      400,
    );
  }
  if (hasFontFamily && !isValidFontFamilyPreference(body.fontFamily)) {
    return c.json(
      { error: 'fontFamily 参数无效，仅支持 default 或 system' },
      400,
    );
  }
  if (hasContrastMode && !isValidContrastModePreference(body.contrastMode)) {
    return c.json(
      { error: 'contrastMode 参数无效，仅支持 system、high 或 normal' },
      400,
    );
  }

  const nextRequireAltText = hasRequireAltText
    ? (body.requireAltText as boolean)
    : Boolean(sessionUser.requireAltText);
  const nextAutoplayGifs = hasAutoplayGifs
    ? (body.autoplayGifs as boolean)
    : normalizeAutoplayGifs(sessionUser.autoplayGifs);
  const nextReduceMotion: ReduceMotionPreference = hasReduceMotion
    ? (body.reduceMotion as ReduceMotionPreference)
    : normalizeReduceMotionPreference(sessionUser.reduceMotion);
  const nextFontScale: FontScalePreference = hasFontScale
    ? (body.fontScale as FontScalePreference)
    : normalizeFontScalePreference(sessionUser.fontScale);
  const nextFontFamily: FontFamilyPreference = hasFontFamily
    ? (body.fontFamily as FontFamilyPreference)
    : normalizeFontFamilyPreference(sessionUser.fontFamily);
  const nextContrastMode: ContrastModePreference = hasContrastMode
    ? (body.contrastMode as ContrastModePreference)
    : normalizeContrastModePreference(sessionUser.contrastMode);

  const nowIso = new Date().toISOString();
  await c.env.DB.prepare(
    `UPDATE users
     SET require_alt_text = ?, autoplay_gifs = ?, reduce_motion = ?, font_scale = ?, font_family = ?, contrast_mode = ?, updated_at = ?
     WHERE id = ?`,
  )
    .bind(
      nextRequireAltText ? 1 : 0,
      nextAutoplayGifs ? 1 : 0,
      nextReduceMotion,
      nextFontScale,
      nextFontFamily,
      nextContrastMode,
      nowIso,
      sessionUser.id,
    )
    .run();

  return c.json({
    ok: true,
    requireAltText: nextRequireAltText,
    autoplayGifs: nextAutoplayGifs,
    reduceMotion: nextReduceMotion,
    fontScale: nextFontScale,
    fontFamily: nextFontFamily,
    contrastMode: nextContrastMode,
  });
});

userRoutes.put('/me/display-preferences', async (c) => {
  const sessionUser = await getSessionUser(c);
  if (!sessionUser) {
    return c.json({ error: '请先登录' }, 401);
  }

  const body = await c.req
    .json<{
      alwaysExpandCw?: unknown;
      mediaDisplayMode?: unknown;
      confirmBeforeUnfollow?: unknown;
      confirmBeforeRepost?: unknown;
      labelPreferences?: unknown;
    }>()
    .catch(() => null);
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return c.json({ error: '请求格式错误' }, 400);
  }

  const hasAlwaysExpandCw = body.alwaysExpandCw !== undefined;
  const hasMediaDisplayMode = body.mediaDisplayMode !== undefined;
  const hasConfirmBeforeUnfollow = body.confirmBeforeUnfollow !== undefined;
  const hasConfirmBeforeRepost = body.confirmBeforeRepost !== undefined;
  const hasLabelPreferences = body.labelPreferences !== undefined;
  if (
    !hasAlwaysExpandCw &&
    !hasMediaDisplayMode &&
    !hasConfirmBeforeUnfollow &&
    !hasConfirmBeforeRepost &&
    !hasLabelPreferences
  ) {
    return c.json(
      {
        error:
          '请至少提供 alwaysExpandCw、mediaDisplayMode、confirmBeforeUnfollow、confirmBeforeRepost 或 labelPreferences 参数',
      },
      400,
    );
  }

  if (hasAlwaysExpandCw && typeof body.alwaysExpandCw !== 'boolean') {
    return c.json({ error: 'alwaysExpandCw 参数需为布尔值' }, 400);
  }
  if (hasMediaDisplayMode && !isValidMediaDisplayMode(body.mediaDisplayMode)) {
    return c.json({ error: 'mediaDisplayMode 参数无效' }, 400);
  }
  if (
    hasConfirmBeforeUnfollow &&
    typeof body.confirmBeforeUnfollow !== 'boolean'
  ) {
    return c.json({ error: 'confirmBeforeUnfollow 参数需为布尔值' }, 400);
  }
  if (hasConfirmBeforeRepost && typeof body.confirmBeforeRepost !== 'boolean') {
    return c.json({ error: 'confirmBeforeRepost 参数需为布尔值' }, 400);
  }

  let parsedLabelPrefsPatch: Partial<LabelPreferences> | null = null;
  if (hasLabelPreferences) {
    const labelPrefsResult = validateLabelPreferencesInput(
      body.labelPreferences,
    );
    if (!labelPrefsResult.ok) {
      return c.json({ error: labelPrefsResult.error }, 400);
    }
    parsedLabelPrefsPatch = labelPrefsResult.value;
  }

  const nextAlwaysExpandCw = hasAlwaysExpandCw
    ? (body.alwaysExpandCw as boolean)
    : Boolean(sessionUser.alwaysExpandCw);
  const nextMediaDisplayMode: MediaDisplayMode = hasMediaDisplayMode
    ? (body.mediaDisplayMode as MediaDisplayMode)
    : normalizeMediaDisplayMode(sessionUser.mediaDisplayMode);
  const nextConfirmBeforeUnfollow = hasConfirmBeforeUnfollow
    ? (body.confirmBeforeUnfollow as boolean)
    : Boolean(sessionUser.confirmBeforeUnfollow);
  const nextConfirmBeforeRepost = hasConfirmBeforeRepost
    ? (body.confirmBeforeRepost as boolean)
    : Boolean(sessionUser.confirmBeforeRepost);
  const currentLabelPreferences = normalizeLabelPreferences(
    sessionUser.labelPreferences,
  );
  const nextLabelPreferences: LabelPreferences = parsedLabelPrefsPatch
    ? normalizeLabelPreferences({
        ...currentLabelPreferences,
        ...parsedLabelPrefsPatch,
      })
    : currentLabelPreferences;

  const nowIso = new Date().toISOString();
  await c.env.DB.prepare(
    `UPDATE users
     SET always_expand_cw = ?, media_display_mode = ?, confirm_before_unfollow = ?, confirm_before_repost = ?, label_preferences_json = ?, updated_at = ?
     WHERE id = ?`,
  )
    .bind(
      nextAlwaysExpandCw ? 1 : 0,
      nextMediaDisplayMode,
      nextConfirmBeforeUnfollow ? 1 : 0,
      nextConfirmBeforeRepost ? 1 : 0,
      JSON.stringify(nextLabelPreferences),
      nowIso,
      sessionUser.id,
    )
    .run();

  return c.json({
    ok: true,
    alwaysExpandCw: nextAlwaysExpandCw,
    mediaDisplayMode: nextMediaDisplayMode,
    confirmBeforeUnfollow: nextConfirmBeforeUnfollow,
    confirmBeforeRepost: nextConfirmBeforeRepost,
    labelPreferences: nextLabelPreferences,
  });
});

userRoutes.put('/me/language-preferences', async (c) => {
  const sessionUser = await getSessionUser(c);
  if (!sessionUser) {
    return c.json({ error: '请先登录' }, 401);
  }

  const body = await c.req
    .json<{
      preferredLanguages?: unknown;
      defaultPostLanguage?: unknown;
    }>()
    .catch(() => null);
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return c.json({ error: '请求格式错误' }, 400);
  }

  const hasPreferred = body.preferredLanguages !== undefined;
  const hasDefault = body.defaultPostLanguage !== undefined;
  if (!hasPreferred && !hasDefault) {
    return c.json(
      { error: '请至少提供 preferredLanguages 或 defaultPostLanguage 参数' },
      400,
    );
  }

  let nextPreferred = sessionUser.preferredLanguages ?? [];
  if (hasPreferred) {
    const preferredRes = sanitizePreferredLanguages(body.preferredLanguages);
    if (!preferredRes.ok) {
      return c.json({ error: preferredRes.error }, 400);
    }
    nextPreferred = preferredRes.value;
  }

  let nextDefault = sessionUser.defaultPostLanguage ?? null;
  if (hasDefault) {
    const defaultRes = sanitizePostLanguage(body.defaultPostLanguage);
    if (!defaultRes.ok) {
      return c.json({ error: defaultRes.error }, 400);
    }
    nextDefault = defaultRes.value;
  }

  const nowIso = new Date().toISOString();
  await c.env.DB.prepare(
    `UPDATE users
     SET preferred_languages_json = ?, default_post_language = ?, updated_at = ?
     WHERE id = ?`,
  )
    .bind(JSON.stringify(nextPreferred), nextDefault, nowIso, sessionUser.id)
    .run();

  return c.json({
    ok: true,
    preferredLanguages: nextPreferred,
    defaultPostLanguage: nextDefault,
  });
});

userRoutes.put('/me/posting-defaults', async (c) => {
  const sessionUser = await getSessionUser(c);
  if (!sessionUser) {
    return c.json({ error: '请先登录' }, 401);
  }

  const body = await c.req
    .json<{
      defaultPostVisibility?: unknown;
      defaultReplyPolicy?: unknown;
      defaultReplyRules?: unknown;
      defaultQuotePolicy?: unknown;
      defaultSensitiveMedia?: unknown;
    }>()
    .catch(() => null);
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return c.json({ error: '请求格式错误' }, 400);
  }

  const hasVisibility = body.defaultPostVisibility !== undefined;
  const hasReplyPolicy = body.defaultReplyPolicy !== undefined;
  const hasReplyRules = body.defaultReplyRules !== undefined;
  const hasQuotePolicy = body.defaultQuotePolicy !== undefined;
  const hasSensitiveMedia = body.defaultSensitiveMedia !== undefined;
  if (
    !hasVisibility &&
    !hasReplyPolicy &&
    !hasReplyRules &&
    !hasQuotePolicy &&
    !hasSensitiveMedia
  ) {
    return c.json(
      {
        error:
          '请至少提供 defaultPostVisibility、defaultReplyPolicy、defaultReplyRules、defaultQuotePolicy 或 defaultSensitiveMedia 参数',
      },
      400,
    );
  }

  if (hasVisibility && !isValidPostVisibility(body.defaultPostVisibility)) {
    return c.json({ error: 'defaultPostVisibility 参数无效' }, 400);
  }
  if (hasReplyPolicy && !isValidReplyPolicy(body.defaultReplyPolicy)) {
    return c.json({ error: 'defaultReplyPolicy 参数无效' }, 400);
  }
  let validatedDefaultReplyRules: ReplyRule[] | null | undefined;
  if (hasReplyRules) {
    const rulesValidation = validateReplyRulesInput(body.defaultReplyRules);
    if (!rulesValidation.ok) {
      return c.json({ error: rulesValidation.error }, 400);
    }
    const ownershipValidation = await validateReplyRuleListOwnership(
      c.env.DB,
      sessionUser.id,
      rulesValidation.rules,
    );
    if (!ownershipValidation.ok) {
      return c.json(
        { error: ownershipValidation.error },
        ownershipValidation.status,
      );
    }
    validatedDefaultReplyRules = rulesValidation.rules;
  }
  if (hasQuotePolicy && !isValidQuotePolicy(body.defaultQuotePolicy)) {
    return c.json({ error: 'defaultQuotePolicy 参数无效' }, 400);
  }
  if (hasSensitiveMedia && typeof body.defaultSensitiveMedia !== 'boolean') {
    return c.json({ error: 'defaultSensitiveMedia 参数需为布尔值' }, 400);
  }

  const nextVisibility: PostVisibility = hasVisibility
    ? (body.defaultPostVisibility as PostVisibility)
    : normalizePostVisibility(sessionUser.defaultPostVisibility);
  const nextReplyRules: ReplyRule[] | null = hasReplyRules
    ? (validatedDefaultReplyRules ?? null)
    : hasReplyPolicy
      ? null
      : (sessionUser.defaultReplyRules ?? null);
  const nextReplyPolicy: ReplyPolicy = hasReplyRules
    ? deriveLegacyReplyPolicy(nextReplyRules)
    : hasReplyPolicy
      ? (body.defaultReplyPolicy as ReplyPolicy)
      : normalizeReplyPolicy(sessionUser.defaultReplyPolicy);
  const nextQuotePolicy: QuotePolicy = hasQuotePolicy
    ? (body.defaultQuotePolicy as QuotePolicy)
    : normalizeQuotePolicy(sessionUser.defaultQuotePolicy);
  const nextSensitiveMedia = hasSensitiveMedia
    ? (body.defaultSensitiveMedia as boolean)
    : Boolean(sessionUser.defaultSensitiveMedia);

  const nowIso = new Date().toISOString();
  await c.env.DB.prepare(
    `UPDATE users
     SET default_post_visibility = ?, default_reply_policy = ?, default_reply_rules_json = ?, default_quote_policy = ?, default_sensitive_media = ?, updated_at = ?
     WHERE id = ?`,
  )
    .bind(
      nextVisibility,
      nextReplyPolicy,
      serializeReplyRulesJson(nextReplyRules),
      nextQuotePolicy,
      nextSensitiveMedia ? 1 : 0,
      nowIso,
      sessionUser.id,
    )
    .run();

  return c.json({
    ok: true,
    defaultPostVisibility: nextVisibility,
    defaultReplyPolicy: nextReplyPolicy,
    ...(hasReplyRules || nextReplyRules !== null
      ? { defaultReplyRules: nextReplyRules }
      : {}),
    defaultQuotePolicy: nextQuotePolicy,
    defaultSensitiveMedia: nextSensitiveMedia,
  });
});

userRoutes.put('/me/feed-preferences', async (c) => {
  const sessionUser = await getSessionUser(c);
  if (!sessionUser) {
    return c.json({ error: '请先登录' }, 401);
  }

  const body = await c.req
    .json<{
      followingHideReposts?: unknown;
      followingHideReplies?: unknown;
      followingHideQuotes?: unknown;
    }>()
    .catch(() => null);
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return c.json({ error: '请求格式错误' }, 400);
  }

  const hasReposts = body.followingHideReposts !== undefined;
  const hasReplies = body.followingHideReplies !== undefined;
  const hasQuotes = body.followingHideQuotes !== undefined;
  if (!hasReposts && !hasReplies && !hasQuotes) {
    return c.json(
      {
        error:
          '请至少提供 followingHideReposts、followingHideReplies 或 followingHideQuotes 参数',
      },
      400,
    );
  }

  if (
    (hasReposts && typeof body.followingHideReposts !== 'boolean') ||
    (hasReplies && typeof body.followingHideReplies !== 'boolean') ||
    (hasQuotes && typeof body.followingHideQuotes !== 'boolean')
  ) {
    return c.json({ error: '关注流偏好参数需为布尔值' }, 400);
  }

  const nextHideReposts = hasReposts
    ? (body.followingHideReposts as boolean)
    : Boolean(sessionUser.followingHideReposts);
  const nextHideReplies = hasReplies
    ? (body.followingHideReplies as boolean)
    : Boolean(sessionUser.followingHideReplies);
  const nextHideQuotes = hasQuotes
    ? (body.followingHideQuotes as boolean)
    : Boolean(sessionUser.followingHideQuotes);

  const nowIso = new Date().toISOString();
  await c.env.DB.prepare(
    `UPDATE users
     SET following_hide_reposts = ?, following_hide_replies = ?, following_hide_quotes = ?, updated_at = ?
     WHERE id = ?`,
  )
    .bind(
      nextHideReposts ? 1 : 0,
      nextHideReplies ? 1 : 0,
      nextHideQuotes ? 1 : 0,
      nowIso,
      sessionUser.id,
    )
    .run();

  return c.json({
    ok: true,
    followingHideReposts: nextHideReposts,
    followingHideReplies: nextHideReplies,
    followingHideQuotes: nextHideQuotes,
  });
});

userRoutes.put('/me/comment-preferences', async (c) => {
  const sessionUser = await getSessionUser(c);
  if (!sessionUser) {
    return c.json({ error: '请先登录' }, 401);
  }

  const body = await c.req
    .json<{
      defaultCommentSort?: unknown;
    }>()
    .catch(() => null);
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return c.json({ error: '请求格式错误' }, 400);
  }

  if (!isValidCommentSort(body.defaultCommentSort)) {
    return c.json(
      {
        error:
          'defaultCommentSort 参数无效，仅支持 oldest、newest、following_first、most_liked',
      },
      400,
    );
  }

  const nextDefaultCommentSort = body.defaultCommentSort;
  const nowIso = new Date().toISOString();
  await c.env.DB.prepare(
    `UPDATE users
     SET default_comment_sort = ?, updated_at = ?
     WHERE id = ?`,
  )
    .bind(nextDefaultCommentSort, nowIso, sessionUser.id)
    .run();

  return c.json({
    ok: true,
    defaultCommentSort: nextDefaultCommentSort,
  });
});

userRoutes.get('/me/hidden-repost-accounts', async (c) => {
  const sessionUser = await getSessionUser(c);
  if (!sessionUser) {
    return c.json({ error: '请先登录' }, 401);
  }

  const pagination = parseUserPaginationQuery(
    c.req.query('limit'),
    c.req.query('offset'),
    {
      defaultLimit: 50,
      maxLimit: 100,
      rejectEmptyString: true,
      errorMessage: '分页参数无效',
    },
  );
  if (!pagination.ok) {
    return c.json({ error: pagination.error }, 400);
  }
  const { limit, offset } = pagination;

  const [countRes, listRes] = await c.env.DB.batch([
    c.env.DB.prepare(
      `SELECT COUNT(*) AS cnt
       FROM user_follows uf
       JOIN users u ON u.id = uf.following_id
       WHERE uf.follower_id = ? AND uf.hide_reposts = 1 AND u.status = 'active'`,
    ).bind(sessionUser.id),
    c.env.DB.prepare(
      `SELECT u.id, u.nickname, u.avatar_seed,
              COALESCE(up.avatar_url, '') AS avatar_url,
              COALESCE(up.bio, '') AS bio,
              CASE WHEN oa.user_id IS NOT NULL THEN 1 ELSE 0 END AS is_official,
              COALESCE(oa.badge_label, '') AS official_badge,
              uf.created_at AS followed_at
       FROM user_follows uf
       JOIN users u ON u.id = uf.following_id
       LEFT JOIN user_profiles up ON up.user_id = u.id
       LEFT JOIN official_accounts oa ON oa.user_id = u.id
       WHERE uf.follower_id = ? AND uf.hide_reposts = 1 AND u.status = 'active'
       ORDER BY uf.created_at DESC, u.id ASC
       LIMIT ? OFFSET ?`,
    ).bind(sessionUser.id, limit, offset),
  ]);

  const total = Number(
    (countRes.results?.[0] as { cnt?: number } | undefined)?.cnt ?? 0,
  );
  const rows = (listRes.results ?? []) as Array<
    BasicAccountSummaryRow & { followed_at: string }
  >;

  const accounts = rows.map((row) => ({
    ...serializeBasicAccountSummary(row),
    followedAt: row.followed_at,
  }));

  c.header('Vary', 'Cookie');
  c.header('Cache-Control', 'private, no-store');
  return c.json({ accounts, total });
});

userRoutes.get('/me/post-subscriptions', async (c) => {
  const sessionUser = await getSessionUser(c);
  if (!sessionUser) {
    return c.json({ error: '请先登录' }, 401);
  }

  const pagination = parseUserPaginationQuery(
    c.req.query('limit'),
    c.req.query('offset'),
    {
      defaultLimit: 50,
      maxLimit: 100,
      rejectEmptyString: true,
      errorMessage: '分页参数无效',
    },
  );
  if (!pagination.ok) {
    return c.json({ error: pagination.error }, 400);
  }
  const { limit, offset } = pagination;

  const blockFilter = buildBidirectionalBlockFilter(
    'u.id',
    sessionUser.id,
    getSessionModerationListGate(sessionUser),
  );
  const blockGuardClause = blockFilter.clauses.join('\n         AND ');

  const [countRes, listRes] = await c.env.DB.batch([
    c.env.DB.prepare(
      `SELECT COUNT(*) AS cnt
       FROM user_follows uf
       JOIN users u ON u.id = uf.following_id
       WHERE uf.follower_id = ?
         AND uf.notify_on_post = 1
         AND u.status = 'active'
         AND ${blockGuardClause}`,
    ).bind(sessionUser.id, ...blockFilter.params),
    c.env.DB.prepare(
      `SELECT u.id, u.nickname, u.avatar_seed,
              COALESCE(u.post_subscription_policy, 'followers') AS post_subscription_policy,
              COALESCE(up.avatar_url, '') AS avatar_url,
              COALESCE(up.bio, '') AS bio,
              CASE WHEN oa.user_id IS NOT NULL THEN 1 ELSE 0 END AS is_official,
              COALESCE(oa.badge_label, '') AS official_badge,
              uf.created_at AS followed_at
       FROM user_follows uf
       JOIN users u ON u.id = uf.following_id
       LEFT JOIN user_profiles up ON up.user_id = u.id
       LEFT JOIN official_accounts oa ON oa.user_id = u.id
       WHERE uf.follower_id = ?
         AND uf.notify_on_post = 1
         AND u.status = 'active'
         AND ${blockGuardClause}
       ORDER BY uf.created_at DESC, u.id ASC
       LIMIT ? OFFSET ?`,
    ).bind(sessionUser.id, ...blockFilter.params, limit, offset),
  ]);

  const total = Number(
    (countRes.results?.[0] as { cnt?: number } | undefined)?.cnt ?? 0,
  );
  const rows = (listRes.results ?? []) as Array<
    BasicAccountSummaryRow & {
      post_subscription_policy: string | null;
      followed_at: string;
    }
  >;

  const accounts = rows.map((row) => {
    const policy = normalizePostSubscriptionPolicy(
      row.post_subscription_policy,
    );
    return {
      ...serializeBasicAccountSummary(row),
      followedAt: row.followed_at,
      postSubscriptionPolicy: policy,
      isSubscriptionDisabled: policy === 'none',
    };
  });

  c.header('Vary', 'Cookie');
  c.header('Cache-Control', 'private, no-store');
  return c.json({ accounts, total });
});

userRoutes.get('/me/follow-requests', async (c) => {
  const sessionUser = await getSessionUser(c);
  if (!sessionUser) {
    return c.json({ error: '请先登录' }, 401);
  }

  const pagination = parseUserPaginationQuery(
    c.req.query('limit'),
    c.req.query('offset'),
    {
      defaultLimit: 30,
      maxLimit: 50,
      rejectEmptyString: true,
      errorMessage: '分页参数无效',
    },
  );
  if (!pagination.ok) {
    return c.json({ error: pagination.error }, 400);
  }
  const { limit, offset } = pagination;

  const [countRes, rowsRes] = await c.env.DB.batch([
    buildPendingFollowRequestsCountStatement(c.env.DB, sessionUser.id, 'total'),
    c.env.DB.prepare(
      `SELECT fr.requester_id, fr.created_at,
              u.nickname, u.avatar_seed,
              COALESCE(up.avatar_url, '') AS avatar_url,
              COALESCE(up.bio, '') AS bio,
              CASE WHEN oa.user_id IS NOT NULL THEN 1 ELSE 0 END AS is_official,
              COALESCE(oa.badge_label, '') AS official_badge
       ${ACTIVE_FOLLOW_REQUESTS_FROM_CLAUSE}
       LEFT JOIN user_profiles up ON up.user_id = u.id
       LEFT JOIN official_accounts oa ON oa.user_id = u.id
       ${ACTIVE_FOLLOW_REQUESTS_WHERE_CLAUSE}
       ORDER BY fr.created_at DESC
       LIMIT ? OFFSET ?`,
    ).bind(sessionUser.id, sessionUser.id, sessionUser.id, limit, offset),
  ]);

  const totalRow = countRes.results?.[0] as { total: number } | undefined;
  const rows = (rowsRes.results ?? []) as Array<
    Omit<BasicAccountSummaryRow, 'id'> & {
      requester_id: string;
      created_at: string;
    }
  >;

  return c.json({
    requests: rows.map((row) => ({
      requesterId: row.requester_id,
      createdAt: row.created_at,
      user: serializeBasicAccountSummary({
        ...row,
        id: row.requester_id,
      }),
    })),
    total: Number(totalRow?.total ?? 0),
  });
});

userRoutes.post('/me/follow-requests/:requesterId/approve', async (c) => {
  const nowIso = new Date().toISOString();
  const {
    user: sessionUser,
    hasNotificationMutedWords,
    hasMutedThreads,
    moderationListGate,
  } = await getSessionUserForNotifications(c, nowIso);
  if (!sessionUser) {
    return c.json({ error: '请先登录' }, 401);
  }

  const requesterId = c.req.param('requesterId');
  if (!requesterId || requesterId === sessionUser.id) {
    return c.json({ error: '无效的关注申请用户' }, 400);
  }

  // Batch bidirectional block check and pending request deletion together:
  // both blocked and non-blocked paths delete the pending follow_request row.
  const [blockRes, delRes] = await c.env.DB.batch([
    c.env.DB.prepare(
      `SELECT 1 AS blocked
       WHERE EXISTS (
         SELECT 1 FROM user_blocks WHERE blocker_id = ? AND blocked_id = ?
       ) OR EXISTS (
         SELECT 1 FROM user_blocks WHERE blocker_id = ? AND blocked_id = ?
       )`,
    ).bind(sessionUser.id, requesterId, requesterId, sessionUser.id),
    c.env.DB.prepare(
      'DELETE FROM follow_requests WHERE requester_id = ? AND target_id = ?',
    ).bind(requesterId, sessionUser.id),
  ]);

  if ((blockRes.results?.length ?? 0) > 0) {
    return c.json({ error: '由于拉黑限制，无法批准该关注申请' }, 403);
  }

  const requestExisted = Boolean(
    delRes.meta.changes && delRes.meta.changes > 0,
  );
  let newlyFollowed = false;

  if (requestExisted) {
    const insRes = await c.env.DB.prepare(
      'INSERT OR IGNORE INTO user_follows (follower_id, following_id, created_at) VALUES (?, ?, ?)',
    )
      .bind(requesterId, sessionUser.id, nowIso)
      .run();

    if (insRes.meta.changes && insRes.meta.changes > 0) {
      newlyFollowed = true;
    }
  }

  const finalizeStatements: D1PreparedStatement[] = [];
  if (newlyFollowed) {
    finalizeStatements.push(
      c.env.DB.prepare(
        'UPDATE users SET followers_count = followers_count + 1 WHERE id = ?',
      ).bind(sessionUser.id),
    );
  }
  finalizeStatements.push(
    c.env.DB.prepare(
      `UPDATE notifications
       SET is_read = 1
       WHERE recipient_id = ? AND actor_id = ? AND type = 'follow_request' AND is_read = 0`,
    ).bind(sessionUser.id, requesterId),
  );
  const followersIdx = finalizeStatements.length;
  finalizeStatements.push(
    c.env.DB.prepare(
      'SELECT COUNT(*) AS cnt FROM user_follows WHERE following_id = ?',
    ).bind(sessionUser.id),
  );
  const pendingIdx = finalizeStatements.length;
  finalizeStatements.push(
    buildPendingFollowRequestsCountStatement(c.env.DB, sessionUser.id),
  );
  const unreadIdx = finalizeStatements.length;
  finalizeStatements.push(
    buildNotificationsUnreadByTypeStatement(c.env.DB, sessionUser.id, {
      nowIso,
      hasMutedWordRules: hasNotificationMutedWords,
      hasMutedThreads,
      moderationListGate,
    }),
  );

  const finalizeResults = await c.env.DB.batch(finalizeStatements);
  const followersRes = finalizeResults[followersIdx]?.results?.[0] as
    | { cnt: number }
    | undefined;
  const pendingRes = finalizeResults[pendingIdx]?.results?.[0] as
    | { cnt: number }
    | undefined;
  const unreadByType = mapUnreadByTypeRows(
    finalizeResults[unreadIdx]?.results as UnreadByTypeRow[] | undefined,
  );

  const unreadCount = sumUnreadByType(unreadByType);

  runInBackground(
    c,
    async () => {
      const tasks: Promise<unknown>[] = [
        pushUserEvent(c.env, sessionUser.id, {
          type: 'notification:read',
          unreadCount,
          unreadByType,
          category: 'follow_request',
        }),
      ];
      if (newlyFollowed) {
        tasks.push(
          createOrUpdateNotification(c.env, {
            recipientId: requesterId,
            actorId: sessionUser.id,
            type: 'follow',
            contentPreview: '通过了你的关注申请',
          }),
        );
      }
      await Promise.allSettled(tasks);
    },
    'follow-request-approve-notifications',
  );

  return c.json({
    ok: true,
    approved: requestExisted,
    alreadyHandled: !requestExisted,
    followersCount: Number(followersRes?.cnt ?? 0),
    pendingFollowRequestsCount: Number(pendingRes?.cnt ?? 0),
    unreadCount,
    unreadByType,
  });
});

userRoutes.post('/me/follow-requests/:requesterId/reject', async (c) => {
  const nowIso = new Date().toISOString();
  const {
    user: sessionUser,
    hasNotificationMutedWords,
    hasMutedThreads,
    moderationListGate,
  } = await getSessionUserForNotifications(c, nowIso);
  if (!sessionUser) {
    return c.json({ error: '请先登录' }, 401);
  }

  const requesterId = c.req.param('requesterId');
  if (!requesterId || requesterId === sessionUser.id) {
    return c.json({ error: '无效的关注申请用户' }, 400);
  }

  const [delRes, , pendingCountRes, unreadRes] = await c.env.DB.batch([
    c.env.DB.prepare(
      'DELETE FROM follow_requests WHERE requester_id = ? AND target_id = ?',
    ).bind(requesterId, sessionUser.id),
    c.env.DB.prepare(
      `UPDATE notifications
       SET is_read = 1
       WHERE recipient_id = ? AND actor_id = ? AND type = 'follow_request' AND is_read = 0`,
    ).bind(sessionUser.id, requesterId),
    buildPendingFollowRequestsCountStatement(c.env.DB, sessionUser.id),
    buildNotificationsUnreadByTypeStatement(c.env.DB, sessionUser.id, {
      nowIso,
      hasMutedWordRules: hasNotificationMutedWords,
      hasMutedThreads,
      moderationListGate,
    }),
  ]);

  const requestExisted = Boolean(
    delRes.meta.changes && delRes.meta.changes > 0,
  );
  const pendingRes = pendingCountRes.results?.[0] as
    | { cnt: number }
    | undefined;
  const unreadByType = mapUnreadByTypeRows(
    unreadRes.results as UnreadByTypeRow[] | undefined,
  );

  const unreadCount = sumUnreadByType(unreadByType);

  runInBackground(
    c,
    () =>
      pushUserEvent(c.env, sessionUser.id, {
        type: 'notification:read',
        unreadCount,
        unreadByType,
        category: 'follow_request',
      }),
    'follow-request-reject-read-sync',
  );

  return c.json({
    ok: true,
    rejected: requestExisted,
    alreadyHandled: !requestExisted,
    pendingFollowRequestsCount: Number(pendingRes?.cnt ?? 0),
    unreadCount,
    unreadByType,
  });
});

userRoutes.delete('/me/followers/:followerId', async (c) => {
  const sessionUser = await getSessionUser(c);
  if (!sessionUser) {
    return c.json({ error: '请先登录' }, 401);
  }

  const followerId = c.req.param('followerId');
  if (!followerId || followerId === sessionUser.id) {
    return c.json({ error: '不能移除自己' }, 400);
  }

  const [, delRes, , followersCountRes] = await c.env.DB.batch([
    c.env.DB.prepare(
      `UPDATE users
       SET followers_count = MAX(
         0,
         followers_count - (
           SELECT COUNT(*) FROM user_follows WHERE follower_id = ? AND following_id = ?
         )
       )
       WHERE id = ?`,
    ).bind(followerId, sessionUser.id, sessionUser.id),
    c.env.DB.prepare(
      'DELETE FROM user_follows WHERE follower_id = ? AND following_id = ?',
    ).bind(followerId, sessionUser.id),
    c.env.DB.prepare(
      'DELETE FROM user_endorsed_accounts WHERE user_id = ? AND target_user_id = ?',
    ).bind(followerId, sessionUser.id),
    c.env.DB.prepare(
      'SELECT COUNT(*) AS cnt FROM user_follows WHERE following_id = ?',
    ).bind(sessionUser.id),
  ]);

  const removed = Boolean(delRes.meta.changes && delRes.meta.changes > 0);
  if (removed) {
    runInBackground(
      c,
      () =>
        clearUnreadFollowNotification(c.env, {
          recipientId: sessionUser.id,
          actorId: followerId,
        }),
      'user-remove-follower-notification',
    );
  }

  const followersRow = followersCountRes.results?.[0] as
    | { cnt: number }
    | undefined;

  return c.json({
    ok: true,
    removed,
    followersCount: Number(followersRow?.cnt ?? 0),
  });
});

interface FeaturedTagRow {
  tag: string;
  position: number;
  created_at: string;
  posts_count: number;
}

function serializeFeaturedTagRow(row: FeaturedTagRow): FeaturedTagItem {
  return {
    tag: row.tag,
    postsCount: Number(row.posts_count ?? 0),
    position: Number(row.position ?? 0),
    createdAt: row.created_at,
  };
}

export interface UserFeaturedTagsVisibilityOptions {
  isSelf?: boolean;
  isFollowing?: boolean;
}

export const USER_FEATURED_TAG_SUGGESTIONS_SQL = `SELECT uts.tag,
            uts.total_posts_count AS posts_count,
            uts.last_used_at
     FROM user_tag_stats uts
     WHERE uts.author_id = ?
       AND uts.total_posts_count > 0
       AND NOT EXISTS (
         SELECT 1 FROM user_featured_tags uft
         WHERE uft.user_id = uts.author_id
           AND LOWER(uft.tag) = LOWER(uts.tag)
       )
     ORDER BY uts.total_posts_count DESC, uts.last_used_at DESC, uts.tag ASC
     LIMIT ?`;

export const USER_CANONICAL_TAG_SQL = `SELECT uts.tag
       FROM user_tag_stats uts
       WHERE uts.author_id = ?
         AND LOWER(uts.tag) = LOWER(?)
         AND uts.total_posts_count > 0
       ORDER BY uts.total_posts_count DESC, uts.last_used_at DESC, uts.tag ASC
       LIMIT 1`;

export function buildUserFeaturedTagsQuery(
  targetId: string,
  viewerId: string | null,
  options?: UserFeaturedTagsVisibilityOptions,
): { sql: string; params: string[] } {
  const isSelf = Boolean(
    options?.isSelf || (viewerId !== null && viewerId === targetId),
  );
  const isFollowing = options?.isFollowing;

  if (isSelf || isFollowing === true) {
    // Author or confirmed follower sees all posts by targetId via pre-aggregated total_posts_count.
    return {
      sql: `SELECT uft.tag,
                   uft.position,
                   uft.created_at,
                   COALESCE(uts.total_posts_count, 0) AS posts_count
            FROM user_featured_tags uft
            LEFT JOIN user_tag_stats uts
              ON uts.author_id = uft.user_id
             AND uts.tag = uft.tag
            WHERE uft.user_id = ?
            ORDER BY uft.position ASC, uft.created_at ASC, uft.tag ASC`,
      params: [targetId],
    };
  }

  if (!viewerId) {
    // Anonymous visitors see public and unlisted posts via pre-aggregated public_unlisted_posts_count.
    return {
      sql: `SELECT uft.tag,
                   uft.position,
                   uft.created_at,
                   COALESCE(uts.public_unlisted_posts_count, 0) AS posts_count
            FROM user_featured_tags uft
            LEFT JOIN user_tag_stats uts
              ON uts.author_id = uft.user_id
             AND uts.tag = uft.tag
            WHERE uft.user_id = ?
            ORDER BY uft.position ASC, uft.created_at ASC, uft.tag ASC`,
      params: [targetId],
    };
  }

  if (isFollowing === false) {
    // Confirmed non-follower: baseline public+unlisted count plus targeted followers-only mentions
    // driven by post_mentions (idx_post_mentions_user_created) -> posts PK -> post_tags PK.
    return {
      sql: `SELECT uft.tag,
                   uft.position,
                   uft.created_at,
                   COALESCE(uts.public_unlisted_posts_count, 0) + COUNT(pt_m.post_id) AS posts_count
            FROM user_featured_tags uft
            LEFT JOIN user_tag_stats uts
              ON uts.author_id = uft.user_id
             AND uts.tag = uft.tag
            LEFT JOIN post_mentions pm_vis
              ON pm_vis.mentioned_user_id = ?
            LEFT JOIN posts p_vis
              ON p_vis.id = pm_vis.post_id
             AND p_vis.author_id = ?
             AND p_vis.visibility = 'followers'
            LEFT JOIN post_tags pt_m
              ON pt_m.post_id = p_vis.id
             AND pt_m.tag = uft.tag
            WHERE uft.user_id = ?
            GROUP BY uft.position, uft.created_at, uft.tag
            ORDER BY uft.position ASC, uft.created_at ASC, uft.tag ASC`,
      params: [viewerId, targetId, targetId],
    };
  }

  // Logged-in viewer with unknown follow state: if following, use total_posts_count;
  // otherwise use public_unlisted_posts_count plus targeted followers-only mentions.
  return {
    sql: `SELECT uft.tag,
                 uft.position,
                 uft.created_at,
                 CASE
                   WHEN uf_vis.follower_id IS NOT NULL THEN COALESCE(uts.total_posts_count, 0)
                   ELSE COALESCE(uts.public_unlisted_posts_count, 0) + COUNT(pt_m.post_id)
                 END AS posts_count
          FROM user_featured_tags uft
          LEFT JOIN user_tag_stats uts
            ON uts.author_id = uft.user_id
           AND uts.tag = uft.tag
          LEFT JOIN user_follows uf_vis
            ON uf_vis.follower_id = ?
           AND uf_vis.following_id = uft.user_id
          LEFT JOIN post_mentions pm_vis
            ON uf_vis.follower_id IS NULL
           AND pm_vis.mentioned_user_id = ?
          LEFT JOIN posts p_vis
            ON p_vis.id = pm_vis.post_id
           AND p_vis.author_id = ?
           AND p_vis.visibility = 'followers'
          LEFT JOIN post_tags pt_m
            ON pt_m.post_id = p_vis.id
           AND pt_m.tag = uft.tag
          WHERE uft.user_id = ?
          GROUP BY uft.position, uft.created_at, uft.tag
          ORDER BY uft.position ASC, uft.created_at ASC, uft.tag ASC`,
    params: [viewerId, viewerId, targetId, targetId],
  };
}

export function buildUserFeaturedTagsStatement(
  db: D1Database,
  targetId: string,
  viewerId: string | null,
  options?: UserFeaturedTagsVisibilityOptions,
): D1PreparedStatement {
  const { sql, params } = buildUserFeaturedTagsQuery(
    targetId,
    viewerId,
    options,
  );
  return db.prepare(sql).bind(...params);
}

async function listUserFeaturedTags(
  db: D1Database,
  targetId: string,
  viewerId: string | null,
  options?: UserFeaturedTagsVisibilityOptions,
): Promise<FeaturedTagItem[]> {
  const res = await buildUserFeaturedTagsStatement(
    db,
    targetId,
    viewerId,
    options,
  ).all<FeaturedTagRow>();
  return (res.results ?? []).map(serializeFeaturedTagRow);
}

userRoutes.get('/me/featured-tags', async (c) => {
  const sessionUser = await getSessionUser(c);
  if (!sessionUser) {
    return c.json({ error: '请先登录' }, 401);
  }

  const featuredTags = await listUserFeaturedTags(
    c.env.DB,
    sessionUser.id,
    sessionUser.id,
  );
  c.header('Vary', 'Cookie');
  c.header('Cache-Control', 'private, no-store');
  return c.json({
    featuredTags,
    maxLimit: MAX_FEATURED_TAGS,
  });
});

userRoutes.get('/me/featured-tags/suggestions', async (c) => {
  const sessionUser = await getSessionUser(c);
  if (!sessionUser) {
    return c.json({ error: '请先登录' }, 401);
  }

  const limitRaw = c.req.query('limit');
  const limit = limitRaw !== undefined ? Number(limitRaw) : 12;
  if (!Number.isInteger(limit) || limit < 1 || limit > 30) {
    return c.json({ error: '查询参数无效' }, 400);
  }

  const res = await c.env.DB.prepare(USER_FEATURED_TAG_SUGGESTIONS_SQL)
    .bind(sessionUser.id, limit)
    .all<{ tag: string; posts_count: number }>();

  const suggestions: FeaturedTagSuggestionItem[] = (res.results ?? []).map(
    (row) => ({
      tag: row.tag,
      postsCount: Number(row.posts_count ?? 0),
    }),
  );

  c.header('Vary', 'Cookie');
  c.header('Cache-Control', 'private, no-store');
  return c.json({ suggestions });
});

userRoutes.post('/me/featured-tags', async (c) => {
  const sessionUser = await getSessionUser(c);
  if (!sessionUser) {
    return c.json({ error: '请先登录' }, 401);
  }

  const body = await c.req
    .json<{ tag?: string }>()
    .catch(() => ({}) as { tag?: string });
  const normalized = normalizeFeaturedTagInput(
    typeof body.tag === 'string' ? body.tag : '',
  );
  if (!normalized.ok) {
    return c.json({ error: normalized.error ?? '话题名称无效' }, 400);
  }

  const [existingRes, canonicalRes] = await c.env.DB.batch([
    c.env.DB.prepare(
      `SELECT tag, position
       FROM user_featured_tags
       WHERE user_id = ?
       ORDER BY position ASC, created_at ASC, tag ASC`,
    ).bind(sessionUser.id),
    c.env.DB.prepare(USER_CANONICAL_TAG_SQL).bind(
      sessionUser.id,
      normalized.tag,
    ),
  ]);

  const existingRows = (existingRes.results ?? []) as Array<{
    tag: string;
    position: number;
  }>;
  const lowerTarget = normalized.tag.toLowerCase();
  if (existingRows.some((row) => row.tag.toLowerCase() === lowerTarget)) {
    return c.json({ error: '该话题已在精选列表中' }, 409);
  }
  if (existingRows.length >= MAX_FEATURED_TAGS) {
    return c.json(
      { error: `最多只能添加 ${MAX_FEATURED_TAGS} 个精选话题` },
      400,
    );
  }

  const canonicalTagRow = canonicalRes.results?.[0] as
    | { tag: string }
    | undefined;
  const finalTag = canonicalTagRow?.tag || normalized.tag;
  const nextPosition =
    existingRows.reduce((maxPos, row) => Math.max(maxPos, row.position), -1) +
    1;
  const nowIso = new Date().toISOString();

  try {
    await c.env.DB.prepare(
      `INSERT INTO user_featured_tags (user_id, tag, position, created_at)
       VALUES (?, ?, ?, ?)`,
    )
      .bind(sessionUser.id, finalTag, nextPosition, nowIso)
      .run();
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes('UNIQUE') || msg.includes('PRIMARY KEY')) {
      return c.json({ error: '该话题已在精选列表中' }, 409);
    }
    throw err;
  }

  const featuredTags = await listUserFeaturedTags(
    c.env.DB,
    sessionUser.id,
    sessionUser.id,
  );
  const created =
    featuredTags.find(
      (item) => item.tag.toLowerCase() === finalTag.toLowerCase(),
    ) ?? null;

  return c.json(
    {
      ok: true,
      featuredTag: created,
      featuredTags,
    },
    201,
  );
});

userRoutes.put('/me/featured-tags/order', async (c) => {
  const sessionUser = await getSessionUser(c);
  if (!sessionUser) {
    return c.json({ error: '请先登录' }, 401);
  }

  const body = await c.req
    .json<{ tags?: unknown }>()
    .catch(() => ({}) as { tags?: unknown });
  if (!Array.isArray(body.tags)) {
    return c.json({ error: '排序参数无效' }, 400);
  }

  const existingRes = await c.env.DB.prepare(
    `SELECT tag
     FROM user_featured_tags
     WHERE user_id = ?
     ORDER BY position ASC, created_at ASC, tag ASC`,
  )
    .bind(sessionUser.id)
    .all<{ tag: string }>();
  const existingTags = (existingRes.results ?? []).map((r) => r.tag);
  const existingByLower = new Map(
    existingTags.map((tag) => [tag.toLowerCase(), tag]),
  );

  const ordered: string[] = [];
  const seen = new Set<string>();
  for (const raw of body.tags) {
    if (typeof raw !== 'string') continue;
    const key = raw.trim().replace(/^#+/, '').toLowerCase();
    const matched = existingByLower.get(key);
    if (matched && !seen.has(key)) {
      seen.add(key);
      ordered.push(matched);
    }
  }
  for (const tag of existingTags) {
    const key = tag.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      ordered.push(tag);
    }
  }

  if (ordered.length > 0) {
    const updateStmts = ordered.map((tag, idx) =>
      c.env.DB.prepare(
        `UPDATE user_featured_tags
         SET position = ?
         WHERE user_id = ? AND tag = ?`,
      ).bind(idx, sessionUser.id, tag),
    );
    await c.env.DB.batch(updateStmts);
  }

  const featuredTags = await listUserFeaturedTags(
    c.env.DB,
    sessionUser.id,
    sessionUser.id,
  );
  return c.json({ ok: true, featuredTags });
});

userRoutes.delete('/me/featured-tags/:tag', async (c) => {
  const sessionUser = await getSessionUser(c);
  if (!sessionUser) {
    return c.json({ error: '请先登录' }, 401);
  }

  const rawTag = (c.req.param('tag') || '').trim().replace(/^#+/, '').trim();
  if (!rawTag) {
    return c.json({ error: '话题名称无效' }, 400);
  }

  const delRes = await c.env.DB.prepare(
    `DELETE FROM user_featured_tags
     WHERE user_id = ? AND LOWER(tag) = LOWER(?)`,
  )
    .bind(sessionUser.id, rawTag)
    .run();

  if (!delRes.meta.changes || delRes.meta.changes === 0) {
    return c.json({ error: '精选话题不存在' }, 404);
  }

  const featuredTags = await listUserFeaturedTags(
    c.env.DB,
    sessionUser.id,
    sessionUser.id,
  );
  return c.json({ ok: true, featuredTags });
});

interface EndorsedAccountRow {
  id: string;
  nickname: string;
  avatar_seed: string;
  avatar_url: string;
  bio: string;
  is_official: number;
  official_badge: string;
  official_handle: string;
  is_private: number;
  is_following: number;
  has_requested_follow: number;
  position: number;
  created_at: string;
}

function serializeEndorsedAccountRow(
  row: EndorsedAccountRow,
  includeViewerRelation: boolean,
): EndorsedAccountItem {
  const isOfficial = Boolean(row.is_official);
  const isFollowing = includeViewerRelation ? Boolean(row.is_following) : false;
  const hasRequestedFollow =
    includeViewerRelation && !isFollowing
      ? Boolean(row.has_requested_follow)
      : false;
  return {
    id: row.id,
    nickname: row.nickname,
    avatarSeed: row.avatar_seed,
    avatarUrl: row.avatar_url ?? '',
    bio: row.bio ?? '',
    isOfficial,
    ...(isOfficial
      ? {
          officialBadge: row.official_badge || '官方',
          ...(row.official_handle ? { handle: row.official_handle } : {}),
        }
      : {}),
    isPrivate: Boolean(row.is_private),
    ...(includeViewerRelation
      ? {
          isFollowing,
          hasRequestedFollow,
          followRequestStatus: hasRequestedFollow ? 'pending' : 'none',
        }
      : {}),
    position: Number(row.position ?? 0),
    createdAt: row.created_at,
  };
}

export function buildUserEndorsedAccountsStatement(
  db: D1Database,
  targetId: string,
  viewerId: string | null,
): D1PreparedStatement {
  const params: Array<string | number> = [];
  let viewerRelSelect =
    '0 AS is_following,\n              0 AS has_requested_follow';
  if (viewerId) {
    viewerRelSelect = `EXISTS(
                SELECT 1
                FROM user_follows uf_v
                WHERE uf_v.follower_id = ?
                  AND uf_v.following_id = u.id
              ) AS is_following,
              EXISTS(
                SELECT 1
                FROM follow_requests fr_v
                WHERE fr_v.requester_id = ?
                  AND fr_v.target_id = u.id
              ) AS has_requested_follow`;
    params.push(viewerId, viewerId);
  }

  const whereClauses: string[] = ['uea.user_id = ?', "u.status = 'active'"];
  params.push(targetId);

  if (viewerId) {
    const blockFilter = buildBidirectionalBlockFilter('u.id', viewerId);
    whereClauses.push(...blockFilter.clauses);
    params.push(...blockFilter.params);
  } else {
    whereClauses.push('COALESCE(u.hide_from_logged_out, 0) = 0');
  }

  params.push(MAX_ENDORSED_ACCOUNTS);

  const sql = `SELECT u.id,
              u.nickname,
              u.avatar_seed,
              COALESCE(up.avatar_url, '') AS avatar_url,
              COALESCE(up.bio, '') AS bio,
              CASE WHEN oa.user_id IS NOT NULL THEN 1 ELSE 0 END AS is_official,
              COALESCE(oa.badge_label, '') AS official_badge,
              COALESCE(oa.handle, '') AS official_handle,
              COALESCE(u.is_private, 0) AS is_private,
              ${viewerRelSelect},
              uea.position,
              uea.created_at
       FROM user_endorsed_accounts uea
       JOIN users u ON u.id = uea.target_user_id
       LEFT JOIN user_profiles up ON up.user_id = u.id
       LEFT JOIN official_accounts oa ON oa.user_id = u.id
       WHERE ${whereClauses.join('\n         AND ')}
       ORDER BY uea.position ASC, uea.created_at ASC, uea.target_user_id ASC
       LIMIT ?`;

  return db.prepare(sql).bind(...params);
}

async function listUserEndorsedAccounts(
  db: D1Database,
  targetId: string,
  viewerId: string | null,
): Promise<EndorsedAccountItem[]> {
  const res = await buildUserEndorsedAccountsStatement(
    db,
    targetId,
    viewerId,
  ).all<EndorsedAccountRow>();
  const includeViewerRelation = Boolean(viewerId);
  return (res.results ?? []).map((row) =>
    serializeEndorsedAccountRow(row, includeViewerRelation),
  );
}

userRoutes.get('/me/endorsements', async (c) => {
  const sessionUser = await getSessionUser(c);
  if (!sessionUser) {
    return c.json({ error: '请先登录' }, 401);
  }

  const endorsedAccounts = await listUserEndorsedAccounts(
    c.env.DB,
    sessionUser.id,
    sessionUser.id,
  );
  c.header('Vary', 'Cookie');
  c.header('Cache-Control', 'private, no-store');
  return c.json({
    endorsedAccounts,
    endorsedAccountsCount: endorsedAccounts.length,
    maxLimit: MAX_ENDORSED_ACCOUNTS,
  });
});

userRoutes.put('/me/endorsements/order', async (c) => {
  const sessionUser = await getSessionUser(c);
  if (!sessionUser) {
    return c.json({ error: '请先登录' }, 401);
  }

  const body = await c.req
    .json<{ targetUserIds?: unknown }>()
    .catch(() => ({}) as { targetUserIds?: unknown });
  if (!Array.isArray(body.targetUserIds)) {
    return c.json({ error: '排序参数无效' }, 400);
  }

  const existingRes = await c.env.DB.prepare(
    `SELECT target_user_id
     FROM user_endorsed_accounts
     WHERE user_id = ?
     ORDER BY position ASC, created_at ASC, target_user_id ASC`,
  )
    .bind(sessionUser.id)
    .all<{ target_user_id: string }>();
  const existingIds = (existingRes.results ?? []).map((r) => r.target_user_id);
  const existingSet = new Set(existingIds);

  const ordered: string[] = [];
  const seen = new Set<string>();
  for (const raw of body.targetUserIds) {
    if (typeof raw !== 'string') continue;
    const id = raw.trim();
    if (existingSet.has(id) && !seen.has(id)) {
      seen.add(id);
      ordered.push(id);
    }
  }
  for (const id of existingIds) {
    if (!seen.has(id)) {
      seen.add(id);
      ordered.push(id);
    }
  }

  if (ordered.length > 0) {
    const updateStmts = ordered.map((targetUserId, idx) =>
      c.env.DB.prepare(
        `UPDATE user_endorsed_accounts
         SET position = ?
         WHERE user_id = ? AND target_user_id = ?`,
      ).bind(idx, sessionUser.id, targetUserId),
    );
    await c.env.DB.batch(updateStmts);
  }

  const endorsedAccounts = await listUserEndorsedAccounts(
    c.env.DB,
    sessionUser.id,
    sessionUser.id,
  );
  c.header('Vary', 'Cookie');
  c.header('Cache-Control', 'private, no-store');
  return c.json({
    ok: true,
    endorsedAccounts,
    endorsedAccountsCount: endorsedAccounts.length,
  });
});

userRoutes.get('/:id/endorsements', async (c) => {
  const sessionUser = await getSessionUser(c);
  const rawId = c.req.param('id');
  if (rawId === 'me' && !sessionUser) {
    return c.json({ error: '请先登录' }, 401);
  }
  const targetId = rawId === 'me' && sessionUser ? sessionUser.id : rawId;
  const isSelf = Boolean(sessionUser && sessionUser.id === targetId);

  const targetUser = await c.env.DB.prepare(
    `SELECT id, COALESCE(is_private, 0) AS is_private, COALESCE(hide_from_logged_out, 0) AS hide_from_logged_out
     FROM users
     WHERE id = ? AND status = 'active'
     LIMIT 1`,
  )
    .bind(targetId)
    .first<{ id: string; is_private: number; hide_from_logged_out: number }>();

  if (!targetUser) {
    return c.json({ error: '用户不存在' }, 404);
  }

  c.header('Vary', 'Cookie');
  c.header('Cache-Control', 'private, no-store');

  if (!sessionUser && targetUser.hide_from_logged_out) {
    return c.json({
      endorsedAccounts: [],
      endorsedAccountsCount: 0,
      maxLimit: MAX_ENDORSED_ACCOUNTS,
      restrictedForLoggedOut: true,
    });
  }

  if (!isSelf && sessionUser) {
    const [blocked, followRow] = await Promise.all([
      hasBlockBetween(c.env.DB, sessionUser.id, targetId),
      targetUser.is_private
        ? c.env.DB.prepare(
            'SELECT 1 AS ok FROM user_follows WHERE follower_id = ? AND following_id = ? LIMIT 1',
          )
            .bind(sessionUser.id, targetId)
            .first<{ ok: number }>()
        : Promise.resolve({ ok: 1 }),
    ]);

    if (blocked || (Boolean(targetUser.is_private) && !followRow?.ok)) {
      return c.json({
        endorsedAccounts: [],
        endorsedAccountsCount: 0,
        maxLimit: MAX_ENDORSED_ACCOUNTS,
      });
    }
  } else if (!isSelf && targetUser.is_private) {
    return c.json({
      endorsedAccounts: [],
      endorsedAccountsCount: 0,
      maxLimit: MAX_ENDORSED_ACCOUNTS,
    });
  }

  const endorsedAccounts = await listUserEndorsedAccounts(
    c.env.DB,
    targetId,
    sessionUser?.id ?? null,
  );
  return c.json({
    endorsedAccounts,
    endorsedAccountsCount: endorsedAccounts.length,
    maxLimit: MAX_ENDORSED_ACCOUNTS,
  });
});

userRoutes.post('/:id/endorse', async (c) => {
  const sessionUser = await getSessionUser(c);
  if (!sessionUser) {
    return c.json({ error: '请先登录后再推荐账号' }, 401);
  }

  const targetId = c.req.param('id');
  if (targetId === 'me' || targetId === sessionUser.id) {
    return c.json({ error: '不能推荐自己的账号' }, 400);
  }

  const [targetUserRes, followRes, existingRes] = await c.env.DB.batch([
    c.env.DB.prepare(
      `SELECT id FROM users WHERE id = ? AND status = 'active' LIMIT 1`,
    ).bind(targetId),
    c.env.DB.prepare(
      'SELECT 1 AS ok FROM user_follows WHERE follower_id = ? AND following_id = ? LIMIT 1',
    ).bind(sessionUser.id, targetId),
    c.env.DB.prepare(
      `SELECT target_user_id, position
       FROM user_endorsed_accounts
       WHERE user_id = ?
       ORDER BY position ASC, created_at ASC, target_user_id ASC`,
    ).bind(sessionUser.id),
  ]);

  if (!targetUserRes.results?.[0]) {
    return c.json({ error: '目标用户不存在' }, 404);
  }

  if (await hasBlockBetween(c.env.DB, sessionUser.id, targetId)) {
    return c.json({ error: '由于隐私或安全限制，无法推荐该账号' }, 403);
  }

  if (!followRes.results?.[0]) {
    return c.json({ error: '请先关注该账号后再推荐到主页' }, 400);
  }

  const existingRows = (existingRes.results ?? []) as Array<{
    target_user_id: string;
    position: number;
  }>;
  if (existingRows.some((row) => row.target_user_id === targetId)) {
    return c.json({ error: '该账号已在你的推荐列表中' }, 409);
  }
  if (existingRows.length >= MAX_ENDORSED_ACCOUNTS) {
    return c.json(
      { error: `最多只能推荐 ${MAX_ENDORSED_ACCOUNTS} 个账号` },
      400,
    );
  }

  const nextPosition =
    existingRows.reduce((maxPos, row) => Math.max(maxPos, row.position), -1) +
    1;
  const nowIso = new Date().toISOString();

  try {
    await c.env.DB.prepare(
      `INSERT INTO user_endorsed_accounts (user_id, target_user_id, position, created_at)
       VALUES (?, ?, ?, ?)`,
    )
      .bind(sessionUser.id, targetId, nextPosition, nowIso)
      .run();
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes('UNIQUE') || msg.includes('PRIMARY KEY')) {
      return c.json({ error: '该账号已在你的推荐列表中' }, 409);
    }
    throw err;
  }

  const endorsedAccounts = await listUserEndorsedAccounts(
    c.env.DB,
    sessionUser.id,
    sessionUser.id,
  );
  const created = endorsedAccounts.find((item) => item.id === targetId) ?? null;

  c.header('Vary', 'Cookie');
  c.header('Cache-Control', 'private, no-store');
  return c.json(
    {
      ok: true,
      isEndorsedByMe: true,
      endorsedAccount: created,
      endorsedAccounts,
      endorsedAccountsCount: endorsedAccounts.length,
    },
    201,
  );
});

userRoutes.delete('/:id/endorse', async (c) => {
  const sessionUser = await getSessionUser(c);
  if (!sessionUser) {
    return c.json({ error: '请先登录' }, 401);
  }

  const targetId = c.req.param('id');
  if (!targetId || targetId === 'me' || targetId === sessionUser.id) {
    return c.json({ error: '无效的推荐目标' }, 400);
  }

  const delRes = await c.env.DB.prepare(
    `DELETE FROM user_endorsed_accounts
     WHERE user_id = ? AND target_user_id = ?`,
  )
    .bind(sessionUser.id, targetId)
    .run();

  if (!delRes.meta.changes || delRes.meta.changes === 0) {
    return c.json({ error: '该账号不在你的推荐列表中' }, 404);
  }

  const endorsedAccounts = await listUserEndorsedAccounts(
    c.env.DB,
    sessionUser.id,
    sessionUser.id,
  );
  c.header('Vary', 'Cookie');
  c.header('Cache-Control', 'private, no-store');
  return c.json({
    ok: true,
    isEndorsedByMe: false,
    endorsedAccounts,
    endorsedAccountsCount: endorsedAccounts.length,
  });
});

userRoutes.get('/:id/card', async (c) => {
  const sessionUser = await getSessionUser(c);
  const rawId = c.req.param('id');
  if (rawId === 'me' && !sessionUser) {
    return c.json({ error: '请先登录' }, 401);
  }
  const targetId = rawId === 'me' && sessionUser ? sessionUser.id : rawId;

  const isSelf = Boolean(sessionUser && sessionUser.id === targetId);
  const checkFollowRel = Boolean(sessionUser && !isSelf);

  const statements: D1PreparedStatement[] = [
    c.env.DB.prepare(
      `SELECT u.id, u.nickname, u.avatar_seed,
              COALESCE(up.avatar_url, '') AS avatar_url,
              COALESCE(up.bio, '') AS bio,
              COALESCE(u.is_bot, 0) AS is_bot,
              COALESCE(u.is_private, 0) AS is_private,
              COALESCE(u.hide_collections, 0) AS hide_collections,
              COALESCE(u.hide_from_logged_out, 0) AS hide_from_logged_out,
              CASE WHEN oa.user_id IS NOT NULL THEN 1 ELSE 0 END AS is_official,
              COALESCE(oa.badge_label, '') AS official_badge,
              COALESCE(oa.handle, '') AS official_handle,
              (SELECT COUNT(*) FROM user_follows WHERE follower_id = u.id) AS following_count,
              (SELECT COUNT(*) FROM user_follows WHERE following_id = u.id) AS followers_count
       FROM users u
       LEFT JOIN user_profiles up ON up.user_id = u.id
       LEFT JOIN official_accounts oa ON oa.user_id = u.id
       WHERE u.id = ? AND u.status = 'active'
       LIMIT 1`,
    ).bind(targetId),
    buildUserPostsCountStatement(
      c.env.DB,
      targetId,
      sessionUser?.id ?? null,
      isSelf,
    ),
  ];

  let relationIdx = -1;
  let knownFollowersIdx = -1;
  if (checkFollowRel && sessionUser) {
    relationIdx = statements.length;
    statements.push(
      buildViewerRelationStatement(c.env.DB, sessionUser.id, targetId, {
        includeMute: false,
      }),
    );
    knownFollowersIdx = statements.length;
    statements.push(
      buildKnownFollowersPreviewStatement(c.env.DB, sessionUser.id, targetId),
    );
  }

  const batchResults = await c.env.DB.batch(statements);
  const row =
    (batchResults[0]?.results?.[0] as UserHoverCardRow | undefined) ?? null;

  if (!row) {
    return c.json({ error: '用户不存在' }, 404);
  }

  c.header('Vary', 'Cookie');
  c.header('Cache-Control', 'private, no-store');

  if (!sessionUser && row.hide_from_logged_out) {
    return c.json(
      {
        error: '该用户已设置对未登录访客隐藏主页与动态，请登录后查看',
        requiresAuth: true,
        restrictedForLoggedOut: true,
      },
      403,
    );
  }

  const postsRow = batchResults[1]?.results?.[0] as { cnt: number } | undefined;
  const relationRow =
    relationIdx >= 0
      ? (batchResults[relationIdx]?.results?.[0] as
          | ViewerRelationRow
          | undefined)
      : undefined;
  const knownFollowersRows =
    knownFollowersIdx >= 0
      ? ((batchResults[knownFollowersIdx]?.results ??
          []) as KnownFollowerPreviewRow[])
      : [];

  const isOfficial = Boolean(row.is_official);
  const {
    isBlockedByMe,
    hasBlockedMe,
    hasBlock,
    isFollowing,
    followsYou,
    isMutualFollow,
    hasRequestedFollow,
  } = deriveViewerProfileRelation(relationRow, {
    isSelf,
    maskFollowingWhenBlocked: true,
  });
  const cardHideCollections = Boolean(row.hide_collections);
  const { knownFollowersCount, knownFollowers } = mapKnownFollowersSummary(
    knownFollowersRows,
    checkFollowRel && !hasBlock && !(cardHideCollections && !isSelf),
  );

  const userPayload: Record<string, unknown> = {
    id: row.id,
    nickname: row.nickname,
    avatarSeed: row.avatar_seed,
    avatarUrl: row.avatar_url ?? '',
    bio: row.bio ?? '',
    isBot: Boolean(row.is_bot),
    isOfficial,
    ...(isOfficial
      ? {
          officialBadge: row.official_badge || '官方',
          ...(row.official_handle ? { handle: row.official_handle } : {}),
        }
      : {}),
    isPrivate: Boolean(row.is_private),
    hideCollections: cardHideCollections,
    hideFromLoggedOut: Boolean(row.hide_from_logged_out),
    postsCount: hasBlock ? 0 : Number(postsRow?.cnt ?? 0),
    followingCount: Number(row.following_count ?? 0),
    followersCount: Number(row.followers_count ?? 0),
    isFollowing,
    ...(!isSelf
      ? {
          hasRequestedFollow,
          followRequestStatus: hasRequestedFollow ? 'pending' : 'none',
        }
      : {}),
    followsYou,
    isMutualFollow,
    knownFollowersCount,
    knownFollowers,
    isBlockedByMe,
    hasBlockedMe,
    ...(checkFollowRel
      ? {
          privateNote: relationRow?.private_note ?? '',
        }
      : {}),
    isSelf,
  };

  c.header('Vary', 'Cookie');
  c.header('Cache-Control', 'private, no-store');
  return c.json({ user: userPayload });
});

userRoutes.get('/:id', async (c) => {
  const sessionUser = await getSessionUser(c);
  const rawId = c.req.param('id');
  if (rawId === 'me' && !sessionUser) {
    return c.json({ error: '请先登录' }, 401);
  }
  const targetId = rawId === 'me' && sessionUser ? sessionUser.id : rawId;

  const isSelf = Boolean(sessionUser && sessionUser.id === targetId);
  const checkFollowRel = Boolean(sessionUser && !isSelf);
  const profileVisFilter = buildViewerPostVisibilityCondition(
    sessionUser?.id ?? null,
  );

  const statements: D1PreparedStatement[] = [
    c.env.DB.prepare(
      `SELECT u.id, u.email, u.nickname, u.avatar_seed, u.created_at,
              COALESCE(up.avatar_url, '') AS avatar_url,
              COALESCE(up.bio, '') AS bio,
              COALESCE(up.banner_url, '') AS banner_url,
              COALESCE(up.links_json, '[]') AS links_json,
              COALESCE(up.dm_policy, 'everyone') AS dm_policy,
              pp.id AS pinned_post_id,
              pp.visibility AS pinned_post_visibility,
              COALESCE(u.is_bot, 0) AS is_bot,
              COALESCE(u.is_private, 0) AS is_private,
              COALESCE(u.hide_collections, 0) AS hide_collections,
              COALESCE(u.noindex, 0) AS noindex,
              COALESCE(u.hide_from_logged_out, 0) AS hide_from_logged_out,
              COALESCE(u.post_subscription_policy, 'followers') AS post_subscription_policy,
              CASE WHEN oa.user_id IS NOT NULL THEN 1 ELSE 0 END AS is_official,
              COALESCE(oa.badge_label, '') AS official_badge,
              COALESCE(oa.handle, '') AS official_handle
       FROM users u
       LEFT JOIN user_profiles up ON up.user_id = u.id
       LEFT JOIN posts pp ON pp.id = up.pinned_post_id AND pp.author_id = u.id
       LEFT JOIN official_accounts oa ON oa.user_id = u.id
       WHERE u.id = ? AND u.status = 'active'
       LIMIT 1`,
    ).bind(targetId),
    buildUserPostsCountStatement(
      c.env.DB,
      targetId,
      sessionUser?.id ?? null,
      isSelf,
    ),
    c.env.DB.prepare(
      'SELECT COUNT(*) AS cnt FROM user_follows WHERE follower_id = ?',
    ).bind(targetId),
    c.env.DB.prepare(
      'SELECT COUNT(*) AS cnt FROM user_follows WHERE following_id = ?',
    ).bind(targetId),
    c.env.DB.prepare(
      `SELECT COUNT(*) AS cnt
       FROM post_likes pl
       JOIN posts p ON p.id = pl.post_id
       WHERE pl.user_id = ?
         AND ${profileVisFilter.clause}`,
    ).bind(targetId, ...profileVisFilter.params),
    c.env.DB.prepare(
      `SELECT COUNT(*) AS cnt
       FROM comments cm
       JOIN posts p ON p.id = cm.post_id
       WHERE cm.author_id = ?
         AND ${profileVisFilter.clause}`,
    ).bind(targetId, ...profileVisFilter.params),
    c.env.DB.prepare(
      `${MATCHED_REPLIES_CTE}
SELECT COUNT(*) AS cnt
FROM matched_replies mr
JOIN comment_replies cr ON cr.id = mr.id
JOIN comments cm ON cm.id = cr.comment_id
JOIN posts p ON p.id = cr.post_id
WHERE ${profileVisFilter.clause}`,
    ).bind(targetId, targetId, targetId, ...profileVisFilter.params),
  ];

  const mediaIdx = statements.length;
  statements.push(
    c.env.DB.prepare(
      `SELECT COUNT(*) AS cnt
       FROM posts p
       WHERE p.author_id = ?
         AND ${POST_HAS_MEDIA_CONDITION}
         AND ${profileVisFilter.clause}`,
    ).bind(targetId, ...profileVisFilter.params),
  );

  const starterPacksIdx = statements.length;
  statements.push(
    c.env.DB.prepare(
      'SELECT COUNT(*) AS cnt FROM starter_packs WHERE owner_id = ?',
    ).bind(targetId),
  );

  const publicListsIdx = statements.length;
  statements.push(
    c.env.DB.prepare(
      "SELECT COUNT(*) AS cnt FROM user_lists WHERE owner_id = ? AND visibility = 'public'",
    ).bind(targetId),
  );

  const featuredTagsIdx = statements.length;
  statements.push(
    buildUserFeaturedTagsStatement(
      c.env.DB,
      targetId,
      sessionUser?.id ?? null,
      { isSelf },
    ),
  );

  const endorsedAccountsIdx = statements.length;
  statements.push(
    buildUserEndorsedAccountsStatement(
      c.env.DB,
      targetId,
      sessionUser?.id ?? null,
    ),
  );

  const pinnedPostsIdx = statements.length;
  statements.push(
    c.env.DB.prepare(
      `SELECT upp.post_id, p.visibility
       FROM user_pinned_posts upp
       JOIN posts p ON p.id = upp.post_id AND p.author_id = upp.user_id
       WHERE upp.user_id = ?
       ORDER BY upp.pin_order ASC, upp.pinned_at DESC`,
    ).bind(targetId),
  );

  let bookmarksIdx = -1;
  let pendingFollowRequestsIdx = -1;
  if (isSelf) {
    bookmarksIdx = statements.length;
    statements.push(
      c.env.DB.prepare(
        `SELECT COUNT(*) AS cnt
         FROM post_bookmarks pb
         JOIN posts p ON p.id = pb.post_id
         WHERE pb.user_id = ?`,
      ).bind(targetId),
    );
    pendingFollowRequestsIdx = statements.length;
    statements.push(
      buildPendingFollowRequestsCountStatement(c.env.DB, targetId),
    );
  }

  let relationIdx = -1;
  let knownFollowersIdx = -1;
  let isEndorsedByMeIdx = -1;
  if (checkFollowRel && sessionUser) {
    const nowIso = new Date().toISOString();
    relationIdx = statements.length;
    statements.push(
      buildViewerRelationStatement(c.env.DB, sessionUser.id, targetId, {
        includeMute: true,
        nowIso,
      }),
    );
    knownFollowersIdx = statements.length;
    statements.push(
      buildKnownFollowersPreviewStatement(c.env.DB, sessionUser.id, targetId),
    );
    isEndorsedByMeIdx = statements.length;
    statements.push(
      c.env.DB.prepare(
        'SELECT 1 AS ok FROM user_endorsed_accounts WHERE user_id = ? AND target_user_id = ? LIMIT 1',
      ).bind(sessionUser.id, targetId),
    );
  }

  const batchResults = await c.env.DB.batch(statements);
  const row =
    (batchResults[0]?.results?.[0] as UserProfileRow | undefined) ?? null;

  if (!row) {
    return c.json({ error: '用户不存在' }, 404);
  }

  c.header('Vary', 'Cookie');
  c.header('Cache-Control', 'private, no-store');

  if (!sessionUser && row.hide_from_logged_out) {
    return c.json({
      user: {
        id: row.id,
        nickname: row.nickname,
        avatarSeed: row.avatar_seed,
        avatarUrl: '',
        bio: '',
        bannerUrl: '',
        links: [],
        pinnedPostId: null,
        pinnedPostIds: [],
        isBot: false,
        isOfficial: false,
        createdAt: '',
        postsCount: 0,
        mediaCount: 0,
        followingCount: 0,
        followersCount: 0,
        likesCount: 0,
        commentsCount: 0,
        repliesCount: 0,
        starterPacksCount: 0,
        publicListsCount: 0,
        featuredTags: [],
        endorsedAccounts: [],
        endorsedAccountsCount: 0,
        isFollowing: false,
        isEndorsedByMe: false,
        hideReposts: false,
        notifyOnPost: false,
        isPrivate: false,
        hideCollections: false,
        hideFromLoggedOut: true,
        restrictedForLoggedOut: true,
        noindex: true,
        isSelf: false,
      },
    });
  }

  const postsRow = batchResults[1]?.results?.[0] as { cnt: number } | undefined;
  const followingRow = batchResults[2]?.results?.[0] as
    | { cnt: number }
    | undefined;
  const followersRow = batchResults[3]?.results?.[0] as
    | { cnt: number }
    | undefined;
  const likesRow = batchResults[4]?.results?.[0] as { cnt: number } | undefined;
  const commentsRow = batchResults[5]?.results?.[0] as
    | { cnt: number }
    | undefined;
  const repliesRow = batchResults[6]?.results?.[0] as
    | { cnt: number }
    | undefined;
  const mediaRow = batchResults[mediaIdx]?.results?.[0] as
    | { cnt: number }
    | undefined;
  const starterPacksRow = batchResults[starterPacksIdx]?.results?.[0] as
    | { cnt: number }
    | undefined;
  const publicListsRow = batchResults[publicListsIdx]?.results?.[0] as
    | { cnt: number }
    | undefined;
  const featuredTagRows = (batchResults[featuredTagsIdx]?.results ??
    []) as FeaturedTagRow[];
  const endorsedAccountRows = (batchResults[endorsedAccountsIdx]?.results ??
    []) as EndorsedAccountRow[];
  const pinnedPostRows = (batchResults[pinnedPostsIdx]?.results ??
    []) as Array<{
    post_id: string;
    visibility: string | null;
  }>;
  const bookmarksRow =
    bookmarksIdx >= 0
      ? (batchResults[bookmarksIdx]?.results?.[0] as
          | { cnt: number }
          | undefined)
      : undefined;
  const pendingFollowRequestsRow =
    pendingFollowRequestsIdx >= 0
      ? (batchResults[pendingFollowRequestsIdx]?.results?.[0] as
          | { cnt: number }
          | undefined)
      : undefined;
  const relationRow =
    relationIdx >= 0
      ? (batchResults[relationIdx]?.results?.[0] as
          | ViewerRelationRow
          | undefined)
      : undefined;
  const knownFollowersRows =
    knownFollowersIdx >= 0
      ? ((batchResults[knownFollowersIdx]?.results ??
          []) as KnownFollowerPreviewRow[])
      : [];
  const isEndorsedByMeRow =
    isEndorsedByMeIdx >= 0
      ? (batchResults[isEndorsedByMeIdx]?.results?.[0] as
          | { ok: number }
          | undefined)
      : undefined;

  const isOfficial = Boolean(row.is_official);
  const dmPolicy = normalizeDmPolicy(row.dm_policy);
  const postSubscriptionPolicy = normalizePostSubscriptionPolicy(
    row.post_subscription_policy,
  );
  const {
    isDirectlyBlockedByMe,
    isBlockedByModList,
    isBlockedByMe,
    hasBlockedMe,
    hasBlock,
    isFollowing,
    followsYou,
    isMutualFollow,
    hasRequestedFollow,
  } = deriveViewerProfileRelation(relationRow, {
    isSelf,
    maskFollowingWhenBlocked: false,
  });
  const hideReposts = isFollowing && Boolean(relationRow?.hide_reposts);
  const notifyOnPost =
    isFollowing && !hasBlock && Boolean(relationRow?.notify_on_post);
  const postSubscriptionPermission = !isSelf
    ? evaluatePostSubscriptionPermission({
        policy: postSubscriptionPolicy,
        isPrivate: Boolean(row.is_private),
        isFollowing,
        isBlocked: hasBlock,
      })
    : null;
  const isDirectlyMutedByMe = Boolean(relationRow?.is_directly_muted_by_me);
  const isMutedByModList = Boolean(relationRow?.is_muted_by_mod_list);
  const isMutedByMe = isDirectlyMutedByMe || isMutedByModList;

  const blockedByModerationLists: Array<{ id: string; name: string }> = [];
  const mutedByModerationLists: Array<{ id: string; name: string }> = [];
  if (
    checkFollowRel &&
    sessionUser &&
    (isBlockedByModList || isMutedByModList)
  ) {
    const modListRows = await c.env.DB.prepare(
      `SELECT ml.id, ml.name, mls.action_mode
       FROM moderation_list_subscriptions mls
       JOIN moderation_list_members mlm ON mlm.list_id = mls.list_id
       JOIN moderation_lists ml ON ml.id = mls.list_id
       WHERE mls.subscriber_id = ?
         AND mlm.member_user_id = ?
       ORDER BY mls.updated_at DESC, ml.name ASC`,
    )
      .bind(sessionUser.id, targetId)
      .all<ModerationListRelationSourceRow>();
    for (const src of modListRows.results ?? []) {
      if (src.action_mode === 'block' && !isOfficial) {
        blockedByModerationLists.push({ id: src.id, name: src.name });
      } else if (src.action_mode === 'mute') {
        mutedByModerationLists.push({ id: src.id, name: src.name });
      }
    }
  }
  const hideCollections = Boolean(row.hide_collections);
  const { knownFollowersCount, knownFollowers } = mapKnownFollowersSummary(
    knownFollowersRows,
    checkFollowRel && !hasBlock && !(hideCollections && !isSelf),
  );
  const dmPermission = !isSelf
    ? evaluateDmPermission({
        dmPolicy,
        recipientFollowsSender: Boolean(relationRow?.follows_you),
        isBlocked: hasBlock,
      })
    : null;

  const canSeeTargetFollowers = isSelf || isFollowing;
  const effectivePinnedRows =
    pinnedPostRows.length > 0
      ? pinnedPostRows
      : row.pinned_post_id
        ? [
            {
              post_id: row.pinned_post_id,
              visibility: row.pinned_post_visibility,
            },
          ]
        : [];
  const visiblePinnedPostIds = hasBlock
    ? []
    : effectivePinnedRows
        .filter(
          (item) =>
            canSeeTargetFollowers ||
            normalizePostVisibility(item.visibility) !== 'followers',
        )
        .map((item) => item.post_id);
  const visiblePinnedPostId = visiblePinnedPostIds[0] ?? null;

  const canSeeEndorsedAccounts =
    !hasBlock && (!row.is_private || isSelf || isFollowing);
  const visibleEndorsedAccounts = canSeeEndorsedAccounts
    ? endorsedAccountRows.map((item) =>
        serializeEndorsedAccountRow(item, Boolean(sessionUser)),
      )
    : [];
  const isEndorsedByMe =
    !isSelf && !hasBlock && isFollowing && Boolean(isEndorsedByMeRow?.ok);

  const userPayload: Record<string, unknown> = {
    id: row.id,
    nickname: row.nickname,
    avatarSeed: row.avatar_seed,
    avatarUrl: row.avatar_url ?? '',
    bio: row.bio ?? '',
    bannerUrl: row.banner_url ?? '',
    links: parseProfileLinksJson(row.links_json),
    pinnedPostId: visiblePinnedPostId,
    pinnedPostIds: visiblePinnedPostIds,
    isBot: Boolean(row.is_bot),
    isOfficial,
    ...(isOfficial
      ? {
          officialBadge: row.official_badge || '官方',
          ...(row.official_handle ? { handle: row.official_handle } : {}),
        }
      : {}),
    createdAt: row.created_at,
    postsCount: hasBlock ? 0 : Number(postsRow?.cnt ?? 0),
    mediaCount: hasBlock ? 0 : Number(mediaRow?.cnt ?? 0),
    followingCount: Number(followingRow?.cnt ?? 0),
    followersCount: Number(followersRow?.cnt ?? 0),
    likesCount: hasBlock ? 0 : Number(likesRow?.cnt ?? 0),
    commentsCount: hasBlock ? 0 : Number(commentsRow?.cnt ?? 0),
    repliesCount: hasBlock ? 0 : Number(repliesRow?.cnt ?? 0),
    starterPacksCount: hasBlock ? 0 : Number(starterPacksRow?.cnt ?? 0),
    publicListsCount: hasBlock ? 0 : Number(publicListsRow?.cnt ?? 0),
    featuredTags: hasBlock ? [] : featuredTagRows.map(serializeFeaturedTagRow),
    endorsedAccounts: visibleEndorsedAccounts,
    endorsedAccountsCount: visibleEndorsedAccounts.length,
    isFollowing,
    isEndorsedByMe,
    hideReposts,
    notifyOnPost,
    isPrivate: Boolean(row.is_private),
    hideCollections,
    ...(postSubscriptionPermission
      ? {
          canSubscribeToPosts: postSubscriptionPermission.canSubscribe,
          postSubscriptionDisabledReason: postSubscriptionPermission.reason,
        }
      : {}),
    ...(!isSelf
      ? {
          hasRequestedFollow,
          followRequestStatus: hasRequestedFollow ? 'pending' : 'none',
        }
      : {}),
    followsYou,
    isMutualFollow,
    knownFollowersCount,
    knownFollowers,
    isBlockedByMe,
    isDirectlyBlockedByMe,
    blockedByModerationLists,
    hasBlockedMe,
    isMutedByMe,
    isDirectlyMutedByMe,
    mutedByModerationLists,
    ...(isMutedByMe
      ? {
          muteNotifications: isDirectlyMutedByMe
            ? Boolean(relationRow?.mute_notifications)
            : false,
          muteExpiresAt: isDirectlyMutedByMe
            ? (relationRow?.mute_expires_at ?? null)
            : null,
        }
      : {}),
    ...(dmPermission
      ? {
          canMessage: dmPermission.canMessage,
          dmBlockedReason: dmPermission.reason,
        }
      : {}),
    ...(checkFollowRel
      ? {
          privateNote: relationRow?.private_note ?? '',
        }
      : {}),
    noindex: Boolean(row.noindex),
    hideFromLoggedOut: Boolean(row.hide_from_logged_out),
    isSelf,
  };

  if (isSelf) {
    userPayload.email = row.email;
    userPayload.bookmarksCount = Number(bookmarksRow?.cnt ?? 0);
    userPayload.dmPolicy = dmPolicy;
    userPayload.postSubscriptionPolicy = postSubscriptionPolicy;
    userPayload.pendingFollowRequestsCount = Number(
      pendingFollowRequestsRow?.cnt ?? 0,
    );
  }

  c.header('Vary', 'Cookie');
  c.header('Cache-Control', 'private, no-store');
  return c.json({ user: userPayload });
});

userRoutes.put('/:id/follow-preferences', async (c) => {
  const sessionUser = await getSessionUser(c);
  if (!sessionUser) {
    return c.json({ error: '请先登录' }, 401);
  }

  const targetId = c.req.param('id');
  if (targetId === sessionUser.id) {
    return c.json({ error: '不能对自己设置关注偏好' }, 400);
  }

  const body = await c.req.json<{ hideReposts?: unknown }>().catch(() => null);
  if (!body || typeof body.hideReposts !== 'boolean') {
    return c.json({ error: 'hideReposts 参数需为布尔值' }, 400);
  }

  const updateRes = await c.env.DB.prepare(
    `UPDATE user_follows
     SET hide_reposts = ?
     WHERE follower_id = ? AND following_id = ?`,
  )
    .bind(body.hideReposts ? 1 : 0, sessionUser.id, targetId)
    .run();

  if (!updateRes.meta.changes || updateRes.meta.changes === 0) {
    return c.json({ error: '请先关注该用户后再设置转发偏好' }, 404);
  }

  return c.json({
    ok: true,
    targetId,
    hideReposts: body.hideReposts,
  });
});

userRoutes.put('/:id/post-subscription', async (c) => {
  const sessionUser = await getSessionUser(c);
  if (!sessionUser) {
    return c.json({ error: '请先登录' }, 401);
  }

  const targetId = c.req.param('id');
  if (targetId === sessionUser.id) {
    return c.json({ error: '不能订阅自己的发帖提醒' }, 400);
  }

  const body = await c.req.json<{ enabled?: unknown }>().catch(() => null);
  if (!body || typeof body.enabled !== 'boolean') {
    return c.json({ error: 'enabled 参数需为布尔值' }, 400);
  }

  const [targetRes, followRes] = await c.env.DB.batch([
    c.env.DB.prepare(
      `SELECT id, COALESCE(is_private, 0) AS is_private,
              COALESCE(post_subscription_policy, 'followers') AS post_subscription_policy
       FROM users
       WHERE id = ? AND status = 'active'
       LIMIT 1`,
    ).bind(targetId),
    c.env.DB.prepare(
      'SELECT 1 AS ok FROM user_follows WHERE follower_id = ? AND following_id = ? LIMIT 1',
    ).bind(sessionUser.id, targetId),
  ]);

  const targetUser =
    (targetRes.results?.[0] as
      | {
          id: string;
          is_private: number;
          post_subscription_policy: string | null;
        }
      | undefined) ?? null;
  if (!targetUser) {
    return c.json({ error: '用户不存在' }, 404);
  }

  const isBlocked = await hasBlockBetween(c.env.DB, sessionUser.id, targetId);
  if (isBlocked) {
    return c.json(
      { error: '由于隐私或安全限制，无法开启该账号的发帖提醒' },
      403,
    );
  }

  const isFollowing = Boolean(followRes.results?.[0]);
  if (!isFollowing) {
    return c.json(
      {
        error: targetUser.is_private
          ? '需先发送关注申请并经对方批准后才能开启发帖提醒'
          : '请先关注该用户后再管理发帖订阅',
      },
      404,
    );
  }

  if (body.enabled) {
    const policy = normalizePostSubscriptionPolicy(
      targetUser.post_subscription_policy,
    );
    const permission = evaluatePostSubscriptionPermission({
      policy,
      isPrivate: Boolean(targetUser.is_private),
      isFollowing: true,
      isBlocked: false,
    });
    if (!permission.canSubscribe) {
      return c.json(
        { error: permission.reason ?? '作者已关闭发帖订阅提醒' },
        403,
      );
    }
  }

  const updateRes = await c.env.DB.prepare(
    `UPDATE user_follows
     SET notify_on_post = ?
     WHERE follower_id = ? AND following_id = ?`,
  )
    .bind(body.enabled ? 1 : 0, sessionUser.id, targetId)
    .run();

  if (!updateRes.meta.changes || updateRes.meta.changes === 0) {
    return c.json({ error: '请先关注该用户后再管理发帖订阅' }, 404);
  }

  return c.json({
    ok: true,
    targetId,
    notifyOnPost: body.enabled,
  });
});

userRoutes.put('/:id/note', async (c) => {
  const sessionUser = await getSessionUser(c);
  if (!sessionUser) {
    return c.json({ error: '请先登录后再管理私密备注' }, 401);
  }

  const rawId = c.req.param('id');
  if (rawId === 'me' || rawId === sessionUser.id) {
    return c.json({ error: '不能为自己设置私密备注' }, 400);
  }

  const targetUser = await c.env.DB.prepare(
    `SELECT id FROM users WHERE id = ? AND status = 'active' LIMIT 1`,
  )
    .bind(rawId)
    .first<{ id: string }>();
  if (!targetUser) {
    return c.json({ error: '用户不存在' }, 404);
  }

  let body: { note?: unknown } | null = null;
  try {
    body = await c.req.json<{ note?: unknown }>();
  } catch {
    return c.json({ error: '请求格式无效' }, 400);
  }

  if (!body || typeof body.note !== 'string') {
    return c.json({ error: '备注内容必须为字符串' }, 400);
  }

  const normalizedNote = body.note.trim();
  const charCount = Array.from(normalizedNote).length;
  if (charCount > MAX_USER_PRIVATE_NOTE_LENGTH) {
    return c.json(
      { error: `私密备注最多 ${MAX_USER_PRIVATE_NOTE_LENGTH} 字` },
      400,
    );
  }

  if (normalizedNote.length === 0) {
    await c.env.DB.prepare(
      'DELETE FROM user_private_notes WHERE author_id = ? AND target_user_id = ?',
    )
      .bind(sessionUser.id, targetUser.id)
      .run();
  } else {
    const nowIso = new Date().toISOString();
    await c.env.DB.prepare(
      `INSERT INTO user_private_notes (author_id, target_user_id, note, updated_at)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(author_id, target_user_id)
       DO UPDATE SET note = excluded.note, updated_at = excluded.updated_at`,
    )
      .bind(sessionUser.id, targetUser.id, normalizedNote, nowIso)
      .run();
  }

  c.header('Cache-Control', 'private, no-store');
  return c.json({ ok: true, privateNote: normalizedNote });
});

userRoutes.post('/:id/follow', async (c) => {
  const sessionUser = await getSessionUser(c);
  if (!sessionUser) {
    return c.json({ error: '请先登录后再关注用户' }, 401);
  }

  const targetId = c.req.param('id');
  if (targetId === sessionUser.id) {
    return c.json({ error: '不能关注自己' }, 400);
  }

  const [blockRes, targetUserRes] = await c.env.DB.batch([
    buildHasBlockBetweenStatement(c.env.DB, sessionUser.id, targetId),
    c.env.DB.prepare(
      `SELECT
         u.id,
         COALESCE(u.is_private, 0) AS is_private,
         COALESCE(u.followers_count, 0) AS followers_count,
         EXISTS (
           SELECT 1 FROM user_follows
           WHERE follower_id = ? AND following_id = u.id
         ) AS is_following,
         EXISTS (
           SELECT 1 FROM follow_requests
           WHERE requester_id = ? AND target_id = u.id
         ) AS has_pending_request
       FROM users u
       WHERE u.id = ? AND u.status = 'active'
       LIMIT 1`,
    ).bind(sessionUser.id, sessionUser.id, targetId),
  ]);

  const blockRow = blockRes.results?.[0] as { ok?: number } | undefined;
  if (blockRow?.ok) {
    return c.json({ error: '由于隐私或安全限制，暂时无法关注该用户' }, 403);
  }

  const targetUser =
    (targetUserRes.results?.[0] as
      | {
          id: string;
          is_private: number;
          followers_count: number;
          is_following: number;
          has_pending_request: number;
        }
      | undefined) ?? null;
  if (!targetUser) {
    return c.json({ error: '目标用户不存在' }, 404);
  }

  let following = false;
  let requested = false;
  let followersCount = Number(targetUser.followers_count ?? 0);
  let followingCount = 0;
  let backgroundAction:
    | 'follow'
    | 'unfollow'
    | 'follow_request'
    | 'cancel_request'
    | null = null;

  if (targetUser.is_following) {
    const [updateRes, delRes, , myFollowingRes] = await c.env.DB.batch([
      c.env.DB.prepare(
        `UPDATE users
         SET followers_count = MAX(
           0,
           followers_count - (
             SELECT COUNT(*) FROM user_follows
             WHERE follower_id = ? AND following_id = ?
           )
         )
         WHERE id = ?
         RETURNING followers_count`,
      ).bind(sessionUser.id, targetId, targetId),
      c.env.DB.prepare(
        'DELETE FROM user_follows WHERE follower_id = ? AND following_id = ?',
      ).bind(sessionUser.id, targetId),
      c.env.DB.prepare(
        'DELETE FROM user_endorsed_accounts WHERE user_id = ? AND target_user_id = ?',
      ).bind(sessionUser.id, targetId),
      c.env.DB.prepare(
        'SELECT COUNT(*) AS cnt FROM user_follows WHERE follower_id = ?',
      ).bind(sessionUser.id),
    ]);
    const updatedRow = updateRes.results?.[0] as
      | { followers_count: number }
      | undefined;
    const myFollowingRow = myFollowingRes.results?.[0] as
      | { cnt: number }
      | undefined;
    followersCount = Number(
      updatedRow?.followers_count ?? Math.max(0, followersCount - 1),
    );
    followingCount = Number(myFollowingRow?.cnt ?? 0);
    if (delRes.meta.changes && delRes.meta.changes > 0) {
      backgroundAction = 'unfollow';
    }
    following = false;
  } else if (targetUser.is_private) {
    if (targetUser.has_pending_request) {
      const [cancelRes, myFollowingRes] = await c.env.DB.batch([
        c.env.DB.prepare(
          'DELETE FROM follow_requests WHERE requester_id = ? AND target_id = ?',
        ).bind(sessionUser.id, targetId),
        c.env.DB.prepare(
          'SELECT COUNT(*) AS cnt FROM user_follows WHERE follower_id = ?',
        ).bind(sessionUser.id),
      ]);
      const myFollowingRow = myFollowingRes.results?.[0] as
        | { cnt: number }
        | undefined;
      followingCount = Number(myFollowingRow?.cnt ?? 0);
      requested = false;
      if (cancelRes.meta.changes && cancelRes.meta.changes > 0) {
        backgroundAction = 'cancel_request';
      }
    } else {
      const [reqIns, myFollowingRes] = await c.env.DB.batch([
        c.env.DB.prepare(
          'INSERT OR IGNORE INTO follow_requests (requester_id, target_id, created_at) VALUES (?, ?, ?)',
        ).bind(sessionUser.id, targetId, new Date().toISOString()),
        c.env.DB.prepare(
          'SELECT COUNT(*) AS cnt FROM user_follows WHERE follower_id = ?',
        ).bind(sessionUser.id),
      ]);
      const myFollowingRow = myFollowingRes.results?.[0] as
        | { cnt: number }
        | undefined;
      followingCount = Number(myFollowingRow?.cnt ?? 0);
      requested = true;
      if (reqIns.meta.changes && reqIns.meta.changes > 0) {
        backgroundAction = 'follow_request';
      }
    }
    following = false;
  } else {
    const [updateRes, insRes, myFollowingRes] = await c.env.DB.batch([
      c.env.DB.prepare(
        `UPDATE users
         SET followers_count = followers_count + (
           CASE
             WHEN EXISTS (
               SELECT 1 FROM user_follows
               WHERE follower_id = ? AND following_id = ?
             ) THEN 0
             ELSE 1
           END
         )
         WHERE id = ?
         RETURNING followers_count`,
      ).bind(sessionUser.id, targetId, targetId),
      c.env.DB.prepare(
        'INSERT OR IGNORE INTO user_follows (follower_id, following_id, created_at) VALUES (?, ?, ?)',
      ).bind(sessionUser.id, targetId, new Date().toISOString()),
      c.env.DB.prepare(
        'SELECT COUNT(*) AS cnt FROM user_follows WHERE follower_id = ?',
      ).bind(sessionUser.id),
    ]);
    const updatedRow = updateRes.results?.[0] as
      | { followers_count: number }
      | undefined;
    const myFollowingRow = myFollowingRes.results?.[0] as
      | { cnt: number }
      | undefined;
    const inserted = Boolean(insRes.meta.changes && insRes.meta.changes > 0);
    followersCount = Number(
      updatedRow?.followers_count ?? followersCount + (inserted ? 1 : 0),
    );
    followingCount = Number(myFollowingRow?.cnt ?? 0);
    if (inserted) {
      backgroundAction = 'follow';
    }
    following = true;
  }

  if (backgroundAction === 'unfollow') {
    runInBackground(
      c,
      () =>
        clearUnreadFollowNotification(c.env, {
          recipientId: targetId,
          actorId: sessionUser.id,
        }),
      'user-unfollow-notification',
    );
  } else if (backgroundAction === 'follow') {
    runInBackground(
      c,
      () =>
        createOrUpdateNotification(c.env, {
          recipientId: targetId,
          actorId: sessionUser.id,
          type: 'follow',
          contentPreview: '关注了你',
        }),
      'user-follow-notification',
    );
  } else if (backgroundAction === 'follow_request') {
    runInBackground(
      c,
      () =>
        createOrUpdateNotification(c.env, {
          recipientId: targetId,
          actorId: sessionUser.id,
          type: 'follow_request',
          contentPreview: '申请关注你',
        }),
      'user-follow-request-notification',
    );
  } else if (backgroundAction === 'cancel_request') {
    runInBackground(
      c,
      () =>
        clearUnreadFollowRequestNotification(c.env, {
          recipientId: targetId,
          actorId: sessionUser.id,
        }),
      'user-cancel-follow-request-notification',
    );
  }

  return c.json({
    ok: true,
    following,
    notifyOnPost: false,
    requested,
    followRequestStatus: requested ? 'pending' : 'none',
    followersCount,
    followingCount,
  });
});

userRoutes.delete('/:id/follow-request', async (c) => {
  const sessionUser = await getSessionUser(c);
  if (!sessionUser) {
    return c.json({ error: '请先登录' }, 401);
  }

  const targetId = c.req.param('id');
  const delRes = await c.env.DB.prepare(
    'DELETE FROM follow_requests WHERE requester_id = ? AND target_id = ?',
  )
    .bind(sessionUser.id, targetId)
    .run();

  if (delRes.meta.changes && delRes.meta.changes > 0) {
    runInBackground(
      c,
      () =>
        clearUnreadFollowRequestNotification(c.env, {
          recipientId: targetId,
          actorId: sessionUser.id,
        }),
      'user-cancel-follow-request-notification',
    );
  }

  return c.json({
    ok: true,
    requested: false,
    followRequestStatus: 'none',
  });
});

userRoutes.post('/:id/block', async (c) => {
  const sessionUser = await getSessionUser(c);
  if (!sessionUser) {
    return c.json({ error: '请先登录后再拉黑用户' }, 401);
  }

  const targetId = c.req.param('id');
  if (targetId === sessionUser.id) {
    return c.json({ error: '不能拉黑自己' }, 400);
  }

  const targetUser = await c.env.DB.prepare(
    'SELECT id FROM users WHERE id = ? LIMIT 1',
  )
    .bind(targetId)
    .first<{ id: string }>();
  if (!targetUser) {
    return c.json({ error: '目标用户不存在' }, 404);
  }

  if (await isOfficialUserId(c.env.DB, targetId)) {
    return c.json(
      { error: '官方服务账号不支持拉黑，如需减少动态展示请使用屏蔽功能' },
      403,
    );
  }

  const nowIso = new Date().toISOString();

  // Atomically insert block, decrement followers_count for any existing mutual/one-way follows, and remove both follow directions
  await c.env.DB.batch([
    c.env.DB.prepare(
      'INSERT OR IGNORE INTO user_blocks (blocker_id, blocked_id, created_at) VALUES (?, ?, ?)',
    ).bind(sessionUser.id, targetId, nowIso),
    c.env.DB.prepare(
      `UPDATE users
       SET followers_count = MAX(
         0,
         followers_count - (
           SELECT COUNT(*) FROM user_follows WHERE follower_id = ? AND following_id = ?
         )
       )
       WHERE id = ?`,
    ).bind(sessionUser.id, targetId, targetId),
    c.env.DB.prepare(
      `UPDATE users
       SET followers_count = MAX(
         0,
         followers_count - (
           SELECT COUNT(*) FROM user_follows WHERE follower_id = ? AND following_id = ?
         )
       )
       WHERE id = ?`,
    ).bind(targetId, sessionUser.id, sessionUser.id),
    c.env.DB.prepare(
      `DELETE FROM user_follows
       WHERE (follower_id = ? AND following_id = ?)
          OR (follower_id = ? AND following_id = ?)`,
    ).bind(sessionUser.id, targetId, targetId, sessionUser.id),
    c.env.DB.prepare(
      `DELETE FROM follow_requests
       WHERE (requester_id = ? AND target_id = ?)
          OR (requester_id = ? AND target_id = ?)`,
    ).bind(sessionUser.id, targetId, targetId, sessionUser.id),
    c.env.DB.prepare(
      `DELETE FROM user_endorsed_accounts
       WHERE (user_id = ? AND target_user_id = ?)
          OR (user_id = ? AND target_user_id = ?)`,
    ).bind(sessionUser.id, targetId, targetId, sessionUser.id),
  ]);

  runInBackground(
    c,
    async () => {
      await Promise.allSettled([
        clearUnreadFollowRequestNotification(c.env, {
          recipientId: sessionUser.id,
          actorId: targetId,
        }),
        clearUnreadFollowRequestNotification(c.env, {
          recipientId: targetId,
          actorId: sessionUser.id,
        }),
      ]);
    },
    'block-clear-follow-request-notifications',
  );

  const [targetFollowersRow, targetFollowingRow] = await c.env.DB.batch([
    c.env.DB.prepare(
      'SELECT COUNT(*) AS cnt FROM user_follows WHERE following_id = ?',
    ).bind(targetId),
    c.env.DB.prepare(
      'SELECT COUNT(*) AS cnt FROM user_follows WHERE follower_id = ?',
    ).bind(targetId),
  ]);

  return c.json({
    ok: true,
    blocked: true,
    isFollowing: false,
    followersCount: Number(
      (targetFollowersRow.results?.[0] as { cnt: number } | undefined)?.cnt ??
        0,
    ),
    followingCount: Number(
      (targetFollowingRow.results?.[0] as { cnt: number } | undefined)?.cnt ??
        0,
    ),
  });
});

userRoutes.delete('/:id/block', async (c) => {
  const sessionUser = await getSessionUser(c);
  if (!sessionUser) {
    return c.json({ error: '请先登录' }, 401);
  }

  const targetId = c.req.param('id');
  if (targetId === sessionUser.id) {
    return c.json({ error: '无效的操作目标' }, 400);
  }

  await c.env.DB.prepare(
    'DELETE FROM user_blocks WHERE blocker_id = ? AND blocked_id = ?',
  )
    .bind(sessionUser.id, targetId)
    .run();

  return c.json({
    ok: true,
    blocked: false,
  });
});

userRoutes.post('/:id/mute', async (c) => {
  const sessionUser = await getSessionUser(c);
  if (!sessionUser) {
    return c.json({ error: '请先登录后再屏蔽用户' }, 401);
  }

  const targetId = c.req.param('id');
  if (targetId === sessionUser.id) {
    return c.json({ error: '不能屏蔽自己' }, 400);
  }

  const targetUser = await c.env.DB.prepare(
    'SELECT id FROM users WHERE id = ? LIMIT 1',
  )
    .bind(targetId)
    .first<{ id: string }>();
  if (!targetUser) {
    return c.json({ error: '目标用户不存在' }, 404);
  }

  const body = await c.req
    .json<{ muteNotifications?: unknown; durationHours?: unknown }>()
    .catch(() => null);
  const muteNotifications =
    typeof body?.muteNotifications === 'boolean'
      ? body.muteNotifications
      : true;

  let expiresAt: string | null = null;
  if (body?.durationHours !== undefined && body?.durationHours !== null) {
    const hours = Number(body.durationHours);
    if (!Number.isFinite(hours) || hours <= 0 || hours > 8760) {
      return c.json({ error: '屏蔽有效期需为 1 到 8760 小时之间的数值' }, 400);
    }
    expiresAt = new Date(Date.now() + hours * 60 * 60 * 1000).toISOString();
  }

  const nowIso = new Date().toISOString();
  await c.env.DB.prepare(
    `INSERT INTO user_mutes (muter_id, muted_id, mute_notifications, expires_at, created_at)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(muter_id, muted_id) DO UPDATE SET
       mute_notifications = excluded.mute_notifications,
       expires_at = excluded.expires_at,
       created_at = excluded.created_at`,
  )
    .bind(
      sessionUser.id,
      targetId,
      muteNotifications ? 1 : 0,
      expiresAt,
      nowIso,
    )
    .run();

  return c.json({
    ok: true,
    muted: true,
    muteNotifications,
    expiresAt,
  });
});

userRoutes.delete('/:id/mute', async (c) => {
  const sessionUser = await getSessionUser(c);
  if (!sessionUser) {
    return c.json({ error: '请先登录' }, 401);
  }

  const targetId = c.req.param('id');
  if (targetId === sessionUser.id) {
    return c.json({ error: '无效的操作目标' }, 400);
  }

  await c.env.DB.prepare(
    'DELETE FROM user_mutes WHERE muter_id = ? AND muted_id = ?',
  )
    .bind(sessionUser.id, targetId)
    .run();

  return c.json({
    ok: true,
    muted: false,
  });
});

userRoutes.get('/:id/follows', async (c) => {
  const sessionUser = await getSessionUser(c);
  const rawId = c.req.param('id');
  if (rawId === 'me' && !sessionUser) {
    return c.json({ error: '请先登录' }, 401);
  }
  const targetId = rawId === 'me' && sessionUser ? sessionUser.id : rawId;

  const type = c.req.query('type');
  if (type !== 'following' && type !== 'followers') {
    return c.json({ error: '查询参数无效' }, 400);
  }

  const pagination = parseUserPaginationQuery(
    c.req.query('limit'),
    c.req.query('offset'),
    {
      defaultLimit: 30,
      maxLimit: 50,
      rejectEmptyString: false,
      errorMessage: '查询参数无效',
    },
  );
  if (!pagination.ok) {
    return c.json({ error: pagination.error }, 400);
  }
  const { limit, offset } = pagination;

  const rawRelation = c.req.query('relation');
  const relation =
    rawRelation === undefined || rawRelation === '' ? 'all' : rawRelation;
  if (
    relation !== 'all' &&
    relation !== 'mutual' &&
    relation !== 'not_following_back'
  ) {
    return c.json({ error: '查询参数无效' }, 400);
  }
  if (relation !== 'all' && !sessionUser) {
    return c.json({ error: '请先登录' }, 401);
  }

  const qLower = (c.req.query('q') || '').trim().slice(0, 64).toLowerCase();

  const joinField = type === 'following' ? 'uf.following_id' : 'uf.follower_id';
  const whereField =
    type === 'following' ? 'uf.follower_id' : 'uf.following_id';
  const viewerId = sessionUser?.id ?? '';

  const extraWhereClauses: string[] = [];
  const extraWhereParams: unknown[] = [];

  if (qLower.length > 0) {
    const likePattern = `%${escapeSqlLike(qLower)}%`;
    extraWhereClauses.push(
      `(u.nickname_lower LIKE ? ESCAPE '\\' OR LOWER(COALESCE(up.bio, '')) LIKE ? ESCAPE '\\')`,
    );
    extraWhereParams.push(likePattern, likePattern);
  }

  if (relation === 'mutual') {
    extraWhereClauses.push(
      `EXISTS (
        SELECT 1 FROM user_follows f_out
        WHERE f_out.follower_id = ? AND f_out.following_id = u.id
      ) AND EXISTS (
        SELECT 1 FROM user_follows f_in
        WHERE f_in.follower_id = u.id AND f_in.following_id = ?
      )`,
    );
    extraWhereParams.push(viewerId, viewerId);
  } else if (relation === 'not_following_back') {
    if (type === 'following') {
      extraWhereClauses.push(
        `u.id != ? AND NOT EXISTS (
          SELECT 1 FROM user_follows f_rel
          WHERE f_rel.follower_id = u.id AND f_rel.following_id = ?
        )`,
      );
      extraWhereParams.push(viewerId, viewerId);
    } else {
      extraWhereClauses.push(
        `u.id != ? AND NOT EXISTS (
          SELECT 1 FROM user_follows f_rel
          WHERE f_rel.follower_id = ? AND f_rel.following_id = u.id
        )`,
      );
      extraWhereParams.push(viewerId, viewerId);
    }
  }

  if (!sessionUser) {
    extraWhereClauses.push('COALESCE(u.hide_from_logged_out, 0) = 0');
  }

  const extraWhereSql =
    extraWhereClauses.length > 0
      ? `\n         AND ${extraWhereClauses.join('\n         AND ')}`
      : '';

  const batchResult = await runFollowListBatchQuery({
    db: c.env.DB,
    targetId,
    viewerId,
    requireActiveTarget: false,
    countStmt: c.env.DB.prepare(
      `SELECT COUNT(*) AS total
       FROM user_follows uf
       JOIN users u ON u.id = ${joinField}
       LEFT JOIN user_profiles up ON up.user_id = u.id
       WHERE ${whereField} = ?
         AND (? = '' OR NOT EXISTS (
           SELECT 1 FROM user_blocks ub
           WHERE (ub.blocker_id = ? AND ub.blocked_id = u.id)
              OR (ub.blocker_id = u.id AND ub.blocked_id = ?)
         ))${extraWhereSql}`,
    ).bind(targetId, viewerId, viewerId, viewerId, ...extraWhereParams),
    listStmt: c.env.DB.prepare(
      `SELECT u.id, u.nickname, u.avatar_seed,
              COALESCE(up.avatar_url, '') AS avatar_url,
              COALESCE(up.bio, '') AS bio,
              COALESCE(u.is_bot, 0) AS is_bot,
              CASE WHEN oa.user_id IS NOT NULL THEN 1 ELSE 0 END AS is_official,
              COALESCE(oa.badge_label, '') AS official_badge,
              COALESCE(u.is_private, 0) AS is_private,
              uf.created_at AS followed_at,
              CASE WHEN ? != '' AND EXISTS (
                SELECT 1 FROM user_follows f2 WHERE f2.follower_id = ? AND f2.following_id = u.id
              ) THEN 1 ELSE 0 END AS is_following,
              CASE WHEN ? != '' AND EXISTS (
                SELECT 1 FROM user_follows f3 WHERE f3.follower_id = u.id AND f3.following_id = ?
              ) THEN 1 ELSE 0 END AS follows_you,
              CASE WHEN ? != '' AND EXISTS (
                SELECT 1 FROM follow_requests fr WHERE fr.requester_id = ? AND fr.target_id = u.id
              ) THEN 1 ELSE 0 END AS has_requested_follow
       FROM user_follows uf
       JOIN users u ON u.id = ${joinField}
       LEFT JOIN user_profiles up ON up.user_id = u.id
       LEFT JOIN official_accounts oa ON oa.user_id = u.id
       WHERE ${whereField} = ?
         AND (? = '' OR NOT EXISTS (
           SELECT 1 FROM user_blocks ub
           WHERE (ub.blocker_id = ? AND ub.blocked_id = u.id)
              OR (ub.blocker_id = u.id AND ub.blocked_id = ?)
         ))${extraWhereSql}
       ORDER BY uf.created_at DESC
       LIMIT ? OFFSET ?`,
    ).bind(
      viewerId,
      viewerId,
      viewerId,
      viewerId,
      viewerId,
      viewerId,
      targetId,
      viewerId,
      viewerId,
      viewerId,
      ...extraWhereParams,
      limit,
      offset,
    ),
  });

  if (batchResult.kind === 'not_found') {
    return c.json({ error: '用户不存在' }, 404);
  }

  c.header('Vary', 'Cookie');
  c.header('Cache-Control', 'private, no-store');

  if (batchResult.kind === 'blocked') {
    return c.json({ type, users: [], total: 0 });
  }

  if (batchResult.kind === 'logged_out_restricted') {
    return c.json({
      type,
      users: [],
      total: 0,
      restrictedForLoggedOut: true,
    });
  }

  if (batchResult.kind === 'hidden') {
    return c.json({ type, users: [], total: 0, hideCollections: true });
  }

  return c.json({
    type,
    users: batchResult.users,
    total: batchResult.total,
  });
});

userRoutes.get('/:id/known-followers', async (c) => {
  const sessionUser = await getSessionUser(c);
  if (!sessionUser) {
    return c.json({ error: '请先登录' }, 401);
  }

  const rawId = c.req.param('id');
  const targetId = rawId === 'me' ? sessionUser.id : rawId;

  const pagination = parseUserPaginationQuery(
    c.req.query('limit'),
    c.req.query('offset'),
    {
      defaultLimit: 30,
      maxLimit: 50,
      rejectEmptyString: false,
      errorMessage: '查询参数无效',
    },
  );
  if (!pagination.ok) {
    return c.json({ error: pagination.error }, 400);
  }
  const { limit, offset } = pagination;

  const viewerId = sessionUser.id;
  if (targetId === viewerId) {
    c.header('Vary', 'Cookie');
    c.header('Cache-Control', 'private, no-store');
    return c.json({ users: [], total: 0 });
  }

  const batchResult = await runFollowListBatchQuery({
    db: c.env.DB,
    targetId,
    viewerId,
    requireActiveTarget: true,
    countStmt: buildKnownFollowersCountStatement(c.env.DB, viewerId, targetId),
    listStmt: buildKnownFollowersListStatement(
      c.env.DB,
      viewerId,
      targetId,
      limit,
      offset,
    ),
  });

  if (batchResult.kind === 'not_found') {
    return c.json({ error: '用户不存在' }, 404);
  }

  c.header('Vary', 'Cookie');
  c.header('Cache-Control', 'private, no-store');

  if (batchResult.kind === 'blocked') {
    return c.json({ users: [], total: 0 });
  }

  if (batchResult.kind === 'hidden') {
    return c.json({ users: [], total: 0, hideCollections: true });
  }

  if (batchResult.kind === 'logged_out_restricted') {
    return c.json({
      users: [],
      total: 0,
      requiresAuth: true,
      restrictedForLoggedOut: true,
    });
  }

  return c.json({
    users: batchResult.users,
    total: batchResult.total,
  });
});

interface UserActivityBatchResult<T> {
  rows: T[];
  total: number;
}

async function runUserActivityBatch<T>(
  db: D1Database,
  targetId: string,
  countStmt: D1PreparedStatement,
  listStmt: D1PreparedStatement,
  skipTargetUserCheck = false,
): Promise<UserActivityBatchResult<T> | null> {
  if (skipTargetUserCheck) {
    const [countRes, listRes] = await db.batch([countStmt, listStmt]);
    const countRow =
      (countRes.results?.[0] as { total: number } | undefined) ?? null;

    return {
      rows: (listRes.results ?? []) as T[],
      total: Number(countRow?.total ?? 0),
    };
  }

  const targetUserStmt = db
    .prepare("SELECT id FROM users WHERE id = ? AND status = 'active' LIMIT 1")
    .bind(targetId);
  const [targetUserRes, countRes, listRes] = await db.batch([
    targetUserStmt,
    countStmt,
    listStmt,
  ]);

  if (!targetUserRes.results?.[0]) {
    return null;
  }

  const countRow =
    (countRes.results?.[0] as { total: number } | undefined) ?? null;

  return {
    rows: (listRes.results ?? []) as T[],
    total: Number(countRow?.total ?? 0),
  };
}

type ProfilePostRowWithBranchCounts = PostRow & {
  posts_branch_count?: number;
  reposts_branch_count?: number;
};

interface BoundedProfilePostsFallbackOptions {
  fallbackListStmt: D1PreparedStatement;
  limit: number;
  offset: number;
  postsBranchLimit: number;
  repostsBranchLimit: number;
}

async function runUserActivityPostsBatch(
  db: D1Database,
  targetId: string,
  countStmt: D1PreparedStatement,
  listStmt: D1PreparedStatement,
  viewerId?: string,
  hydrationOptions?: {
    nowIso?: string;
    viewerHasActiveMutedWords?: boolean;
    viewerHasActiveHideMutedWords?: boolean;
    viewerHasActiveWarnMutedWords?: boolean;
    moderationListGate?: ModerationListSafetyGate;
    boundedFallback?: BoundedProfilePostsFallbackOptions;
    skipTargetUserCheck?: boolean;
  },
): Promise<{
  items: LeanSerializedPost[];
  total: number;
} | null> {
  const batch = await runUserActivityBatch<ProfilePostRowWithBranchCounts>(
    db,
    targetId,
    countStmt,
    listStmt,
    hydrationOptions?.skipTargetUserCheck ?? false,
  );
  if (!batch) {
    return null;
  }

  let rows: PostRow[] = batch.rows;
  const boundedFallback = hydrationOptions?.boundedFallback;
  if (boundedFallback && batch.rows.length < boundedFallback.limit) {
    const firstRow = batch.rows[0];
    const postsBranchHitCap =
      firstRow !== undefined &&
      Number(firstRow.posts_branch_count ?? 0) >=
        boundedFallback.postsBranchLimit;
    const repostsBranchHitCap =
      firstRow !== undefined &&
      Number(firstRow.reposts_branch_count ?? 0) >=
        boundedFallback.repostsBranchLimit;
    if (
      postsBranchHitCap ||
      repostsBranchHitCap ||
      (batch.rows.length === 0 && boundedFallback.offset < batch.total)
    ) {
      const fallbackRes = await boundedFallback.fallbackListStmt.all<PostRow>();
      rows = fallbackRes.results ?? [];
    }
  }

  const items = await hydratePosts(db, rows, viewerId, {
    mode: 'list',
    nowIso: hydrationOptions?.nowIso,
    viewerHasActiveMutedWords: hydrationOptions?.viewerHasActiveMutedWords,
    viewerHasActiveHideMutedWords:
      hydrationOptions?.viewerHasActiveHideMutedWords,
    viewerHasActiveWarnMutedWords:
      hydrationOptions?.viewerHasActiveWarnMutedWords,
    mutedWordsContext: 'profile',
    moderationListGate: hydrationOptions?.moderationListGate,
  });
  return { items, total: batch.total };
}

userRoutes.get('/:id/activity', async (c) => {
  const rawId = c.req.param('id');
  const tab = c.req.query('tab');
  const limitRaw = c.req.query('limit');
  const offsetRaw = c.req.query('offset');
  const collectionId = (c.req.query('collectionId') || '').trim();
  const shouldPreloadBookmarkCollection =
    tab === 'bookmarks' &&
    Boolean(collectionId) &&
    collectionId !== 'uncategorized';

  const nowIso = new Date().toISOString();
  const {
    user: sessionUser,
    hasActiveHideMutedWords: viewerHasActiveHideMutedWords,
    hasActiveWarnMutedWords: viewerHasActiveWarnMutedWords,
    moderationListGate,
    bookmarkCollectionRow,
  } = await getSessionUserForFeed(
    c,
    nowIso,
    shouldPreloadBookmarkCollection
      ? { bookmarkCollectionId: collectionId }
      : undefined,
  );
  if (rawId === 'me' && !sessionUser) {
    return c.json({ error: '请先登录' }, 401);
  }
  const targetId = rawId === 'me' ? sessionUser!.id : rawId;

  const limit = limitRaw !== undefined ? Number(limitRaw) : 24;
  const offset = offsetRaw !== undefined ? Number(offsetRaw) : 0;

  if (
    (tab !== 'posts' &&
      tab !== 'media' &&
      tab !== 'likes' &&
      tab !== 'comments' &&
      tab !== 'replies' &&
      tab !== 'bookmarks') ||
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > 50 ||
    !Number.isInteger(offset) ||
    offset < 0
  ) {
    return c.json({ error: '查询参数无效' }, 400);
  }

  const visFilter = buildViewerPostVisibilityCondition(sessionUser?.id ?? null);

  c.header('Vary', 'Cookie');
  c.header('Cache-Control', 'private, no-store');

  let prefetchedCanSeeFollowers: boolean | null = null;

  if (tab === 'bookmarks') {
    if (!sessionUser) {
      return c.json({ error: '请先登录' }, 401);
    }
    if (targetId !== sessionUser.id) {
      return c.json({ error: '无权查看他人的收藏列表' }, 403);
    }
  } else if (!sessionUser) {
    const targetVisibility = await c.env.DB.prepare(
      "SELECT id, COALESCE(hide_from_logged_out, 0) AS hide_from_logged_out FROM users WHERE id = ? AND status = 'active' LIMIT 1",
    )
      .bind(targetId)
      .first<{ id: string; hide_from_logged_out: number }>();
    if (!targetVisibility) {
      return c.json({ error: '用户不存在' }, 404);
    }
    if (targetVisibility.hide_from_logged_out) {
      return c.json({
        tab,
        items: [],
        total: 0,
        restrictedForLoggedOut: true,
      });
    }
  } else if (sessionUser && sessionUser.id !== targetId) {
    const blockStmt = buildHasBlockBetweenStatement(
      c.env.DB,
      sessionUser.id,
      targetId,
    );
    const hasRawProfileSearchParams =
      tab === 'posts' &&
      Boolean(
        (c.req.query('q') || '').trim() ||
          (c.req.query('tag') || '').trim() ||
          (c.req.query('has') || '').trim() ||
          (c.req.query('exclude') || '').trim() ||
          (c.req.query('mentions') || '').trim() ||
          (c.req.query('domain') || '').trim(),
      );
    if (tab === 'posts' && !hasRawProfileSearchParams) {
      const followStmt = c.env.DB.prepare(
        'SELECT 1 AS ok FROM user_follows WHERE follower_id = ? AND following_id = ? LIMIT 1',
      ).bind(sessionUser.id, targetId);
      const [blockRes, followRes] = await c.env.DB.batch([
        blockStmt,
        followStmt,
      ]);
      const blockRow =
        (blockRes.results?.[0] as { ok: number } | undefined) ?? null;
      if (blockRow?.ok) {
        return c.json({ tab, items: [], total: 0 });
      }
      const followRow =
        (followRes.results?.[0] as { ok: number } | undefined) ?? null;
      prefetchedCanSeeFollowers = Boolean(followRow?.ok);
    } else {
      const blockRow = await blockStmt.first<{ ok: number }>();
      if (blockRow?.ok) {
        return c.json({ tab, items: [], total: 0 });
      }
    }
  }

  if (tab === 'bookmarks') {
    if (!sessionUser) {
      return c.json({ error: '请先登录' }, 401);
    }
    const viewerId = sessionUser.id;

    const q = (c.req.query('q') || '').trim();
    const tagRaw = (c.req.query('tag') || '').trim();
    const authorRaw = (c.req.query('author') || '').trim();
    const sinceRaw = (c.req.query('since') || '').trim();
    const untilRaw = (c.req.query('until') || '').trim();
    const langRaw = (c.req.query('lang') || '').trim();
    const hasRaw = (c.req.query('has') || '').trim();
    const excludeRaw = (c.req.query('exclude') || '').trim();
    const mentionsRaw = (c.req.query('mentions') || '').trim();
    const domainRaw = (c.req.query('domain') || '').trim();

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

    if (collectionId && collectionId !== 'uncategorized') {
      if (!bookmarkCollectionRow) {
        return c.json({ error: '收藏夹不存在' }, 404);
      }
      if (bookmarkCollectionRow.owner_id !== viewerId) {
        return c.json({ error: '无权访问他人的私密收藏夹' }, 403);
      }
    }

    const resolvedUsers = await resolvePostSearchUserFilters(
      c.env.DB,
      parsedSearch,
      viewerId,
    );
    if (resolvedUsers.hasImpossibleMatch) {
      return c.json({
        tab,
        items: [],
        total: 0,
        collectionIdsByPost: {},
      });
    }

    const conditions: string[] = ['pb.user_id = ?'];
    const filterParams: (string | number)[] = [targetId];

    if (collectionId === 'uncategorized') {
      conditions.push(
        `NOT EXISTS (
          SELECT 1 FROM bookmark_collection_items bci
          WHERE bci.user_id = pb.user_id AND bci.post_id = pb.post_id
        )`,
      );
    } else if (collectionId) {
      conditions.push(
        `EXISTS (
          SELECT 1 FROM bookmark_collection_items bci
          WHERE bci.collection_id = ? AND bci.user_id = pb.user_id AND bci.post_id = pb.post_id
        )`,
      );
      filterParams.push(collectionId);
    }

    appendPostSearchConditions(conditions, filterParams, {
      parsedSearch,
      resolvedAuthorIds: resolvedUsers.resolvedAuthorIds,
      resolvedExcludeAuthorIds: resolvedUsers.resolvedExcludeAuthorIds,
      resolvedMentionUserGroups: resolvedUsers.resolvedMentionUserGroups,
      resolvedExcludeMentionUserIds:
        resolvedUsers.resolvedExcludeMentionUserIds,
      currentUserId: viewerId,
      explicitTagMode: 'exists',
    });

    conditions.push(visFilter.clause);
    filterParams.push(...visFilter.params);

    const authorSafety = buildAuthorVisibilityFilter(
      'p.author_id',
      viewerId,
      nowIso,
      moderationListGate,
    );
    conditions.push(...authorSafety.clauses);
    filterParams.push(...authorSafety.params);

    if (viewerHasActiveHideMutedWords) {
      const mutedWords = buildPostMutedWordsFilter(
        'p',
        viewerId,
        nowIso,
        'profile',
      );
      conditions.push(...mutedWords.clauses);
      filterParams.push(...mutedWords.params);
    }

    const whereClause = `WHERE ${conditions.join(' AND ')}`;
    const bookmarksQuery = buildPostSelectQuery({
      fromClause: 'FROM post_bookmarks pb JOIN posts p ON p.id = pb.post_id',
      includeViewerState: true,
      fixedBookmarkedByMe: true,
      contentMode: 'list',
      whereClause,
      orderByClause: 'ORDER BY pb.created_at DESC',
      limitClause: 'LIMIT ? OFFSET ?',
    });

    const result = await runUserActivityPostsBatch(
      c.env.DB,
      targetId,
      c.env.DB.prepare(
        `SELECT COUNT(*) AS total
         FROM post_bookmarks pb
         JOIN posts p ON p.id = pb.post_id
         ${whereClause}`,
      ).bind(...filterParams),
      c.env.DB.prepare(bookmarksQuery).bind(
        viewerId,
        viewerId,
        viewerId,
        ...filterParams,
        limit,
        offset,
      ),
      viewerId,
      {
        nowIso,
        viewerHasActiveHideMutedWords,
        viewerHasActiveWarnMutedWords,
        moderationListGate,
      },
    );
    if (!result) {
      return c.json({ error: '用户不存在' }, 404);
    }

    const collectionIdsByPost: Record<string, string[]> = {};
    if (result.items.length > 0) {
      const postIds = result.items.map((p) => p.id);
      const placeholders = postIds.map(() => '?').join(', ');
      const mappingRes = await c.env.DB.prepare(
        `SELECT post_id, collection_id
         FROM bookmark_collection_items
         WHERE user_id = ? AND post_id IN (${placeholders})`,
      )
        .bind(viewerId, ...postIds)
        .all<{ post_id: string; collection_id: string }>();

      for (const row of mappingRes.results ?? []) {
        const list = collectionIdsByPost[row.post_id] ?? [];
        list.push(row.collection_id);
        collectionIdsByPost[row.post_id] = list;
      }
    }

    return c.json({
      tab,
      items: result.items,
      total: result.total,
      collectionIdsByPost,
    });
  }

  const skipTargetUserCheck = !sessionUser || sessionUser.id === targetId;
  const viewerStateParams: string[] = sessionUser
    ? [sessionUser.id, sessionUser.id, sessionUser.id, sessionUser.id]
    : [];
  const respondActivityPostsBatch = async (
    countStmt: D1PreparedStatement,
    listStmt: D1PreparedStatement,
    boundedFallback?: BoundedProfilePostsFallbackOptions,
  ) => {
    const result = await runUserActivityPostsBatch(
      c.env.DB,
      targetId,
      countStmt,
      listStmt,
      sessionUser?.id,
      {
        nowIso,
        viewerHasActiveHideMutedWords,
        viewerHasActiveWarnMutedWords,
        moderationListGate,
        skipTargetUserCheck,
        ...(boundedFallback ? { boundedFallback } : {}),
      },
    );
    if (!result) {
      return c.json({ error: '用户不存在' }, 404);
    }
    return c.json({ tab, items: result.items, total: result.total });
  };

  if (tab === 'posts') {
    const profileSearch = parseProfileActivitySearch({
      qRaw: c.req.query('q'),
      tagRaw: c.req.query('tag'),
      hasRaw: c.req.query('has'),
      excludeRaw: c.req.query('exclude'),
      mentionsRaw: c.req.query('mentions'),
      domainRaw: c.req.query('domain'),
      viewerHasActiveMutedWords: viewerHasActiveHideMutedWords,
      viewerId: sessionUser?.id ?? null,
      nowIso,
    });
    if (!profileSearch.ok) {
      return c.json({ error: profileSearch.error }, 400);
    }
    if (profileSearch.parsedSearch.requireMentionCurrentUser && !sessionUser) {
      return c.json({ error: '请先登录后再使用 mentions:me 筛选动态' }, 401);
    }
    if (profileSearch.parsedSearch.excludeMentionCurrentUser && !sessionUser) {
      return c.json({ error: '请先登录后再使用 -mentions:me 筛选动态' }, 401);
    }

    const { hasFilters: hasProfileSearchFilters, mutedWords } = profileSearch;

    if (hasProfileSearchFilters) {
      const resolvedUsers = await resolvePostSearchUserFilters(
        c.env.DB,
        profileSearch.parsedSearch,
        sessionUser?.id ?? null,
      );
      if (resolvedUsers.hasImpossibleMatch) {
        return c.json({ tab, items: [], total: 0 });
      }

      const conditions: string[] = ['p.author_id = ?', visFilter.clause];
      const filterParams: (string | number)[] = [targetId, ...visFilter.params];

      appendProfileActivitySearchFilters(
        conditions,
        filterParams,
        profileSearch,
        {
          resolvedUsers,
          currentUserId: sessionUser?.id ?? null,
        },
      );

      const whereClause = `WHERE ${conditions.join(' AND ')}`;
      const listSql = buildPostSelectQuery({
        includeViewerState: Boolean(sessionUser),
        contentMode: 'list',
        whereClause,
        orderByClause: 'ORDER BY p.created_at DESC, p.id DESC',
        limitClause: 'LIMIT ? OFFSET ?',
      });
      const listStmt = c.env.DB.prepare(listSql).bind(
        ...viewerStateParams,
        ...filterParams,
        limit,
        offset,
      );

      return respondActivityPostsBatch(
        c.env.DB.prepare(
          `SELECT COUNT(*) AS total
           FROM posts p
           ${whereClause}`,
        ).bind(...filterParams),
        listStmt,
      );
    }

    let canSeeFollowers = false;
    if (sessionUser) {
      if (sessionUser.id === targetId) {
        canSeeFollowers = true;
      } else if (prefetchedCanSeeFollowers !== null) {
        canSeeFollowers = prefetchedCanSeeFollowers;
      } else {
        const followRow = await c.env.DB.prepare(
          'SELECT 1 AS ok FROM user_follows WHERE follower_id = ? AND following_id = ? LIMIT 1',
        )
          .bind(sessionUser.id, targetId)
          .first<{ ok: number }>();
        canSeeFollowers = Boolean(followRow?.ok);
      }
    }

    const usePublicOrMentioned = Boolean(sessionUser && !canSeeFollowers);
    const visibilityMode: ProfilePostsVisibilityMode = canSeeFollowers
      ? 'all'
      : usePublicOrMentioned
        ? 'public_or_mentioned'
        : 'public_only';

    const postsEventsCte = canSeeFollowers
      ? PROFILE_POSTS_EVENTS_CTE
      : usePublicOrMentioned
        ? PROFILE_POSTS_EVENTS_CTE_PUBLIC_OR_MENTIONED
        : PROFILE_POSTS_EVENTS_CTE_PUBLIC_ONLY;
    const boundedPostsEventsCte = canSeeFollowers
      ? PROFILE_POSTS_BOUNDED_EVENTS_CTE
      : usePublicOrMentioned
        ? PROFILE_POSTS_BOUNDED_EVENTS_CTE_PUBLIC_OR_MENTIONED
        : PROFILE_POSTS_BOUNDED_EVENTS_CTE_PUBLIC_ONLY;

    const branchLimit = computeProfilePostsBranchLimit(offset, limit);
    const cteParams =
      usePublicOrMentioned && sessionUser
        ? [targetId, targetId, sessionUser.id, targetId]
        : [targetId, targetId, targetId];
    const boundedCteParams: (string | number)[] =
      usePublicOrMentioned && sessionUser
        ? [
            targetId,
            targetId,
            sessionUser.id,
            targetId,
            sessionUser.id,
            branchLimit,
            targetId,
            branchLimit,
          ]
        : [targetId, targetId, targetId, branchLimit, targetId, branchLimit];

    const countParams: (string | number)[] = [
      targetId,
      ...(usePublicOrMentioned && sessionUser ? [sessionUser.id] : []),
      ...(mutedWords ? mutedWords.params : []),
      targetId,
      targetId,
      ...(mutedWords ? mutedWords.params : []),
    ];

    const countStmt = mutedWords
      ? c.env.DB.prepare(
          buildProfilePostsCountQuery(visibilityMode, mutedWords.clauses),
        ).bind(...countParams)
      : c.env.DB.prepare(
          canSeeFollowers
            ? PROFILE_POSTS_WITH_REPOSTS_COUNT
            : usePublicOrMentioned
              ? PROFILE_POSTS_WITH_REPOSTS_COUNT_PUBLIC_OR_MENTIONED
              : PROFILE_POSTS_WITH_REPOSTS_COUNT_PUBLIC_ONLY,
        ).bind(...countParams);

    const boundedListStmt = sessionUser
      ? mutedWords
        ? c.env.DB.prepare(
            `${boundedPostsEventsCte}
${buildPostSelectQuery({
  ...PROFILE_POSTS_WITH_REPOSTS_BOUNDED_LIST_OPTIONS,
  includeViewerState: true,
  whereClause: `WHERE ${mutedWords.clauses.join(' AND ')}`,
})}`,
          ).bind(
            ...boundedCteParams,
            ...viewerStateParams,
            ...mutedWords.params,
            limit,
            offset,
          )
        : c.env.DB.prepare(
            canSeeFollowers
              ? PROFILE_POSTS_WITH_REPOSTS_BOUNDED_LIST_AUTH
              : PROFILE_POSTS_WITH_REPOSTS_BOUNDED_LIST_AUTH_PUBLIC_OR_MENTIONED,
          ).bind(...boundedCteParams, ...viewerStateParams, limit, offset)
      : c.env.DB.prepare(PROFILE_POSTS_WITH_REPOSTS_BOUNDED_LIST_ANON).bind(
          ...boundedCteParams,
          limit,
          offset,
        );

    const fallbackListStmt = sessionUser
      ? mutedWords
        ? c.env.DB.prepare(
            `${postsEventsCte}
${buildPostSelectQuery({
  ...PROFILE_POSTS_WITH_REPOSTS_LIST_OPTIONS,
  includeViewerState: true,
  whereClause: `WHERE ${mutedWords.clauses.join(' AND ')}`,
})}`,
          ).bind(
            ...cteParams,
            ...viewerStateParams,
            ...mutedWords.params,
            limit,
            offset,
          )
        : c.env.DB.prepare(
            canSeeFollowers
              ? PROFILE_POSTS_WITH_REPOSTS_LIST_AUTH
              : PROFILE_POSTS_WITH_REPOSTS_LIST_AUTH_PUBLIC_OR_MENTIONED,
          ).bind(...cteParams, ...viewerStateParams, limit, offset)
      : c.env.DB.prepare(PROFILE_POSTS_WITH_REPOSTS_LIST_ANON).bind(
          ...cteParams,
          limit,
          offset,
        );

    return respondActivityPostsBatch(countStmt, boundedListStmt, {
      fallbackListStmt,
      limit,
      offset,
      postsBranchLimit: branchLimit,
      repostsBranchLimit: branchLimit,
    });
  }

  if (tab === 'media') {
    const profileSearch = parseProfileActivitySearch({
      qRaw: c.req.query('q'),
      tagRaw: c.req.query('tag'),
      hasRaw: c.req.query('has'),
      excludeRaw: c.req.query('exclude'),
      mentionsRaw: c.req.query('mentions'),
      domainRaw: c.req.query('domain'),
      viewerHasActiveMutedWords: viewerHasActiveHideMutedWords,
      viewerId: sessionUser?.id ?? null,
      nowIso,
    });
    if (!profileSearch.ok) {
      return c.json({ error: profileSearch.error }, 400);
    }
    if (profileSearch.parsedSearch.requireMentionCurrentUser && !sessionUser) {
      return c.json({ error: '请先登录后再使用 mentions:me 筛选动态' }, 401);
    }
    if (profileSearch.parsedSearch.excludeMentionCurrentUser && !sessionUser) {
      return c.json({ error: '请先登录后再使用 -mentions:me 筛选动态' }, 401);
    }

    const resolvedUsers = profileSearch.hasFilters
      ? await resolvePostSearchUserFilters(
          c.env.DB,
          profileSearch.parsedSearch,
          sessionUser?.id ?? null,
        )
      : null;
    if (resolvedUsers?.hasImpossibleMatch) {
      return c.json({ tab, items: [], total: 0 });
    }

    const mediaWhereConditions = [
      'p.author_id = ?',
      POST_HAS_MEDIA_CONDITION,
      visFilter.clause,
    ];
    const mediaFilterParams: (string | number)[] = [
      targetId,
      ...visFilter.params,
    ];
    appendProfileActivitySearchFilters(
      mediaWhereConditions,
      mediaFilterParams,
      profileSearch,
      {
        resolvedUsers,
        currentUserId: sessionUser?.id ?? null,
      },
    );
    const mediaWhereClause = `WHERE ${mediaWhereConditions.join(' AND ')}`;

    const mediaListSql = buildPostSelectQuery({
      includeViewerState: Boolean(sessionUser),
      contentMode: 'list',
      whereClause: mediaWhereClause,
      orderByClause: 'ORDER BY p.created_at DESC',
      limitClause: 'LIMIT ? OFFSET ?',
    });
    const listStmt = c.env.DB.prepare(mediaListSql).bind(
      ...viewerStateParams,
      ...mediaFilterParams,
      limit,
      offset,
    );

    return respondActivityPostsBatch(
      c.env.DB.prepare(
        `SELECT COUNT(*) AS total
         FROM posts p
         ${mediaWhereClause}`,
      ).bind(...mediaFilterParams),
      listStmt,
    );
  }

  if (tab === 'likes') {
    const mutedWords =
      viewerHasActiveHideMutedWords && sessionUser
        ? buildPostMutedWordsFilter('p', sessionUser.id, nowIso, 'profile')
        : null;
    const likesWhereConditions = ['pl.user_id = ?', visFilter.clause];
    const likesFilterParams: (string | number)[] = [
      targetId,
      ...visFilter.params,
    ];
    if (mutedWords) {
      likesWhereConditions.push(...mutedWords.clauses);
      likesFilterParams.push(...mutedWords.params);
    }
    const likesWhereClause = `WHERE ${likesWhereConditions.join(' AND ')}`;

    const likesListSql = buildPostSelectQuery({
      fromClause: 'FROM post_likes pl JOIN posts p ON p.id = pl.post_id',
      includeViewerState: Boolean(sessionUser),
      contentMode: 'list',
      whereClause: likesWhereClause,
      orderByClause: 'ORDER BY pl.created_at DESC',
      limitClause: 'LIMIT ? OFFSET ?',
    });
    const listStmt = c.env.DB.prepare(likesListSql).bind(
      ...viewerStateParams,
      ...likesFilterParams,
      limit,
      offset,
    );

    return respondActivityPostsBatch(
      c.env.DB.prepare(
        `SELECT COUNT(*) AS total
         FROM post_likes pl
         JOIN posts p ON p.id = pl.post_id
         ${likesWhereClause}`,
      ).bind(...likesFilterParams),
      listStmt,
    );
  }

  if (tab === 'comments') {
    const mutedWords =
      viewerHasActiveHideMutedWords && sessionUser
        ? buildCommentMutedWordsFilter('cm', sessionUser.id, nowIso, 'profile')
        : null;
    const commentsWhereConditions = ['cm.author_id = ?', visFilter.clause];
    const commentsFilterParams: (string | number)[] = [
      targetId,
      ...visFilter.params,
    ];
    if (mutedWords) {
      commentsWhereConditions.push(...mutedWords.clauses);
      commentsFilterParams.push(...mutedWords.params);
    }
    const commentsWhereClause = `WHERE ${commentsWhereConditions.join(' AND ')}`;

    const batch = await runUserActivityBatch<CommentActivityRow>(
      c.env.DB,
      targetId,
      c.env.DB.prepare(
        `SELECT COUNT(*) AS total
         FROM comments cm
         JOIN posts p ON p.id = cm.post_id
         ${commentsWhereClause}`,
      ).bind(...commentsFilterParams),
      c.env.DB.prepare(
        `SELECT cm.id, cm.post_id, ${buildContentPreviewSqlExpr('p.content', 'post_content', CONTENT_PREVIEW_80_SQL_PREFIX_CHARS)},
                COALESCE(p.content_warning, '') AS post_content_warning,
                COALESCE(p.self_labels_json, '[]') AS post_self_labels_json,
                COALESCE(p.is_sensitive, 0) AS post_is_sensitive,
                cm.content, cm.created_at,
                u.id AS author_id, u.nickname AS author_nickname, u.avatar_seed AS author_avatar_seed,
                COALESCE(up.avatar_url, '') AS author_avatar_url
         FROM comments cm
         JOIN posts p ON p.id = cm.post_id
         JOIN users u ON u.id = cm.author_id
         LEFT JOIN user_profiles up ON up.user_id = u.id
         ${commentsWhereClause}
         ORDER BY cm.created_at DESC
         LIMIT ? OFFSET ?`,
      ).bind(...commentsFilterParams, limit, offset),
      skipTargetUserCheck,
    );
    if (!batch) {
      return c.json({ error: '用户不存在' }, 404);
    }

    return c.json({
      tab,
      items: batch.rows.map((cm) => {
        const projection = projectProtectedContent({
          content: cm.post_content,
          contentWarning: cm.post_content_warning,
          selfLabels: cm.post_self_labels_json,
          isSensitive: cm.post_is_sensitive,
          maxLength: 80,
        });
        return {
          id: cm.id,
          postId: cm.post_id,
          postContentPreview: projection.summaryText,
          postContentWarning: projection.contentWarning,
          ...(projection.hasSelfLabels
            ? { postSelfLabels: projection.selfLabels }
            : {}),
          postIsSensitive: projection.isSensitive,
          content: cm.content,
          author: {
            id: cm.author_id,
            nickname: cm.author_nickname,
            avatarSeed: cm.author_avatar_seed,
            avatarUrl: cm.author_avatar_url ?? '',
          },
          createdAt: cm.created_at,
        };
      }),
      total: batch.total,
    });
  }

  // tab === 'replies'
  const mutedWords =
    viewerHasActiveHideMutedWords && sessionUser
      ? buildCommentMutedWordsFilter('cr', sessionUser.id, nowIso, 'profile')
      : null;
  const repliesWhereConditions = [visFilter.clause];
  const repliesFilterParams: (string | number)[] = [...visFilter.params];
  if (mutedWords) {
    repliesWhereConditions.push(...mutedWords.clauses);
    repliesFilterParams.push(...mutedWords.params);
  }
  const repliesWhereClause = `WHERE ${repliesWhereConditions.join(' AND ')}`;

  const batch = await runUserActivityBatch<ReplyActivityRow>(
    c.env.DB,
    targetId,
    c.env.DB.prepare(
      `${MATCHED_REPLIES_CTE}
SELECT COUNT(*) AS total
FROM matched_replies mr
JOIN comment_replies cr ON cr.id = mr.id
JOIN comments cm ON cm.id = cr.comment_id
JOIN posts p ON p.id = cr.post_id
${repliesWhereClause}`,
    ).bind(targetId, targetId, targetId, ...repliesFilterParams),
    c.env.DB.prepare(
      `${MATCHED_REPLIES_CTE}
SELECT cr.id, cr.comment_id, cr.post_id, ${buildContentPreviewSqlExpr('p.content', 'post_content', CONTENT_PREVIEW_80_SQL_PREFIX_CHARS)},
       COALESCE(p.content_warning, '') AS post_content_warning,
       COALESCE(p.self_labels_json, '[]') AS post_self_labels_json,
       COALESCE(p.is_sensitive, 0) AS post_is_sensitive,
       cm.content AS parent_comment_content,
       cr.content, cr.created_at,
       u.id AS author_id, u.nickname AS author_nickname, u.avatar_seed AS author_avatar_seed,
       COALESCE(up.avatar_url, '') AS author_avatar_url,
       cr.reply_to_user_id, ru.nickname AS reply_to_nickname
FROM matched_replies mr
JOIN comment_replies cr ON cr.id = mr.id
JOIN comments cm ON cm.id = cr.comment_id
JOIN posts p ON p.id = cr.post_id
JOIN users u ON u.id = cr.author_id
LEFT JOIN user_profiles up ON up.user_id = u.id
LEFT JOIN users ru ON ru.id = cr.reply_to_user_id
${repliesWhereClause}
ORDER BY cr.created_at DESC
LIMIT ? OFFSET ?`,
    ).bind(targetId, targetId, targetId, ...repliesFilterParams, limit, offset),
    skipTargetUserCheck,
  );
  if (!batch) {
    return c.json({ error: '用户不存在' }, 404);
  }

  return c.json({
    tab,
    items: batch.rows.map((r) => {
      const projection = projectProtectedContent({
        content: r.post_content,
        contentWarning: r.post_content_warning,
        selfLabels: r.post_self_labels_json,
        isSensitive: r.post_is_sensitive,
        maxLength: 80,
      });
      return {
        id: r.id,
        commentId: r.comment_id,
        postId: r.post_id,
        postContentPreview: projection.summaryText,
        postContentWarning: projection.contentWarning,
        ...(projection.hasSelfLabels
          ? { postSelfLabels: projection.selfLabels }
          : {}),
        postIsSensitive: projection.isSensitive,
        parentCommentContent: r.parent_comment_content,
        content: r.content,
        direction:
          r.author_id === targetId ? ('sent' as const) : ('received' as const),
        author: {
          id: r.author_id,
          nickname: r.author_nickname,
          avatarSeed: r.author_avatar_seed,
          avatarUrl: r.author_avatar_url ?? '',
        },
        replyToUser:
          r.reply_to_user_id && r.reply_to_nickname
            ? { id: r.reply_to_user_id, nickname: r.reply_to_nickname }
            : null,
        createdAt: r.created_at,
      };
    }),
    total: batch.total,
  });
});
