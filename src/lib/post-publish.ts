import type {
  D1Database,
  D1PreparedStatement,
  ExecutionContext,
} from '@cloudflare/workers-types';
import {
  hasMediaSensitiveSelfLabel,
  type PostSelfLabel,
} from '../../shared/display-preferences';
import {
  type PostLanguageCode,
  sanitizePostLanguage,
} from '../../shared/languages';
import { tryPushToAutoDevStudio } from '../routes/signals';
import type { Bindings } from '../types';
import { type BackgroundContext, runInBackground } from './background';
import { projectProtectedContent } from './content-protection';
import { sha256Hex } from './crypto';
import {
  type FeedbackTicketSummary,
  serializeFeedbackTicket,
} from './feedback-tickets';
import {
  buildResolveMentionCandidateStatements,
  type MentionUserLookupRow,
  type ResolvedMention,
  resolveMentionTokensFromCandidates,
  sortMentionCandidates,
} from './mentions';
import { createOrUpdateNotification } from './notifications';
import { isReservedOfficialUserId } from './official';
import { type SanitizedPollInput, sanitizePollInput } from './polls';
import { fanOutNewPostNotifications } from './post-subscriptions';
import { buildTopicHeatDeltaStatement, TOPIC_HEAT_WEIGHTS } from './post-tags';
import {
  canViewPostVisibility,
  isValidPostVisibility,
  normalizePostVisibility,
  POST_QUOTE_VISIBILITY_ERROR,
  type PostVisibility,
} from './post-visibility';
import {
  type PostImageItem,
  type QuotedPostRow,
  type QuotedPostSummary,
  serializeQuotedPost,
} from './posts-query';
import {
  buildQuotePermissionStatements,
  evaluateQuotePermission,
  isValidQuotePolicy,
  normalizeQuotePolicy,
  type QuotePolicy,
} from './quote-policy';
import {
  createSinglePublishRealtimeBudget,
  type RealtimePushBudget,
} from './realtime';
import {
  deriveLegacyReplyPolicy,
  isValidReplyPolicy,
  type ReplyPolicy,
  type ReplyRule,
  serializeReplyRulesJson,
  validateReplyRulesInput,
} from './reply-policy';
import {
  mergePostTags,
  sanitizeContentWarning,
  sanitizeHideLinkPreview,
  sanitizeIsSensitive,
  sanitizePostImages,
  sanitizePostSelfLabels,
  sanitizeTags,
} from './validation';

export type PublishWaitUntilContext = Pick<ExecutionContext, 'waitUntil'>;

export interface PostPolicyInput {
  replyPolicy?: unknown;
  replyRules?: unknown;
  quotePolicy?: unknown;
  visibility?: unknown;
}

export interface ValidatedPostPolicies {
  replyPolicy: ReplyPolicy;
  replyRules: ReplyRule[] | null;
  replyRulesJson: string | null;
  quotePolicy: QuotePolicy;
  visibility: PostVisibility;
}

export type ValidatePostPoliciesResult =
  | { ok: true; value: ValidatedPostPolicies }
  | { ok: false; status: 400; error: string };

export function validatePostPolicies(
  input: PostPolicyInput,
): ValidatePostPoliciesResult {
  let replyPolicy: ReplyPolicy = 'everyone';
  let replyRules: ReplyRule[] | null = null;
  let replyRulesJson: string | null = null;

  if (input.replyRules !== undefined) {
    const validatedRules = validateReplyRulesInput(input.replyRules);
    if (!validatedRules.ok) {
      return { ok: false, status: 400, error: validatedRules.error };
    }
    replyRules = validatedRules.rules;
    replyRulesJson = serializeReplyRulesJson(replyRules);
    replyPolicy = deriveLegacyReplyPolicy(replyRules);
  } else if (
    input.replyPolicy !== undefined &&
    input.replyPolicy !== null &&
    input.replyPolicy !== ''
  ) {
    if (!isValidReplyPolicy(input.replyPolicy)) {
      return { ok: false, status: 400, error: '评论权限参数无效' };
    }
    replyPolicy = input.replyPolicy;
  }

  let quotePolicy: QuotePolicy = 'everyone';
  if (
    input.quotePolicy !== undefined &&
    input.quotePolicy !== null &&
    input.quotePolicy !== ''
  ) {
    if (!isValidQuotePolicy(input.quotePolicy)) {
      return { ok: false, status: 400, error: '引用权限参数无效' };
    }
    quotePolicy = input.quotePolicy;
  }

  let visibility: PostVisibility = 'public';
  if (
    input.visibility !== undefined &&
    input.visibility !== null &&
    input.visibility !== ''
  ) {
    if (!isValidPostVisibility(input.visibility)) {
      return { ok: false, status: 400, error: '可见范围参数无效' };
    }
    visibility = input.visibility;
  }

  return {
    ok: true,
    value: {
      replyPolicy,
      replyRules,
      replyRulesJson,
      quotePolicy,
      visibility,
    },
  };
}

