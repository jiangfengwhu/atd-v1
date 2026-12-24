import type {
  D1Database,
  D1PreparedStatement,
  ExecutionContext,
} from '@cloudflare/workers-types';
import { tryPushToAutoDevStudio } from '../routes/signals';
import type { Bindings } from '../types';
import { projectProtectedContent } from './content-protection';
import { sha256Hex } from './crypto';
import {
  buildResolveMentionCandidateStatements,
  extractMentionTokens,
  type MentionUserLookupRow,
  type ResolvedMention,
  resolveMentionedUsers,
  resolveMentionTokensFromCandidates,
  sortMentionCandidates,
} from './mentions';
import { createOrUpdateNotification } from './notifications';
import {
  buildCreatePollStatements,
  type SanitizedPollInput,
  sanitizePollInput,
} from './polls';
import {
  buildInsertPostTagsStatements,
  buildTopicHeatDeltaStatement,
  TOPIC_HEAT_WEIGHTS,
} from './post-tags';
import {
  canViewPostVisibility,
  checkPostViewAccess,
  isValidPostVisibility,
  normalizePostVisibility,
  POST_QUOTE_VISIBILITY_ERROR,
  type PostVisibility,
} from './post-visibility';
import {
  type PostImageItem,
  parsePostImages,
  type QuotedPostRow,
  type QuotedPostSummary,
  serializeQuotedPost,
} from './posts-query';
import {
  checkQuotePermission,
  evaluateQuotePermission,
  isValidQuotePolicy,
  normalizeQuotePolicy,
  type QuotePolicy,
} from './quote-policy';
import {
  isValidReplyPolicy,
  normalizeReplyPolicy,
  type ReplyPolicy,
} from './reply-policy';
import {
  mergePostTags,
  sanitizeContentWarning,
  sanitizeIsSensitive,
  sanitizePostImages,
  sanitizeTags,
} from './validation';

export const MIN_SCHEDULE_LEAD_MS = 5 * 60 * 1000; // 5 minutes (Mastodon parity)
export const MAX_SCHEDULE_HORIZON_MS = 365 * 24 * 60 * 60 * 1000; // 1 year
export const MAX_PENDING_SCHEDULED_POSTS_PER_USER = 50;
export const CRON_SCHEDULED_POSTS_BATCH_LIMIT = 50;
export const SCHEDULED_POSTS_PUBLISH_CONCURRENCY = 10;
export const STUCK_PUBLISHING_TIMEOUT_MS = 10 * 60 * 1000; // 10 minutes
export const MAX_SCHEDULED_RETRY_COUNT = 2;

const PREFETCH_IN_CHUNK_SIZE = 50;

export type ScheduledPostStatus =
  'pending' | 'publishing' | 'published' | 'failed' | 'cancelled';

