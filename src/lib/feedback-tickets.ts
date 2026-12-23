import type {
  D1Database,
  D1PreparedStatement,
} from '@cloudflare/workers-types';
import type { Bindings } from '../types';
import { createOrUpdateNotification } from './notifications';
import { buildTopicHeatDeltaStatement, TOPIC_HEAT_WEIGHTS } from './post-tags';

const D1_IN_CLAUSE_CHUNK_SIZE = 50;

function chunkArray<T>(items: T[], chunkSize: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += chunkSize) {
    chunks.push(items.slice(i, i + chunkSize));
  }
  return chunks;
}

export type FeedbackTicketStatus =
  'pending' | 'confirmed' | 'in_progress' | 'launched' | 'closed';

export interface FeedbackTicketSummary {
  id: string;
  postId: string;
  feedbackQueueId: string;
  status: FeedbackTicketStatus;
  statusLabel: string;
  statusNote: string;
  updatedByAdmin: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CommentTicketEvent {
  ticketId: string;
  fromStatus: FeedbackTicketStatus;
  toStatus: FeedbackTicketStatus;
  fromStatusLabel: string;
  toStatusLabel: string;
}

export const FEEDBACK_TICKET_STATUS_LABELS: Record<
  FeedbackTicketStatus,
  string
> = {
  pending: '待处理',
  confirmed: '已确认',
  in_progress: '处理中',
  launched: '已上线',
  closed: '已关闭',
};

const VALID_STATUSES = new Set<string>(
  Object.keys(FEEDBACK_TICKET_STATUS_LABELS),
);

export function isValidFeedbackTicketStatus(
  value: unknown,
): value is FeedbackTicketStatus {
  return typeof value === 'string' && VALID_STATUSES.has(value);
}

export function getFeedbackTicketStatusLabel(status: string): string {
  if (isValidFeedbackTicketStatus(status)) {
    return FEEDBACK_TICKET_STATUS_LABELS[status];
  }
  return '待处理';
}

export interface FeedbackTicketRow {
  id: string;
  post_id: string;
  feedback_queue_id: string;
  status: string;
  status_note: string;
  updated_by_admin: number;
  created_at: string;
  updated_at: string;
}

export interface CommentTicketEventRow {
  comment_id: string;
  ticket_id: string;
  from_status: string;
  to_status: string;
}

export function serializeFeedbackTicket(
  row: FeedbackTicketRow,
): FeedbackTicketSummary {
  const status: FeedbackTicketStatus = isValidFeedbackTicketStatus(row.status)
    ? row.status
    : 'pending';
  return {
    id: row.id,
    postId: row.post_id,
    feedbackQueueId: row.feedback_queue_id,
    status,
    statusLabel: getFeedbackTicketStatusLabel(status),
    statusNote: row.status_note ?? '',
    updatedByAdmin: Boolean(row.updated_by_admin),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function buildFeedbackTicketsStatementsForPostIds(
  db: D1Database,
  postIds: string[],
): D1PreparedStatement[] {
  const uniqueIds = Array.from(new Set(postIds));
  if (uniqueIds.length === 0) return [];

  return chunkArray(uniqueIds, D1_IN_CLAUSE_CHUNK_SIZE).map((chunk) => {
    const whereClause =
      chunk.length === 1
        ? 'post_id = ?'
        : `post_id IN (${chunk.map(() => '?').join(', ')})`;
    return db
      .prepare(
        `SELECT id, post_id, feedback_queue_id, status, status_note, updated_by_admin, created_at, updated_at
         FROM feedback_tickets
         WHERE ${whereClause}`,
      )
      .bind(...chunk);
  });
}

export function mapFeedbackTicketRows(
  rows: FeedbackTicketRow[],
): Map<string, FeedbackTicketSummary> {
  const map = new Map<string, FeedbackTicketSummary>();
  for (const row of rows) {
    map.set(row.post_id, serializeFeedbackTicket(row));
  }
  return map;
}

/**
 * Batch-load feedback tickets keyed by post_id with chunked parameter binding.
 */
export async function fetchFeedbackTicketsForPostIds(
  db: D1Database,
  postIds: string[],
): Promise<Map<string, FeedbackTicketSummary>> {
  const statements = buildFeedbackTicketsStatementsForPostIds(db, postIds);
  if (statements.length === 0) return new Map();

  if (statements.length === 1) {
    const res = await statements[0].all<FeedbackTicketRow>();
    return mapFeedbackTicketRows(res.results ?? []);
  }

  const batchResults = await db.batch<FeedbackTicketRow>(statements);
  const allRows: FeedbackTicketRow[] = [];
  for (const res of batchResults) {
    if (res.results) {
      allRows.push(...res.results);
    }
  }
  return mapFeedbackTicketRows(allRows);
}

/**
 * Build a post-scoped query for comment ticket events using idx_comment_ticket_events_post_created.
 */
export function buildTicketEventsStatementForPostId(
  db: D1Database,
  postId: string,
): D1PreparedStatement {
  return db
    .prepare(
      `SELECT comment_id, ticket_id, from_status, to_status
       FROM comment_ticket_events
       WHERE post_id = ?
       ORDER BY created_at ASC`,
    )
    .bind(postId);
}

export function mapTicketEventRows(
  rows: CommentTicketEventRow[],
): Map<string, CommentTicketEvent> {
  const map = new Map<string, CommentTicketEvent>();
  for (const row of rows) {
    const fromStatus: FeedbackTicketStatus = isValidFeedbackTicketStatus(
      row.from_status,
    )
      ? row.from_status
      : 'pending';
    const toStatus: FeedbackTicketStatus = isValidFeedbackTicketStatus(
      row.to_status,
    )
      ? row.to_status
      : 'pending';
    map.set(row.comment_id, {
      ticketId: row.ticket_id,
      fromStatus,
      toStatus,
      fromStatusLabel: getFeedbackTicketStatusLabel(fromStatus),
      toStatusLabel: getFeedbackTicketStatusLabel(toStatus),
    });
  }
  return map;
}

export function buildTicketEventsStatementsForCommentIds(
  db: D1Database,
  commentIds: string[],
): D1PreparedStatement[] {
  const uniqueIds = Array.from(new Set(commentIds));
  if (uniqueIds.length === 0) return [];

  return chunkArray(uniqueIds, D1_IN_CLAUSE_CHUNK_SIZE).map((chunk) => {
    const whereClause =
      chunk.length === 1
        ? 'comment_id = ?'
        : `comment_id IN (${chunk.map(() => '?').join(', ')})`;
    return db
      .prepare(
        `SELECT comment_id, ticket_id, from_status, to_status
         FROM comment_ticket_events
         WHERE ${whereClause}`,
      )
      .bind(...chunk);
  });
}

/**
 * Batch-load comment ticket status transition events keyed by comment_id with chunked parameter binding.
 */
export async function fetchTicketEventsForCommentIds(
  db: D1Database,
  commentIds: string[],
): Promise<Map<string, CommentTicketEvent>> {
  const statements = buildTicketEventsStatementsForCommentIds(db, commentIds);
  if (statements.length === 0) return new Map();

  if (statements.length === 1) {
    const res = await statements[0].all<CommentTicketEventRow>();
    return mapTicketEventRows(res.results ?? []);
  }

  const batchResults = await db.batch<CommentTicketEventRow>(statements);
  const allRows: CommentTicketEventRow[] = [];
  for (const res of batchResults) {
    if (res.results) {
      allRows.push(...res.results);
    }
  }
  return mapTicketEventRows(allRows);
}

export type FeedbackTicketActorType = 'admin' | 'autodev';

export interface FeedbackTicketAuthor {
  id: string;
  nickname: string;
  avatarSeed: string;
  avatarUrl: string;
  isOfficial: boolean;
  officialBadge?: string;
}

export interface FeedbackTicketTransitionTarget {
  id: string;
  post_id: string;
  feedback_queue_id: string;
  status: string;
  created_at: string;
}

export interface ReplyAndTransitionFeedbackTicketParams {
  ticket: FeedbackTicketTransitionTarget;
  postAuthorId: string;
  content: string;
  toStatus: FeedbackTicketStatus;
  actorType: FeedbackTicketActorType;
  author: FeedbackTicketAuthor;
  skipNotification?: boolean;
  extraStatements?: (ctx: {
    commentId: string;
    nowIso: string;
  }) => D1PreparedStatement[];
}

export interface ReplyAndTransitionFeedbackTicketResult {
  commentId: string;
  eventId: string;
  nowIso: string;
  fromStatus: FeedbackTicketStatus;
  toStatus: FeedbackTicketStatus;
  fromStatusLabel: string;
  toStatusLabel: string;
  notificationPreview: string;
  author: FeedbackTicketAuthor;
  ticket: FeedbackTicketSummary;
  ticketEvent: CommentTicketEvent;
}

/**
 * Atomically insert a feedback ticket reply comment, increment post comment count,
 * update topic heat, record the comment_ticket_events transition, update feedback_tickets,
 * and notify the post author with the formatted ticket status preview.
 */
export async function replyAndTransitionFeedbackTicket(
  env: Pick<Bindings, 'DB' | 'USER_REALTIME'>,
  params: ReplyAndTransitionFeedbackTicketParams,
): Promise<ReplyAndTransitionFeedbackTicketResult> {
  const {
    ticket,
    postAuthorId,
    content,
    toStatus,
    actorType,
    author,
    skipNotification,
    extraStatements,
  } = params;

  const fromStatus: FeedbackTicketStatus = isValidFeedbackTicketStatus(
    ticket.status,
  )
    ? ticket.status
    : 'pending';
  const commentId = crypto.randomUUID();
  const eventId = crypto.randomUUID();
  const nowIso = new Date().toISOString();

  const statements: D1PreparedStatement[] = [
    env.DB.prepare(
      'INSERT INTO comments (id, post_id, author_id, content, created_at) VALUES (?, ?, ?, ?, ?)',
    ).bind(commentId, ticket.post_id, author.id, content, nowIso),
    env.DB.prepare(
      'UPDATE posts SET comments_count = comments_count + 1 WHERE id = ?',
    ).bind(ticket.post_id),
    buildTopicHeatDeltaStatement(
      env.DB,
      ticket.post_id,
      TOPIC_HEAT_WEIGHTS.comment,
      nowIso,
    ),
    env.DB.prepare(
      `INSERT INTO comment_ticket_events (id, comment_id, ticket_id, post_id, from_status, to_status, actor_type, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    ).bind(
      eventId,
      commentId,
      ticket.id,
      ticket.post_id,
      fromStatus,
      toStatus,
      actorType,
      nowIso,
    ),
    env.DB.prepare(
      `UPDATE feedback_tickets
       SET status = ?, status_note = ?, last_reply_comment_id = ?, updated_by_admin = 1, updated_at = ?
       WHERE id = ?`,
    ).bind(toStatus, content, commentId, nowIso, ticket.id),
    ...(extraStatements ? extraStatements({ commentId, nowIso }) : []),
  ];

  await env.DB.batch(statements);

  const fromStatusLabel = getFeedbackTicketStatusLabel(fromStatus);
  const toStatusLabel = getFeedbackTicketStatusLabel(toStatus);
  const notificationPreview = `[工单${toStatusLabel}] ${content}`;

  if (!skipNotification) {
    await createOrUpdateNotification(env, {
      recipientId: postAuthorId,
      actorId: author.id,
      type: 'comment',
      postId: ticket.post_id,
      commentId,
      contentPreview: notificationPreview,
    });
  }

  const ticketEvent: CommentTicketEvent = {
    ticketId: ticket.id,
    fromStatus,
    toStatus,
    fromStatusLabel,
    toStatusLabel,
  };

  const updatedTicket = serializeFeedbackTicket({
    id: ticket.id,
    post_id: ticket.post_id,
    feedback_queue_id: ticket.feedback_queue_id,
    status: toStatus,
    status_note: content,
    updated_by_admin: 1,
    created_at: ticket.created_at,
    updated_at: nowIso,
  });

  return {
    commentId,
    eventId,
    nowIso,
    fromStatus,
    toStatus,
    fromStatusLabel,
    toStatusLabel,
    notificationPreview,
    author: { ...author },
    ticket: updatedTicket,
    ticketEvent,
  };
}