export interface PostContentPayloadInput {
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
}

export interface ValidatePostContentOptions {
  /** 1-based item index for thread posts to format `第 N 条动态...` errors */
  itemNumber?: number;
  /** Whether quoting is permitted on this item (false for non-root thread posts) */
  allowQuote?: boolean;
}

export interface ValidatedPostContentPayload {
  content: string;
  imageUrl: string;
  images: PostImageItem[];
  tags: string[];
  contentWarning: string;
  selfLabels: PostSelfLabel[];
  isSensitive: boolean;
  hideLinkPreview: boolean;
  quotedPostId: string | null;
  poll: SanitizedPollInput | null;
  language: PostLanguageCode | null;
}

export type ValidatePostContentResult =
  | { ok: true; value: ValidatedPostContentPayload }
  | { ok: false; status: 400; error: string };

export function validatePostContentPayload(
  input: PostContentPayloadInput,
  options?: ValidatePostContentOptions,
): ValidatePostContentResult {
  const itemPrefix =
    options?.itemNumber !== undefined ? `第 ${options.itemNumber} 条动态` : '';
  const allowQuote = options?.allowQuote ?? true;

  const content = typeof input.content === 'string' ? input.content.trim() : '';
  if (content.length < 1 || content.length > 5000) {
    return {
      ok: false,
      status: 400,
      error: itemPrefix
        ? `${itemPrefix}正文长度需在 1 到 5000 个字符之间`
        : '正文长度需在 1 到 5000 个字符之间',
    };
  }

  const cwResult = sanitizeContentWarning(input.contentWarning);
  if (!cwResult.ok) {
    return {
      ok: false,
      status: 400,
      error: itemPrefix ? `${itemPrefix}：${cwResult.error}` : cwResult.error,
    };
  }

  const sensitiveResult = sanitizeIsSensitive(input.isSensitive);
  if (!sensitiveResult.ok) {
    return {
      ok: false,
      status: 400,
      error: itemPrefix
        ? `${itemPrefix}：${sensitiveResult.error}`
        : sensitiveResult.error,
    };
  }

  const selfLabelsResult = sanitizePostSelfLabels(input.selfLabels);
  if (!selfLabelsResult.ok) {
    return {
      ok: false,
      status: 400,
      error: itemPrefix
        ? `${itemPrefix}：${selfLabelsResult.error}`
        : selfLabelsResult.error,
    };
  }
  const effectiveIsSensitive =
    sensitiveResult.value || hasMediaSensitiveSelfLabel(selfLabelsResult.value);

  const hideLinkPreviewResult = sanitizeHideLinkPreview(input.hideLinkPreview);
  if (!hideLinkPreviewResult.ok) {
    return {
      ok: false,
      status: 400,
      error: itemPrefix
        ? `${itemPrefix}：${hideLinkPreviewResult.error}`
        : hideLinkPreviewResult.error,
    };
  }

  const imagesResult = sanitizePostImages(input.images, input.imageUrl);
  if (!imagesResult.ok) {
    return {
      ok: false,
      status: 400,
      error: itemPrefix
        ? `${itemPrefix}：${imagesResult.error}`
        : imagesResult.error,
    };
  }
  const { images, primaryImageUrl: imageUrl } = imagesResult;

  const pollResult = sanitizePollInput(input.poll);
  if (!pollResult.ok) {
    return {
      ok: false,
      status: 400,
      error: itemPrefix
        ? `${itemPrefix}：${pollResult.error}`
        : pollResult.error,
    };
  }
  const poll = pollResult.poll;

  if (poll && (images.length > 0 || imageUrl.length > 0)) {
    return {
      ok: false,
      status: 400,
      error: itemPrefix
        ? `${itemPrefix}的图片与投票不能同时添加，请仅选择其一`
        : '图片与投票不能同时添加，请仅选择其一',
    };
  }

  const extraTags = sanitizeTags(input.tags);
  if (extraTags === null) {
    return {
      ok: false,
      status: 400,
      error: itemPrefix
        ? `${itemPrefix}的话题标签格式无效`
        : '话题标签格式无效',
    };
  }

  let quotedPostId: string | null = null;
  if (
    input.quotedPostId !== undefined &&
    input.quotedPostId !== null &&
    input.quotedPostId !== ''
  ) {
    if (!allowQuote) {
      return { ok: false, status: 400, error: '引用动态仅支持附加在串联首帖' };
    }
    if (typeof input.quotedPostId !== 'string' || !input.quotedPostId.trim()) {
      return { ok: false, status: 400, error: '引用动态参数无效' };
    }
    quotedPostId = input.quotedPostId.trim();
  }

  const languageResult = sanitizePostLanguage(input.language);
  if (!languageResult.ok) {
    return {
      ok: false,
      status: 400,
      error: itemPrefix
        ? `${itemPrefix}：${languageResult.error}`
        : languageResult.error,
    };
  }

  const tags = mergePostTags(content, extraTags);

  return {
    ok: true,
    value: {
      content,
      imageUrl,
      images,
      tags,
      contentWarning: cwResult.value,
      selfLabels: selfLabelsResult.value,
      isSensitive: effectiveIsSensitive,
      hideLinkPreview: hideLinkPreviewResult.value,
      quotedPostId,
      poll,
      language: languageResult.value,
    },
  };
}