export interface ScheduledPostRow {
  id: string;
  author_id: string;
  content: string;
  image_url: string;
  images_json: string;
  tags_json: string;
  content_warning: string;
  is_sensitive: number;
  quoted_post_id: string | null;
  reply_policy: string;
  quote_policy?: string | null;
  visibility: string;
  poll_json: string | null;
  scheduled_at: string;
  status: ScheduledPostStatus;
  published_post_id: string | null;
  error_message: string;
  retry_count: number;
  publishing_started_at: string | null;
  published_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface SerializedScheduledPost {
  id: string;
  content: string;
  imageUrl: string;
  images: PostImageItem[];
  tags: string[];
  contentWarning: string;
  isSensitive: boolean;
  quotedPostId: string | null;
  quotedPost: QuotedPostSummary | null;
  replyPolicy: ReplyPolicy;
  quotePolicy: QuotePolicy;
  visibility: PostVisibility;
  poll: SanitizedPollInput | null;
  scheduledAt: string;
  status: ScheduledPostStatus;
  publishedPostId: string | null;
  errorMessage: string;
  retryCount: number;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ValidateScheduledAtResult {
  ok: true;
  scheduledAt: string;
}

export interface ValidateScheduledAtError {
  ok: false;
  error: string;
}

export function validateScheduledAt(
  raw: unknown,
  nowMs = Date.now(),
): ValidateScheduledAtResult | ValidateScheduledAtError {
  if (typeof raw !== 'string' || !raw.trim()) {
    return { ok: false, error: '请选择有效的定时发布时间' };
  }
  const parsedMs = Date.parse(raw.trim());
  if (!Number.isFinite(parsedMs)) {
    return { ok: false, error: '定时发布时间格式无效，请重新选择' };
  }
  if (parsedMs < nowMs + MIN_SCHEDULE_LEAD_MS) {
    return {
      ok: false,
      error: '定时发布时间必须晚于当前时间至少 5 分钟',
    };
  }
  if (parsedMs > nowMs + MAX_SCHEDULE_HORIZON_MS) {
    return {
      ok: false,
      error: '定时发布时间不能超过未来 1 年',
    };
  }
  return {
    ok: true,
    scheduledAt: new Date(parsedMs).toISOString(),
  };
}

export interface ScheduledPostPayloadInput {
  content?: unknown;
  imageUrl?: unknown;
  images?: unknown;
  tags?: unknown;
  contentWarning?: unknown;
  isSensitive?: unknown;
  quotedPostId?: unknown;
  replyPolicy?: unknown;
  quotePolicy?: unknown;
  visibility?: unknown;
  poll?: unknown;
}

export interface ValidatedScheduledPostPayload {
  content: string;
  imageUrl: string;
  images: PostImageItem[];
  tags: string[];
  contentWarning: string;
  isSensitive: boolean;
  quotedPostId: string | null;
  quotedPostSummary: QuotedPostSummary | null;
  replyPolicy: ReplyPolicy;
  quotePolicy: QuotePolicy;
  visibility: PostVisibility;
  poll: SanitizedPollInput | null;
}

export type ValidatePayloadResult =
  | { ok: true; payload: ValidatedScheduledPostPayload }
  | { ok: false; status: 400 | 403 | 404; error: string };

async function loadQuotedPostRow(
  db: D1Database,
  quotedPostId: string,
): Promise<QuotedPostRow | null> {
  return db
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
       WHERE p.id = ?
       LIMIT 1`,
    )
    .bind(quotedPostId)
    .first<QuotedPostRow>();
}

export async function validateScheduledPostPayload(
  db: D1Database,
  userId: string,
  body: ScheduledPostPayloadInput,
): Promise<ValidatePayloadResult> {
  let replyPolicy: ReplyPolicy = 'everyone';
  if (
    body.replyPolicy !== undefined &&
    body.replyPolicy !== null &&
    body.replyPolicy !== ''
  ) {
    if (!isValidReplyPolicy(body.replyPolicy)) {
      return { ok: false, status: 400, error: '评论权限参数无效' };
    }
    replyPolicy = body.replyPolicy;
  }

  let quotePolicy: QuotePolicy = 'everyone';
  if (
    body.quotePolicy !== undefined &&
    body.quotePolicy !== null &&
    body.quotePolicy !== ''
  ) {
    if (!isValidQuotePolicy(body.quotePolicy)) {
      return { ok: false, status: 400, error: '引用权限参数无效' };
    }
    quotePolicy = body.quotePolicy;
  }

  let visibility: PostVisibility = 'public';
  if (
    body.visibility !== undefined &&
    body.visibility !== null &&
    body.visibility !== ''
  ) {
    if (!isValidPostVisibility(body.visibility)) {
      return { ok: false, status: 400, error: '可见范围参数无效' };
    }
    visibility = body.visibility;
  }

  const content = typeof body.content === 'string' ? body.content.trim() : '';
  if (content.length < 1 || content.length > 5000) {
    return {
      ok: false,
      status: 400,
      error: '正文长度需在 1 到 5000 个字符之间',
    };
  }

  const extraTags = sanitizeTags(body.tags);
  if (extraTags === null) {
    return { ok: false, status: 400, error: '话题标签格式无效' };
  }

  const cwResult = sanitizeContentWarning(body.contentWarning);
  if (!cwResult.ok) {
    return { ok: false, status: 400, error: cwResult.error };
  }
  const contentWarning = cwResult.value;

  const sensitiveResult = sanitizeIsSensitive(body.isSensitive);
  if (!sensitiveResult.ok) {
    return { ok: false, status: 400, error: sensitiveResult.error };
  }
  const isSensitive = sensitiveResult.value;

  const imagesResult = sanitizePostImages(body.images, body.imageUrl);
  if (!imagesResult.ok) {
    return { ok: false, status: 400, error: imagesResult.error };
  }
  const { images, primaryImageUrl: imageUrl } = imagesResult;

  const pollResult = sanitizePollInput(body.poll);
  if (!pollResult.ok) {
    return { ok: false, status: 400, error: pollResult.error };
  }
  const poll = pollResult.poll;

  if (poll && (images.length > 0 || imageUrl.length > 0)) {
    return {
      ok: false,
      status: 400,
      error: '图片与投票不能同时添加，请仅选择其一',
    };
  }

  let quotedPostId: string | null = null;
  if (
    body.quotedPostId !== undefined &&
    body.quotedPostId !== null &&
    body.quotedPostId !== ''
  ) {
    if (typeof body.quotedPostId !== 'string' || !body.quotedPostId.trim()) {
      return { ok: false, status: 400, error: '引用动态参数无效' };
    }
    quotedPostId = body.quotedPostId.trim();
  }

  let quotedPostSummary: QuotedPostSummary | null = null;
  if (quotedPostId) {
    const quotedPostRow = await loadQuotedPostRow(db, quotedPostId);
    if (!quotedPostRow) {
      return { ok: false, status: 404, error: '被引用的原动态不存在或已删除' };
    }
    const quotedVisibility = normalizePostVisibility(quotedPostRow.visibility);
    if (quotedVisibility === 'followers') {
      const canViewQuoted = await checkPostViewAccess(db, {
        postId: quotedPostRow.id,
        postAuthorId: quotedPostRow.author_id,
        visibility: quotedVisibility,
        viewerId: userId,
      });
      if (!canViewQuoted) {
        return {
          ok: false,
          status: 404,
          error: '被引用的原动态不存在或已删除',
        };
      }
    }
    const quotePermission = await checkQuotePermission(db, {
      postAuthorId: quotedPostRow.author_id,
      quotePolicy: normalizeQuotePolicy(quotedPostRow.quote_policy),
      viewerId: userId,
    });
    if (!quotePermission.canQuote) {
      return {
        ok: false,
        status: 403,
        error: quotePermission.reason ?? '暂时无法引用该动态',
      };
    }
    if (quotedVisibility === 'followers' && visibility !== 'followers') {
      return {
        ok: false,
        status: 403,
        error: POST_QUOTE_VISIBILITY_ERROR,
      };
    }
    quotedPostSummary = serializeQuotedPost(quotedPostRow);
  }

  const tags = mergePostTags(content, extraTags);

  return {
    ok: true,
    payload: {
      content,
      imageUrl,
      images,
      tags,
      contentWarning,
      isSensitive,
      quotedPostId,
      quotedPostSummary,
      replyPolicy,
      quotePolicy,
      visibility,
      poll,
    },
  };
}

function parseStoredTags(tagsJson: string): string[] {
  try {
    const parsed = JSON.parse(tagsJson) as unknown;
    if (Array.isArray(parsed)) {
      return parsed.filter((item): item is string => typeof item === 'string');
    }
  } catch {
    // ignore malformed json
  }
  return [];
}

function parseStoredPoll(pollJson: string | null): SanitizedPollInput | null {
  if (!pollJson) return null;
  try {
    const parsed = JSON.parse(pollJson) as unknown;
    const result = sanitizePollInput(parsed);
    return result.ok ? result.poll : null;
  } catch {
    return null;
  }
}

export function serializeScheduledPost(
  row: ScheduledPostRow,
  quotedPost: QuotedPostSummary | null = null,
): SerializedScheduledPost {
  const images = parsePostImages(row.images_json, row.image_url);
  return {
    id: row.id,
    content: row.content,
    imageUrl: row.image_url || images[0]?.url || '',
    images,
    tags: parseStoredTags(row.tags_json),
    contentWarning: row.content_warning || '',
    isSensitive: Boolean(row.is_sensitive),
    quotedPostId: row.quoted_post_id ?? null,
    quotedPost,
    replyPolicy: normalizeReplyPolicy(row.reply_policy),
    quotePolicy: normalizeQuotePolicy(row.quote_policy),
    visibility: normalizePostVisibility(row.visibility),
    poll: parseStoredPoll(row.poll_json),
    scheduledAt: row.scheduled_at,
    status: row.status,
    publishedPostId: row.published_post_id ?? null,
    errorMessage: row.error_message || '',
    retryCount: Number(row.retry_count ?? 0),
    publishedAt: row.published_at ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export type PublishScheduledPostOutcome =
  | { status: 'published'; postId: string }
  | { status: 'failed'; error: string }
  | { status: 'skipped' };

async function markScheduledPostFailed(
  db: D1Database,
  scheduledPostId: string,
  errorMessage: string,
  nowIso: string,
): Promise<void> {
  await db
    .prepare(
      `UPDATE scheduled_posts
       SET status = 'failed',
           error_message = ?,
           publishing_started_at = NULL,
           retry_count = retry_count + 1,
           updated_at = ?
       WHERE id = ? AND status = 'publishing'`,
    )
    .bind(errorMessage.slice(0, 500), nowIso, scheduledPostId)
    .run();
}

export type WaitUntilContext = Pick<ExecutionContext, 'waitUntil'>;

export interface ScheduledPostAuthorRow {
  id: string;
  nickname: string;
}

export interface ScheduledPostPublishPrefetch {
  authorsById: ReadonlyMap<string, ScheduledPostAuthorRow>;
  quotedPostsById: ReadonlyMap<string, QuotedPostRow>;
  /** Key format: `${followerId}:${followingId}` */
  followPairs: ReadonlySet<string>;
  /** Key format: `${postId}:${mentionedUserId}` */
  postMentionPairs: ReadonlySet<string>;
  /** Key format: `${blockerId}:${blockedId}` */
  blockPairs: ReadonlySet<string>;
  mentionsByScheduledPostId: ReadonlyMap<string, ResolvedMention[]>;
}

export async function publishScheduledPostRecord(
  env: Bindings,
  row: ScheduledPostRow,
  options?: {
    nowIso?: string;
    executionCtx?: WaitUntilContext;
    allowFailedStatus?: boolean;
    alreadyLocked?: boolean;
    prefetch?: ScheduledPostPublishPrefetch;
  },
): Promise<PublishScheduledPostOutcome> {
  const db = env.DB;
  const nowIso = options?.nowIso ?? new Date().toISOString();

  if (!options?.alreadyLocked) {
    // Atomic idempotent lock: only one worker can transition pending -> publishing
    const lockSql = options?.allowFailedStatus
      ? `UPDATE scheduled_posts
         SET status = 'publishing',
             publishing_started_at = ?,
             error_message = '',
             updated_at = ?
         WHERE id = ? AND status IN ('pending', 'failed')`
      : `UPDATE scheduled_posts
         SET status = 'publishing',
             publishing_started_at = ?,
             updated_at = ?
         WHERE id = ? AND status = 'pending'`;

    const lockResult = await db
      .prepare(lockSql)
      .bind(nowIso, nowIso, row.id)
      .run();

    if (Number(lockResult.meta?.changes ?? 0) !== 1) {
      return { status: 'skipped' };
    }
  }

  try {
    const prefetch = options?.prefetch;
    const author = prefetch
      ? (prefetch.authorsById.get(row.author_id) ?? null)
      : await db
          .prepare('SELECT id, nickname FROM users WHERE id = ? LIMIT 1')
          .bind(row.author_id)
          .first<ScheduledPostAuthorRow>();

    if (!author) {
      const errMsg = '作者账号不存在，无法自动发布';
      await markScheduledPostFailed(db, row.id, errMsg, nowIso);
      return { status: 'failed', error: errMsg };
    }

    const content = row.content.trim();
    if (content.length < 1 || content.length > 5000) {
      const errMsg = '正文长度不符合要求，无法自动发布';
      await markScheduledPostFailed(db, row.id, errMsg, nowIso);
      return { status: 'failed', error: errMsg };
    }

    const visibility = normalizePostVisibility(row.visibility);
    const replyPolicy = normalizeReplyPolicy(row.reply_policy);
    const quotePolicy = normalizeQuotePolicy(row.quote_policy);
    const images = parsePostImages(row.images_json, row.image_url);
    const imageUrl = images[0]?.url || row.image_url || '';
    const storedTags = parseStoredTags(row.tags_json);
    const tags = mergePostTags(content, storedTags);
    const pollInput = parseStoredPoll(row.poll_json);
    const contentWarning = (row.content_warning || '').trim();
    const isSensitive = Boolean(row.is_sensitive);
    const quotedPostId = row.quoted_post_id?.trim() || null;

    let quotedPostRow: QuotedPostRow | null = null;
    if (quotedPostId) {
      quotedPostRow = prefetch
        ? (prefetch.quotedPostsById.get(quotedPostId) ?? null)
        : await loadQuotedPostRow(db, quotedPostId);
      if (!quotedPostRow) {
        const errMsg = '原引用动态已删除，无法自动发布';
        await markScheduledPostFailed(db, row.id, errMsg, nowIso);
        return { status: 'failed', error: errMsg };
      }
      const quotedVisibility = normalizePostVisibility(
        quotedPostRow.visibility,
      );
      if (quotedVisibility === 'followers') {
        const canViewQuoted = prefetch
          ? canViewPostVisibility({
              visibility: quotedVisibility,
              postAuthorId: quotedPostRow.author_id,
              viewerId: author.id,
              viewerFollowsAuthor: prefetch.followPairs.has(
                `${author.id}:${quotedPostRow.author_id}`,
              ),
              viewerIsMentioned: prefetch.postMentionPairs.has(
                `${quotedPostRow.id}:${author.id}`,
              ),
            })
          : await checkPostViewAccess(db, {
              postId: quotedPostRow.id,
              postAuthorId: quotedPostRow.author_id,
              visibility: quotedVisibility,
              viewerId: author.id,
            });
        if (!canViewQuoted) {
          const errMsg = '原引用动态已删除或不可见，无法自动发布';
          await markScheduledPostFailed(db, row.id, errMsg, nowIso);
          return { status: 'failed', error: errMsg };
        }
      }
      const quotePermission = prefetch
        ? evaluateQuotePermission({
            quotePolicy: normalizeQuotePolicy(quotedPostRow.quote_policy),
            isAuthor: author.id === quotedPostRow.author_id,
            isBlocked:
              prefetch.blockPairs.has(
                `${author.id}:${quotedPostRow.author_id}`,
              ) ||
              prefetch.blockPairs.has(
                `${quotedPostRow.author_id}:${author.id}`,
              ),
            viewerFollowsAuthor: prefetch.followPairs.has(
              `${author.id}:${quotedPostRow.author_id}`,
            ),
          })
        : await checkQuotePermission(db, {
            postAuthorId: quotedPostRow.author_id,
            quotePolicy: normalizeQuotePolicy(quotedPostRow.quote_policy),
            viewerId: author.id,
          });
      if (!quotePermission.canQuote) {
        const errMsg =
          quotePermission.reason ?? '原引用动态已禁止引用，无法自动发布';
        await markScheduledPostFailed(db, row.id, errMsg, nowIso);
        return { status: 'failed', error: errMsg };
      }
      if (quotedVisibility === 'followers' && visibility !== 'followers') {
        await markScheduledPostFailed(
          db,
          row.id,
          POST_QUOTE_VISIBILITY_ERROR,
          nowIso,
        );
        return { status: 'failed', error: POST_QUOTE_VISIBILITY_ERROR };
      }
    }

    const mentions = prefetch
      ? (prefetch.mentionsByScheduledPostId.get(row.id) ?? [])
      : await resolveMentionedUsers(db, extractMentionTokens(content));
    const postId = crypto.randomUUID();

    const officialFeedbackMention = mentions.find(
      (m) =>
        m.isOfficial && m.isFeedbackAccount !== false && m.userId !== author.id,
    );

    let feedbackQueuePush: {
      rowId: string;
      payload: Record<string, unknown>;
    } | null = null;

    const statements: D1PreparedStatement[] = [
      db
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, images_json, tags_json, content_warning, is_sensitive, quoted_post_id, reply_policy, quote_policy, visibility, likes_count, comments_count, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, ?, ?)`,
        )
        .bind(
          postId,
          author.id,
          content,
          imageUrl,
          JSON.stringify(images),
          JSON.stringify(tags),
          contentWarning,
          isSensitive ? 1 : 0,
          quotedPostId,
          replyPolicy,
          quotePolicy,
          visibility,
          nowIso,
          nowIso,
        ),
      db
        .prepare('UPDATE users SET posts_count = posts_count + 1 WHERE id = ?')
        .bind(author.id),
      ...buildInsertPostTagsStatements(db, postId, tags, nowIso),
      ...mentions.map((m) =>
        db
          .prepare(
            `INSERT OR IGNORE INTO post_mentions (post_id, mentioned_user_id, matched_text, created_at)
             VALUES (?, ?, ?, ?)`,
          )
          .bind(postId, m.userId, m.matchedText, nowIso),
      ),
    ];

