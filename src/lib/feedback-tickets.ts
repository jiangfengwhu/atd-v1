import type {
  D1Database,
  D1PreparedStatement,
} from '@cloudflare/workers-types';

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

/**
 * Batch-load comment ticket status transition events keyed by comment_id with chunked parameter binding.
 */
export async function fetchTicketEventsForCommentIds(
  db: D1Database,
  commentIds: string[],
): Promise<Map<string, CommentTicketEvent>> {
  const uniqueIds = Array.from(new Set(commentIds));
  if (uniqueIds.length === 0) return new Map();

  const statements = chunkArray(uniqueIds, D1_IN_CLAUSE_CHUNK_SIZE).map(
    (chunk) => {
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
    },
  );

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