export const QUOTED_POST_SELECT_BASE_SQL = `SELECT p.id, p.author_id, p.content, p.image_url, p.images_json, p.tags_json, p.content_warning, p.self_labels_json, p.is_sensitive, p.quote_policy, p.visibility, p.created_at, p.edited_at,
              u.nickname AS author_nickname, u.avatar_seed AS author_avatar_seed,
              COALESCE(up.avatar_url, '') AS author_avatar_url,
              CASE WHEN oa.user_id IS NOT NULL THEN 1 ELSE 0 END AS author_is_official,
              COALESCE(oa.badge_label, '') AS author_official_badge,
              COALESCE(u.is_bot, 0) AS author_is_bot
       FROM posts p
       JOIN users u ON u.id = p.author_id
       LEFT JOIN user_profiles up ON up.user_id = u.id
       LEFT JOIN official_accounts oa ON oa.user_id = u.id`;

function buildQuotedPostByIdStatement(
  db: D1Database,
  quotedPostId: string,
): D1PreparedStatement {
  return db
    .prepare(
      `${QUOTED_POST_SELECT_BASE_SQL}
       WHERE p.id = ?
       LIMIT 1`,
    )
    .bind(quotedPostId);
}

export async function loadQuotedPostRow(
  db: D1Database,
  quotedPostId: string,
): Promise<QuotedPostRow | null> {
  return buildQuotedPostByIdStatement(db, quotedPostId).first<QuotedPostRow>();
}

export interface QuotedPostValidationMessages {
  notFound?: string;
  notVisible?: string;
  quoteForbiddenFallback?: string;
  visibilityMismatch?: string;
}

export interface QuotedPostValidationPrefetch {
  quotedPostsById: ReadonlyMap<string, QuotedPostRow>;
  followPairs: ReadonlySet<string>;
  postMentionPairs: ReadonlySet<string>;
  blockPairs: ReadonlySet<string>;
}

export type LoadAndValidateQuotedPostResult =
  | {
      ok: true;
      quotedPostRow: QuotedPostRow;
      quotedPostSummary: QuotedPostSummary;
    }
  | {
      ok: false;
      status: 403 | 404;
      error: string;
    };