    if (pollInput) {
      const builtPoll = buildCreatePollStatements(
        db,
        postId,
        pollInput,
        nowIso,
      );
      statements.push(...builtPoll.statements);
    }

    if (quotedPostId) {
      statements.push(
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
      );
    }

    if (officialFeedbackMention) {
      const feedbackQueueId = `fb_${crypto.randomUUID().replace(/-/g, '').slice(0, 20)}`;
      const ticketId = `tkt_${crypto.randomUUID().replace(/-/g, '').slice(0, 20)}`;
      const userHash = (await sha256Hex(`user:${author.id}`)).slice(0, 24);
      const feedbackContent = content.slice(0, 1500);
      const pageRoute = `/posts/${postId}`;
      const metadata = {
        sourceApp: 'atd-v1-community',
        source: 'post_mention',
        postId,
        ticketId,
        feedbackQueueId,
        authorId: author.id,
        authorNickname: author.nickname,
      };

      statements.push(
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
            author.id,
            officialFeedbackMention.userId,
            feedbackQueueId,
            feedbackContent,
            nowIso,
            nowIso,
          ),
      );

      feedbackQueuePush = {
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
    }

    // Atomically mark scheduled post as published inside the same D1 batch
    statements.push(
      db
        .prepare(
          `UPDATE scheduled_posts
           SET status = 'published',
               published_post_id = ?,
               published_at = ?,
               publishing_started_at = NULL,
               error_message = '',
               updated_at = ?
           WHERE id = ? AND status = 'publishing'`,
        )
        .bind(postId, nowIso, nowIso, row.id),
    );

