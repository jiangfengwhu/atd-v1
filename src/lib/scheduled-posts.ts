import type {
  D1Database,
  D1PreparedStatement,
  ExecutionContext,
} from '@cloudflare/workers-types';
import { tryPushToAutoDevStudio } from '../routes/signals';
import type { Bindings } from '../types';
import { projectProtectedContent } from './content-protection';
import { sha256Hex } from './crypto';
import { extractMentionTokens, resolveMentionedUsers } from './mentions';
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
export const STUCK_PUBLISHING_TIMEOUT_MS = 10 * 60 * 1000; // 10 minutes
export const MAX_SCHEDULED_RETRY_COUNT = 2;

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

export async function publishScheduledPostRecord(
  env: Bindings,
  row: ScheduledPostRow,
  options?: {
    nowIso?: string;
    executionCtx?: WaitUntilContext;
    allowFailedStatus?: boolean;
  },
): Promise<PublishScheduledPostOutcome> {
  const db = env.DB;
  const nowIso = options?.nowIso ?? new Date().toISOString();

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

  try {
    const author = await db
      .prepare('SELECT id, nickname FROM users WHERE id = ? LIMIT 1')
      .bind(row.author_id)
      .first<{ id: string; nickname: string }>();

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
      quotedPostRow = await loadQuotedPostRow(db, quotedPostId);
      if (!quotedPostRow) {
        const errMsg = '原引用动态已删除，无法自动发布';
        await markScheduledPostFailed(db, row.id, errMsg, nowIso);
        return { status: 'failed', error: errMsg };
      }
      const quotedVisibility = normalizePostVisibility(
        quotedPostRow.visibility,
      );
      if (quotedVisibility === 'followers') {
        const canViewQuoted = await checkPostViewAccess(db, {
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
      const quotePermission = await checkQuotePermission(db, {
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

    const mentionTokens = extractMentionTokens(content);
    const mentions = await resolveMentionedUsers(db, mentionTokens);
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

  // Step 1: Recover stuck 'publishing' rows older than 10 minutes
  const retryableRes = await env.DB.prepare(
    `UPDATE scheduled_posts
     SET status = 'pending',
         retry_count = retry_count + 1,
         publishing_started_at = NULL,
         updated_at = ?
     WHERE status = 'publishing'
       AND COALESCE(publishing_started_at, updated_at) <= ?
       AND retry_count < ?`,
  )
    .bind(nowIso, cutoffIso, MAX_SCHEDULED_RETRY_COUNT)
    .run();

  const exhaustedRes = await env.DB.prepare(
    `UPDATE scheduled_posts
     SET status = 'failed',
         error_message = '发布超时中断，请重新编辑或重试',
         publishing_started_at = NULL,
         updated_at = ?
     WHERE status = 'publishing'
       AND COALESCE(publishing_started_at, updated_at) <= ?
       AND retry_count >= ?`,
  )
    .bind(nowIso, cutoffIso, MAX_SCHEDULED_RETRY_COUNT)
    .run();

  const recoveredToPending = Number(retryableRes.meta?.changes ?? 0);
  const recoveredToFailed = Number(exhaustedRes.meta?.changes ?? 0);

  // Step 2: Scan due pending tasks up to batch limit
  const dueRowsResult = await env.DB.prepare(
    `SELECT *
     FROM scheduled_posts
     WHERE status = 'pending' AND scheduled_at <= ?
     ORDER BY scheduled_at ASC, created_at ASC
     LIMIT ?`,
  )
    .bind(nowIso, limit)
    .all<ScheduledPostRow>();

  const dueRows = dueRowsResult.results ?? [];

  let published = 0;
  let failed = 0;
  let skipped = 0;
  const publishedPostIds: string[] = [];

  for (const row of dueRows) {
    const outcome = await publishScheduledPostRecord(env, row, {
      nowIso,
      executionCtx: options?.executionCtx,
    });
    if (outcome.status === 'published') {
      published += 1;
      publishedPostIds.push(outcome.postId);
    } else if (outcome.status === 'failed') {
      failed += 1;
    } else {
      skipped += 1;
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