async function validateLoadedQuotedPost(
  db: D1Database,
  params: {
    quotedPostRow: QuotedPostRow | null;
    viewerId: string;
    visibility: PostVisibility;
    enforceQuotePolicy?: boolean;
    messages?: QuotedPostValidationMessages;
    prefetch?: QuotedPostValidationPrefetch;
  },
): Promise<LoadAndValidateQuotedPostResult> {
  const {
    quotedPostRow,
    viewerId,
    visibility,
    enforceQuotePolicy = true,
    messages,
    prefetch,
  } = params;

  const notFoundError = messages?.notFound ?? '被引用的原动态不存在或已删除';
  const notVisibleError = messages?.notVisible ?? notFoundError;
  const quoteForbiddenFallback =
    messages?.quoteForbiddenFallback ?? '暂时无法引用该动态';
  const visibilityMismatchError =
    messages?.visibilityMismatch ?? POST_QUOTE_VISIBILITY_ERROR;

  if (!quotedPostRow) {
    return { ok: false, status: 404, error: notFoundError };
  }

  const quotedVisibility = normalizePostVisibility(quotedPostRow.visibility);
  const quotedQuotePolicy = normalizeQuotePolicy(quotedPostRow.quote_policy);
  const isAuthor = viewerId === quotedPostRow.author_id;

  let viewerFollowsAuthor = false;
  let viewerIsMentioned = false;
  let isBlocked = false;

  if (prefetch) {
    viewerFollowsAuthor = prefetch.followPairs.has(
      `${viewerId}:${quotedPostRow.author_id}`,
    );
    viewerIsMentioned = prefetch.postMentionPairs.has(
      `${quotedPostRow.id}:${viewerId}`,
    );
    isBlocked =
      prefetch.blockPairs.has(`${viewerId}:${quotedPostRow.author_id}`) ||
      prefetch.blockPairs.has(`${quotedPostRow.author_id}:${viewerId}`);
  } else if (!isAuthor) {
    const needVisibilityCheck = quotedVisibility === 'followers';
    const batchStatements: D1PreparedStatement[] = [];
    let followResultIdx = -1;
    let mentionResultIdx = -1;
    let blockResultIdx = -1;

    if (needVisibilityCheck) {
      followResultIdx = batchStatements.length;
      batchStatements.push(
        db
          .prepare(
            'SELECT 1 AS ok FROM user_follows WHERE follower_id = ? AND following_id = ? LIMIT 1',
          )
          .bind(viewerId, quotedPostRow.author_id),
      );
      mentionResultIdx = batchStatements.length;
      batchStatements.push(
        db
          .prepare(
            'SELECT 1 AS ok FROM post_mentions WHERE post_id = ? AND mentioned_user_id = ? LIMIT 1',
          )
          .bind(quotedPostRow.id, viewerId),
      );
    }

    if (enforceQuotePolicy) {
      const quotePlan = buildQuotePermissionStatements(db, {
        postAuthorId: quotedPostRow.author_id,
        quotePolicy: quotedQuotePolicy,
        viewerId,
        skipFollowQuery: followResultIdx !== -1,
      });
      if (!quotePlan.immediateResult) {
        let planCursor = 0;
        if (quotePlan.needBlock) {
          blockResultIdx = batchStatements.length;
          batchStatements.push(quotePlan.statements[planCursor]);
          planCursor += 1;
        }
        if (quotePlan.needFollow) {
          followResultIdx = batchStatements.length;
          batchStatements.push(quotePlan.statements[planCursor]);
          planCursor += 1;
        }
      }
    }

    if (batchStatements.length > 0) {
      const results = await db.batch(batchStatements);
      if (followResultIdx !== -1) {
        const followRow = results[followResultIdx]?.results?.[0] as
          | { ok: number }
          | undefined;
        viewerFollowsAuthor = Boolean(followRow?.ok);
      }
      if (mentionResultIdx !== -1) {
        const mentionRow = results[mentionResultIdx]?.results?.[0] as
          | { ok: number }
          | undefined;
        viewerIsMentioned = Boolean(mentionRow?.ok);
      }
      if (blockResultIdx !== -1) {
        const blockRow = results[blockResultIdx]?.results?.[0] as
          | { ok: number }
          | undefined;
        isBlocked = Boolean(blockRow?.ok);
      }
    }
  }

  if (quotedVisibility === 'followers') {
    const canViewQuoted = canViewPostVisibility({
      visibility: quotedVisibility,
      postAuthorId: quotedPostRow.author_id,
      viewerId,
      viewerFollowsAuthor,
      viewerIsMentioned,
    });
    if (!canViewQuoted) {
      return { ok: false, status: 404, error: notVisibleError };
    }
  }

  if (enforceQuotePolicy) {
    const quotePermission = evaluateQuotePermission({
      quotePolicy: quotedQuotePolicy,
      isAuthor,
      isBlocked,
      viewerFollowsAuthor,
    });
    if (!quotePermission.canQuote) {
      return {
        ok: false,
        status: 403,
        error: quotePermission.reason ?? quoteForbiddenFallback,
      };
    }
  }

  if (quotedVisibility === 'followers' && visibility !== 'followers') {
    return {
      ok: false,
      status: 403,
      error: visibilityMismatchError,
    };
  }

  return {
    ok: true,
    quotedPostRow,
    quotedPostSummary: serializeQuotedPost(quotedPostRow),
  };
}