    await db.batch(statements);

    // Fire mention & quote notifications
    const postMentionRecipients = mentions.filter(
      (m) => m.userId !== author.id && !m.isOfficial && !m.isFeedbackAccount,
    );
    const quotedAuthorId =
      quotedPostRow && quotedPostRow.author_id !== author.id
        ? quotedPostRow.author_id
        : null;

    if (postMentionRecipients.length > 0 || quotedAuthorId) {
      const contentPreview = projectProtectedContent({
        content,
        contentWarning,
        maxLength: 160,
      }).summaryText;

      const notifyTask = (async () => {
        const tasks: Array<Promise<void>> = postMentionRecipients.map((m) =>
          createOrUpdateNotification(env, {
            recipientId: m.userId,
            actorId: author.id,
            type: 'mention',
            postId,
            commentId: null,
            contentPreview,
          }),
        );
        if (quotedAuthorId) {
          tasks.push(
            createOrUpdateNotification(env, {
              recipientId: quotedAuthorId,
              actorId: author.id,
              type: 'quote',
              postId,
              commentId: null,
              contentPreview,
            }),
          );
        }
        await Promise.all(tasks);
      })().catch((err) => {
        console.error('Scheduled post notifications failed:', err);
      });

      if (options?.executionCtx) {
        options.executionCtx.waitUntil(notifyTask);
      } else {
        await notifyTask;
      }
    }