export async function loadAndValidateQuotedPost(
  db: D1Database,
  params: {
    quotedPostId: string;
    viewerId: string;
    visibility: PostVisibility;
    enforceQuotePolicy?: boolean;
    messages?: QuotedPostValidationMessages;
    prefetch?: QuotedPostValidationPrefetch;
  },
): Promise<LoadAndValidateQuotedPostResult> {
  const { quotedPostId, prefetch } = params;
  const quotedPostRow = prefetch
    ? (prefetch.quotedPostsById.get(quotedPostId) ?? null)
    : await loadQuotedPostRow(db, quotedPostId);

  return validateLoadedQuotedPost(db, {
    quotedPostRow,
    viewerId: params.viewerId,
    visibility: params.visibility,
    enforceQuotePolicy: params.enforceQuotePolicy,
    messages: params.messages,
    prefetch,
  });
}

export interface PostPublishPreflightParams {
  authorId: string;
  quotedPostId?: string | null;
  visibility: PostVisibility;
  mentionTokens: string[];
  enforceQuotePolicy?: boolean;
  quotedPostMessages?: QuotedPostValidationMessages;
}

export type PostPublishPreflightResult =
  | {
      ok: true;
      quotedPostRow: QuotedPostRow | null;
      quotedPostSummary: QuotedPostSummary | null;
      mentions: ResolvedMention[];
      authorIsOfficial: boolean;
    }
  | {
      ok: false;
      status: 403 | 404;
      error: string;
    };

/**
 * Shared read-only preflight orchestrator for single-post and thread publishing.
 *
 * Batch 1 runs up to three independent read groups in a single D1 round trip:
 *  - quoted post row (when quotedPostId is present)
 *  - mention candidate queries (when mentionTokens is non-empty)
 *  - author official account check (skipped for reserved official user IDs)
 *
 * Batch 2 (when quoting another user's post that requires visibility or quote
 * policy verification) batches follow, mention, and bidirectional block checks
 * into a single D1 round trip with deduplicated user_follows lookup.
 */
export async function runPostPublishPreflight(
  db: D1Database,
  params: PostPublishPreflightParams,
): Promise<PostPublishPreflightResult> {
  const {
    authorId,
    visibility,
    mentionTokens,
    enforceQuotePolicy = true,
    quotedPostMessages,
  } = params;
  const normalizedQuotedPostId = params.quotedPostId?.trim() || null;

  const batch1Statements: D1PreparedStatement[] = [];
  let quotedPostIdx = -1;
  if (normalizedQuotedPostId) {
    quotedPostIdx = batch1Statements.length;
    batch1Statements.push(
      buildQuotedPostByIdStatement(db, normalizedQuotedPostId),
    );
  }

  let mentionStartIdx = -1;
  let mentionStmtCount = 0;
  if (mentionTokens.length > 0) {
    const mentionStmts = buildResolveMentionCandidateStatements(
      db,
      mentionTokens,
    );
    if (mentionStmts.length > 0) {
      mentionStartIdx = batch1Statements.length;
      mentionStmtCount = mentionStmts.length;
      batch1Statements.push(...mentionStmts);
    }
  }

  let authorIsOfficial = isReservedOfficialUserId(authorId);
  let officialIdx = -1;
  if (authorId && !authorIsOfficial) {
    officialIdx = batch1Statements.length;
    batch1Statements.push(
      db
        .prepare(
          'SELECT 1 AS ok FROM official_accounts WHERE user_id = ? LIMIT 1',
        )
        .bind(authorId),
    );
  }

  let loadedQuotedPostRow: QuotedPostRow | null = null;
  let mentions: ResolvedMention[] = [];

  if (batch1Statements.length > 0) {
    const batch1Results = await db.batch(batch1Statements);

    if (quotedPostIdx !== -1) {
      loadedQuotedPostRow =
        (batch1Results[quotedPostIdx]?.results?.[0] as
          | QuotedPostRow
          | undefined) ?? null;
    }

    if (mentionStartIdx !== -1 && mentionStmtCount > 0) {
      const candidateRows: MentionUserLookupRow[] = [];
      for (let i = 0; i < mentionStmtCount; i += 1) {
        const rows = (batch1Results[mentionStartIdx + i]?.results ??
          []) as MentionUserLookupRow[];
        for (const row of rows) {
          candidateRows.push(row);
        }
      }
      const sortedCandidates = sortMentionCandidates(candidateRows);
      mentions = resolveMentionTokensFromCandidates(
        mentionTokens,
        sortedCandidates,
      );
    }

    if (officialIdx !== -1) {
      const officialRow = batch1Results[officialIdx]?.results?.[0] as
        | { ok: number }
        | undefined;
      authorIsOfficial = Boolean(officialRow?.ok);
    }
  }

  let quotedPostRow: QuotedPostRow | null = null;
  let quotedPostSummary: QuotedPostSummary | null = null;
  if (normalizedQuotedPostId) {
    const quotedValidation = await validateLoadedQuotedPost(db, {
      quotedPostRow: loadedQuotedPostRow,
      viewerId: authorId,
      visibility,
      enforceQuotePolicy,
      messages: quotedPostMessages,
    });
    if (!quotedValidation.ok) {
      return quotedValidation;
    }
    quotedPostRow = quotedValidation.quotedPostRow;
    quotedPostSummary = quotedValidation.quotedPostSummary;
  }

  return {
    ok: true,
    quotedPostRow,
    quotedPostSummary,
    mentions,
    authorIsOfficial,
  };
}

export function buildQuoteMetricsAndHeatStatements(
  db: D1Database,
  quotedPostId: string,
  nowIso: string,
): D1PreparedStatement[] {
  return [
    db
      .prepare(
        `INSERT INTO post_metrics (post_id, views_count, bookmarks_count, shares_count, reposts_count, quotes_count, updated_at)
         VALUES (?, 0, 0, 0, 0, 1, ?)
         ON CONFLICT(post_id) DO UPDATE SET
           quotes_count = post_metrics.quotes_count + 1,
           updated_at = excluded.updated_at`,
      )
      .bind(quotedPostId, nowIso),
    buildTopicHeatDeltaStatement(
      db,
      quotedPostId,
      TOPIC_HEAT_WEIGHTS.quote,
      nowIso,
    ),
  ];
}

export interface FeedbackQueuePushItem {
  rowId: string;
  payload: Record<string, unknown>;
}

export interface OfficialFeedbackTicketResult {
  statements: D1PreparedStatement[];
  ticket: FeedbackTicketSummary;
  feedbackQueuePush: FeedbackQueuePushItem;
  userHash: string;
}

export function findOfficialFeedbackMention(
  mentions: readonly ResolvedMention[],
  authorId: string,
): ResolvedMention | undefined {
  return mentions.find(
    (m) =>
      m.isOfficial && m.isFeedbackAccount !== false && m.userId !== authorId,
  );
}