    if (feedbackQueuePush) {
      const pushTask = tryPushToAutoDevStudio({
        env,
        endpointPath: '/api/ingest/feedback',
        table: 'autodev_feedback_queue',
        rowId: feedbackQueuePush.rowId,
        payload: feedbackQueuePush.payload,
      }).catch((err) => {
        console.error('Scheduled post feedback sync failed:', err);
      });
      if (options?.executionCtx) {
        options.executionCtx.waitUntil(pushTask);
      } else {
        await pushTask;
      }
    }

    return { status: 'published', postId };
  } catch (err) {
    console.error(`Failed to publish scheduled post ${row.id}:`, err);
    const errMsg =
      err instanceof Error && err.message
        ? `发布失败：${err.message.slice(0, 200)}`
        : '发布过程中发生异常，请重新编辑或稍后重试';
    await markScheduledPostFailed(db, row.id, errMsg, nowIso).catch(
      (markErr) => {
        console.error('Failed to mark scheduled post as failed:', markErr);
      },
    );
    return { status: 'failed', error: errMsg };
  }
}

function addGroupedPair(
  map: Map<string, Set<string>>,
  key: string,
  value: string,
): void {
  let set = map.get(key);
  if (!set) {
    set = new Set<string>();
    map.set(key, set);
  }
  set.add(value);
}