export async function buildOfficialFeedbackTicketStatements(params: {
  db: D1Database;
  postId: string;
  authorId: string;
  authorNickname: string;
  officialUserId: string;
  content: string;
  nowIso: string;
  cachedUserHash?: string | null;
}): Promise<OfficialFeedbackTicketResult> {
  const {
    db,
    postId,
    authorId,
    authorNickname,
    officialUserId,
    content,
    nowIso,
    cachedUserHash,
  } = params;

  const userHash =
    cachedUserHash || (await sha256Hex(`user:${authorId}`)).slice(0, 24);
  const feedbackQueueId = `fb_${crypto.randomUUID().replace(/-/g, '').slice(0, 20)}`;
  const ticketId = `tkt_${crypto.randomUUID().replace(/-/g, '').slice(0, 20)}`;
  const feedbackContent = content.slice(0, 1500);
  const pageRoute = `/posts/${postId}`;
  const metadata = {
    sourceApp: 'atd-v1-community',
    source: 'post_mention',
    postId,
    ticketId,
    feedbackQueueId,
    authorId,
    authorNickname,
  };

  const statements: D1PreparedStatement[] = [
    db
      .prepare(
        `INSERT INTO autodev_feedback_queue
          (id, content, category, page_route, user_hash, app_version, metadata_json, synced, created_at)
         VALUES (?, ?, 'feature', ?, ?, '1.0.0', ?, 0, ?)`,
      )
      .bind(
        feedbackQueueId,
        feedbackContent,
        pageRoute,
        userHash,
        JSON.stringify(metadata),
        nowIso,
      ),
    db
      .prepare(
        `INSERT INTO feedback_tickets
          (id, post_id, author_id, official_user_id, feedback_queue_id, content, status, status_note, last_reply_comment_id, updated_by_admin, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, 'pending', '', NULL, 0, ?, ?)`,
      )
      .bind(
        ticketId,
        postId,
        authorId,
        officialUserId,
        feedbackQueueId,
        feedbackContent,
        nowIso,
        nowIso,
      ),
  ];

  const ticket = serializeFeedbackTicket({
    id: ticketId,
    post_id: postId,
    feedback_queue_id: feedbackQueueId,
    status: 'pending',
    status_note: '',
    updated_by_admin: 0,
    created_at: nowIso,
    updated_at: nowIso,
  });

  const feedbackQueuePush: FeedbackQueuePushItem = {
    rowId: feedbackQueueId,
    payload: {
      content: feedbackContent,
      category: 'feature',
      pageRoute,
      userId: userHash,
      appVersion: '1.0.0',
      metadata,
    },
  };

  return {
    statements,
    ticket,
    feedbackQueuePush,
    userHash,
  };
}

export interface PostPublishNotificationItem {
  postId: string;
  content: string;
  contentWarning: string;
  selfLabels?: readonly PostSelfLabel[];
  mentions: readonly ResolvedMention[];
  quotedAuthorId?: string | null;
}

export interface DispatchPostPublishSideEffectsOptions {
  env: Bindings;
  authorId: string;
  notifications: readonly PostPublishNotificationItem[];
  feedbackQueuePushes?: readonly FeedbackQueuePushItem[];
  backgroundContext?: BackgroundContext;
  executionCtx?: PublishWaitUntilContext;
  awaitWithoutExecutionCtx?: boolean;
  notificationLabel?: string;
  realtimeBudget?: RealtimePushBudget;
  nowIso?: string;
}

export function filterPostMentionRecipients(
  mentions: readonly ResolvedMention[],
  authorId: string,
): ResolvedMention[] {
  return mentions.filter(
    (m) => m.userId !== authorId && !m.isOfficial && !m.isFeedbackAccount,
  );
}