async function prefetchScheduledPostsBatchContext(
  db: D1Database,
  claimedRows: ScheduledPostRow[],
): Promise<ScheduledPostPublishPrefetch> {
  const uniqueAuthorIds = Array.from(
    new Set(claimedRows.map((row) => row.author_id).filter(Boolean)),
  );
  const uniqueQuotedPostIds = Array.from(
    new Set(
      claimedRows
        .map((row) => row.quoted_post_id?.trim() || '')
        .filter((id) => id.length > 0),
    ),
  );

  const rowMentionTokens = new Map<string, string[]>();
  const allMentionTokens: string[] = [];
  for (const row of claimedRows) {
    const tokens = extractMentionTokens(row.content.trim());
    rowMentionTokens.set(row.id, tokens);
    for (const token of tokens) {
      allMentionTokens.push(token);
    }
  }

  // Prefetch Batch 1: authors + quoted posts + mention candidates in 1 D1 batch
  const batch1Statements: D1PreparedStatement[] = [];
  const authorStmtCountStart = batch1Statements.length;
  for (let i = 0; i < uniqueAuthorIds.length; i += PREFETCH_IN_CHUNK_SIZE) {
    const chunk = uniqueAuthorIds.slice(i, i + PREFETCH_IN_CHUNK_SIZE);
    const placeholders = chunk.map(() => '?').join(', ');
    batch1Statements.push(
      db
        .prepare(`SELECT id, nickname FROM users WHERE id IN (${placeholders})`)
        .bind(...chunk),
    );
  }
  const authorStmtCount = batch1Statements.length - authorStmtCountStart;

  const quotedStmtCountStart = batch1Statements.length;
  for (let i = 0; i < uniqueQuotedPostIds.length; i += PREFETCH_IN_CHUNK_SIZE) {
    const chunk = uniqueQuotedPostIds.slice(i, i + PREFETCH_IN_CHUNK_SIZE);
    const placeholders = chunk.map(() => '?').join(', ');
    batch1Statements.push(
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
           WHERE p.id IN (${placeholders})`,
        )
        .bind(...chunk),
    );
  }
  const quotedStmtCount = batch1Statements.length - quotedStmtCountStart;

  const mentionStatements = buildResolveMentionCandidateStatements(
    db,
    allMentionTokens,
  );
  batch1Statements.push(...mentionStatements);

  const authorsById = new Map<string, ScheduledPostAuthorRow>();
  const quotedPostsById = new Map<string, QuotedPostRow>();
  const mentionCandidateRows: MentionUserLookupRow[] = [];

  if (batch1Statements.length > 0) {
    const batch1Results = await db.batch(batch1Statements);
    let cursor = 0;
    for (let i = 0; i < authorStmtCount; i += 1, cursor += 1) {
      const rows = (batch1Results[cursor]?.results ??
        []) as ScheduledPostAuthorRow[];
      for (const author of rows) {
        authorsById.set(author.id, author);
      }
    }
    for (let i = 0; i < quotedStmtCount; i += 1, cursor += 1) {
      const rows = (batch1Results[cursor]?.results ?? []) as QuotedPostRow[];
      for (const quoted of rows) {
        quotedPostsById.set(quoted.id, quoted);
      }
    }
    for (let i = 0; i < mentionStatements.length; i += 1, cursor += 1) {
      const rows = (batch1Results[cursor]?.results ??
        []) as MentionUserLookupRow[];
      for (const candidate of rows) {
        mentionCandidateRows.push(candidate);
      }
    }
  }

  const sortedMentionCandidates = sortMentionCandidates(mentionCandidateRows);
  const mentionsByScheduledPostId = new Map<string, ResolvedMention[]>();
  for (const row of claimedRows) {
    const tokens = rowMentionTokens.get(row.id) ?? [];
    mentionsByScheduledPostId.set(
      row.id,
      resolveMentionTokensFromCandidates(tokens, sortedMentionCandidates),
    );
  }

  // Prefetch Batch 2: quote visibility / follow / mention / bidirectional block checks (only when needed)
  const followByFollower = new Map<string, Set<string>>();
  const mentionByPost = new Map<string, Set<string>>();
  const blockByBlocker = new Map<string, Set<string>>();

  for (const row of claimedRows) {
    if (!authorsById.has(row.author_id)) continue;
    const quotedPostId = row.quoted_post_id?.trim();
    if (!quotedPostId) continue;
    const quotedPost = quotedPostsById.get(quotedPostId);
    if (!quotedPost || quotedPost.author_id === row.author_id) continue;

    // Bidirectional block check is always evaluated for non-self quotes
    addGroupedPair(blockByBlocker, row.author_id, quotedPost.author_id);
    addGroupedPair(blockByBlocker, quotedPost.author_id, row.author_id);

    const quotedVisibility = normalizePostVisibility(quotedPost.visibility);
    const quotedQuotePolicy = normalizeQuotePolicy(quotedPost.quote_policy);
    if (quotedVisibility === 'followers' || quotedQuotePolicy === 'followers') {
      addGroupedPair(followByFollower, row.author_id, quotedPost.author_id);
    }
    if (quotedVisibility === 'followers') {
      addGroupedPair(mentionByPost, quotedPost.id, row.author_id);
    }
  }

  const batch2Statements: D1PreparedStatement[] = [];
  const followStmtStart = batch2Statements.length;
  for (const [followerId, followingSet] of followByFollower) {
    const followingIds = Array.from(followingSet);
    for (let i = 0; i < followingIds.length; i += PREFETCH_IN_CHUNK_SIZE) {
      const chunk = followingIds.slice(i, i + PREFETCH_IN_CHUNK_SIZE);
      const placeholders = chunk.map(() => '?').join(', ');
      batch2Statements.push(
        db
          .prepare(
            `SELECT follower_id, following_id FROM user_follows
             WHERE follower_id = ? AND following_id IN (${placeholders})`,
          )
          .bind(followerId, ...chunk),
      );
    }
  }
  const followStmtCount = batch2Statements.length - followStmtStart;

  const postMentionStmtStart = batch2Statements.length;
  for (const [postId, userSet] of mentionByPost) {
    const userIds = Array.from(userSet);
    for (let i = 0; i < userIds.length; i += PREFETCH_IN_CHUNK_SIZE) {
      const chunk = userIds.slice(i, i + PREFETCH_IN_CHUNK_SIZE);
      const placeholders = chunk.map(() => '?').join(', ');
      batch2Statements.push(
        db
          .prepare(
            `SELECT post_id, mentioned_user_id FROM post_mentions
             WHERE post_id = ? AND mentioned_user_id IN (${placeholders})`,
          )
          .bind(postId, ...chunk),
      );
    }
  }
  const postMentionStmtCount = batch2Statements.length - postMentionStmtStart;

  const blockStmtStart = batch2Statements.length;
  for (const [blockerId, blockedSet] of blockByBlocker) {
    const blockedIds = Array.from(blockedSet);
    for (let i = 0; i < blockedIds.length; i += PREFETCH_IN_CHUNK_SIZE) {
      const chunk = blockedIds.slice(i, i + PREFETCH_IN_CHUNK_SIZE);
      const placeholders = chunk.map(() => '?').join(', ');
      batch2Statements.push(
        db
          .prepare(
            `SELECT blocker_id, blocked_id FROM user_blocks
             WHERE blocker_id = ? AND blocked_id IN (${placeholders})`,
          )
          .bind(blockerId, ...chunk),
      );
    }
  }
  const blockStmtCount = batch2Statements.length - blockStmtStart;

  const followPairs = new Set<string>();
  const postMentionPairs = new Set<string>();
  const blockPairs = new Set<string>();

  if (batch2Statements.length > 0) {
    const batch2Results = await db.batch(batch2Statements);
    let cursor = 0;
    for (let i = 0; i < followStmtCount; i += 1, cursor += 1) {
      const rows = (batch2Results[cursor]?.results ?? []) as Array<{
        follower_id: string;
        following_id: string;
      }>;
      for (const r of rows) {
        followPairs.add(`${r.follower_id}:${r.following_id}`);
      }
    }
    for (let i = 0; i < postMentionStmtCount; i += 1, cursor += 1) {
      const rows = (batch2Results[cursor]?.results ?? []) as Array<{
        post_id: string;
        mentioned_user_id: string;
      }>;
      for (const r of rows) {
        postMentionPairs.add(`${r.post_id}:${r.mentioned_user_id}`);
      }
    }
    for (let i = 0; i < blockStmtCount; i += 1, cursor += 1) {
      const rows = (batch2Results[cursor]?.results ?? []) as Array<{
        blocker_id: string;
        blocked_id: string;
      }>;
      for (const r of rows) {
        blockPairs.add(`${r.blocker_id}:${r.blocked_id}`);
      }
    }
  }

  return {
    authorsById,
    quotedPostsById,
    followPairs,
    postMentionPairs,
    blockPairs,
    mentionsByScheduledPostId,
  };
}

export interface RunScheduledPostsBatchResult {
  recoveredToPending: number;
  recoveredToFailed: number;
  scanned: number;
  published: number;
  failed: number;
  skipped: number;
  publishedPostIds: string[];
}

export async function runScheduledPostsBatch(
  env: Bindings,
  options?: {
    now?: Date;
    limit?: number;
    executionCtx?: WaitUntilContext;
  },
): Promise<RunScheduledPostsBatchResult> {
  const now = options?.now ?? new Date();
  const nowMs = now.getTime();
  const nowIso = now.toISOString();
  const cutoffIso = new Date(nowMs - STUCK_PUBLISHING_TIMEOUT_MS).toISOString();
  const limit = Math.max(
    1,
    Math.min(
      options?.limit ?? CRON_SCHEDULED_POSTS_BATCH_LIMIT,
      CRON_SCHEDULED_POSTS_BATCH_LIMIT,
    ),
  );

  // Step 1 + Step 2: Single-statement index-friendly stuck recovery + ordered due-task scan in 1 D1 batch
  const [recoverRes, dueRowsResult] = await env.DB.batch([
    env.DB.prepare(
      `UPDATE scheduled_posts
       SET status = CASE WHEN retry_count < ? THEN 'pending' ELSE 'failed' END,
           retry_count = CASE WHEN retry_count < ? THEN retry_count + 1 ELSE retry_count END,
           error_message = CASE WHEN retry_count < ? THEN error_message ELSE '发布超时中断，请重新编辑或重试' END,
           publishing_started_at = NULL,
           updated_at = ?
       WHERE status = 'publishing'
         AND publishing_started_at <= ?
       RETURNING status`,
    ).bind(
      MAX_SCHEDULED_RETRY_COUNT,
      MAX_SCHEDULED_RETRY_COUNT,
      MAX_SCHEDULED_RETRY_COUNT,
      nowIso,
      cutoffIso,
    ),
    env.DB.prepare(
      `SELECT *
       FROM scheduled_posts
       WHERE status = 'pending' AND scheduled_at <= ?
       ORDER BY scheduled_at ASC, created_at ASC
       LIMIT ?`,
    ).bind(nowIso, limit),
  ]);

  let recoveredToPending = 0;
  let recoveredToFailed = 0;
  for (const row of (recoverRes?.results ?? []) as Array<{ status: string }>) {
    if (row.status === 'pending') {
      recoveredToPending += 1;
    } else if (row.status === 'failed') {
      recoveredToFailed += 1;
    }
  }

  const dueRows = (dueRowsResult?.results ?? []) as ScheduledPostRow[];
  if (dueRows.length === 0) {
    return {
      recoveredToPending,
      recoveredToFailed,
      scanned: 0,
      published: 0,
      failed: 0,
      skipped: 0,
      publishedPostIds: [],
    };
  }

  // Step 3: Batch atomic lock (pending -> publishing with non-null publishing_started_at)
  const lockResults = await env.DB.batch(
    dueRows.map((row) =>
      env.DB.prepare(
        `UPDATE scheduled_posts
         SET status = 'publishing',
             publishing_started_at = ?,
             updated_at = ?
         WHERE id = ? AND status = 'pending'`,
      ).bind(nowIso, nowIso, row.id),
    ),
  );

  const claimedRows: ScheduledPostRow[] = [];
  let skipped = 0;
  for (let i = 0; i < dueRows.length; i += 1) {
    if (Number(lockResults[i]?.meta?.changes ?? 0) === 1) {
      claimedRows.push(dueRows[i]);
    } else {
      skipped += 1;
    }
  }

  if (claimedRows.length === 0) {
    return {
      recoveredToPending,
      recoveredToFailed,
      scanned: dueRows.length,
      published: 0,
      failed: 0,
      skipped,
      publishedPostIds: [],
    };
  }

  // Step 4: Batch deduplicated prefetch (authors, quoted posts, mentions, quote access/permissions)
  const prefetch = await prefetchScheduledPostsBatchContext(
    env.DB,
    claimedRows,
  );

  // Step 5: Chunked concurrent publishing with per-post atomicity and independent failure isolation
  let published = 0;
  let failed = 0;
  const publishedPostIds: string[] = [];

  for (
    let i = 0;
    i < claimedRows.length;
    i += SCHEDULED_POSTS_PUBLISH_CONCURRENCY
  ) {
    const chunk = claimedRows.slice(i, i + SCHEDULED_POSTS_PUBLISH_CONCURRENCY);
    const settledOutcomes = await Promise.allSettled(
      chunk.map((row) =>
        publishScheduledPostRecord(env, row, {
          nowIso,
          executionCtx: options?.executionCtx,
          alreadyLocked: true,
          prefetch,
        }),
      ),
    );

    for (let j = 0; j < settledOutcomes.length; j += 1) {
      const settled = settledOutcomes[j];
      if (settled.status === 'fulfilled') {
        const outcome = settled.value;
        if (outcome.status === 'published') {
          published += 1;
          publishedPostIds.push(outcome.postId);
        } else if (outcome.status === 'failed') {
          failed += 1;
        } else {
          skipped += 1;
        }
      } else {
        console.error(
          `Unexpected rejection publishing scheduled post ${chunk[j]?.id}:`,
          settled.reason,
        );
        failed += 1;
      }
    }
  }

  return {
    recoveredToPending,
    recoveredToFailed,
    scanned: dueRows.length,
    published,
    failed,
    skipped,
    publishedPostIds,
  };
}