export async function dispatchPostPublishSideEffects(
  options: DispatchPostPublishSideEffectsOptions,
): Promise<void> {
  const {
    env,
    authorId,
    notifications,
    feedbackQueuePushes = [],
    backgroundContext,
    executionCtx,
    awaitWithoutExecutionCtx = false,
    notificationLabel = 'post-create-notifications',
    realtimeBudget: providedRealtimeBudget,
    nowIso,
  } = options;

  const preparedNotifications = notifications
    .map((item) => {
      const mentionRecipients = filterPostMentionRecipients(
        item.mentions,
        authorId,
      );
      const quotedAuthorId =
        item.quotedAuthorId && item.quotedAuthorId !== authorId
          ? item.quotedAuthorId
          : null;
      return {
        postId: item.postId,
        content: item.content,
        contentWarning: item.contentWarning,
        selfLabels: item.selfLabels,
        mentionRecipients,
        quotedAuthorId,
      };
    })
    .filter(
      (item) =>
        item.mentionRecipients.length > 0 || item.quotedAuthorId !== null,
    );

  const leadPostForSubscribers = notifications[0] ?? null;

  if (preparedNotifications.length > 0 || leadPostForSubscribers !== null) {
    const realtimeBudget =
      providedRealtimeBudget ??
      createSinglePublishRealtimeBudget(env, notificationLabel);
    const runNotifications = async () => {
      const tasks: Array<Promise<unknown>> = [];
      for (const item of preparedNotifications) {
        const contentPreview = projectProtectedContent({
          content: item.content,
          contentWarning: item.contentWarning,
          selfLabels: item.selfLabels,
          maxLength: 160,
        }).summaryText;
        for (const m of item.mentionRecipients) {
          tasks.push(
            createOrUpdateNotification(env, {
              recipientId: m.userId,
              actorId: authorId,
              type: 'mention',
              postId: item.postId,
              commentId: null,
              contentPreview,
              realtimeBudget,
            }),
          );
        }
        if (item.quotedAuthorId) {
          tasks.push(
            createOrUpdateNotification(env, {
              recipientId: item.quotedAuthorId,
              actorId: authorId,
              type: 'quote',
              postId: item.postId,
              commentId: null,
              contentPreview,
              realtimeBudget,
            }),
          );
        }
      }
      if (leadPostForSubscribers) {
        tasks.push(
          fanOutNewPostNotifications(env, {
            authorId,
            postId: leadPostForSubscribers.postId,
            content: leadPostForSubscribers.content,
            contentWarning: leadPostForSubscribers.contentWarning,
            selfLabels: leadPostForSubscribers.selfLabels,
            nowIso,
            realtimeBudget,
          }),
        );
      }
      await Promise.all(tasks);
      if (!providedRealtimeBudget) {
        const stats = realtimeBudget.getStats();
        if (stats.skippedBudgetExhausted > 0 || stats.pushFailed > 0) {
          console.warn(
            JSON.stringify({
              event: 'post_publish_realtime_budget_degraded',
              notificationLabel,
              authorId,
              ...stats,
            }),
          );
        }
      }
    };

    if (backgroundContext) {
      runInBackground(backgroundContext, runNotifications, notificationLabel);
    } else {
      const notifyTask = runNotifications().catch((err) => {
        console.error(`[${notificationLabel}] notifications failed:`, err);
      });
      if (executionCtx) {
        executionCtx.waitUntil(notifyTask);
      } else if (awaitWithoutExecutionCtx) {
        await notifyTask;
      }
    }
  }

  if (feedbackQueuePushes.length > 0) {
    let resolvedExecutionCtx: PublishWaitUntilContext | undefined =
      executionCtx;
    if (!resolvedExecutionCtx && backgroundContext) {
      try {
        resolvedExecutionCtx = backgroundContext.executionCtx;
      } catch {
        // executionCtx unavailable in test environments
      }
    }

    for (const pushItem of feedbackQueuePushes) {
      if (
        resolvedExecutionCtx &&
        typeof resolvedExecutionCtx.waitUntil === 'function'
      ) {
        resolvedExecutionCtx.waitUntil(
          tryPushToAutoDevStudio({
            env,
            endpointPath: '/api/ingest/feedback',
            table: 'autodev_feedback_queue',
            rowId: pushItem.rowId,
            payload: pushItem.payload,
          }).catch((err) => {
            console.error('Post feedback sync failed:', err);
          }),
        );
      } else if (awaitWithoutExecutionCtx) {
        await tryPushToAutoDevStudio({
          env,
          endpointPath: '/api/ingest/feedback',
          table: 'autodev_feedback_queue',
          rowId: pushItem.rowId,
          payload: pushItem.payload,
        }).catch((err) => {
          console.error('Post feedback sync failed:', err);
        });
      }
    }
  }
}
