import type {
  D1Database,
  D1PreparedStatement,
  ExecutionContext,
} from '@cloudflare/workers-types';
import type { Bindings } from '../types';
import {
  type CreateOrUpdateNotificationsBatchParams,
  createOrUpdateNotificationsMultiBatch,
} from './notifications';
import {
  createScheduledBatchRealtimeBudget,
  type RealtimePushBudget,
} from './realtime';
import {
  createWebPushFanoutBudget,
  isWebPushConfigured,
  type WebPushFanoutBudget,
} from './web-push';

const QUERY_CHUNK_SIZE = 50;

export const MIN_POLL_OPTIONS = 2;
export const MAX_POLL_OPTIONS = 4;
export const MAX_POLL_OPTION_LENGTH = 50;
export const POLL_DURATION_SECONDS = [3600, 86400, 259200, 604800] as const;

export type PollDurationSeconds = (typeof POLL_DURATION_SECONDS)[number];

const ALLOWED_POLL_DURATIONS = new Set<number>(POLL_DURATION_SECONDS);

export interface PollOptionSummary {
  id: string;
  position: number;
  label: string;
  votesCount: number | null;
}

export interface PollSummary {
  id: string;
  multiple: boolean;
  hideTotals: boolean;
  expiresAt: string;
  expired: boolean;
  votesCount: number;
  votersCount: number;
  voted: boolean;
  ownOptionIds: string[];
  options: PollOptionSummary[];
}

export interface SanitizedPollInput {
  options: string[];
  multiple: boolean;
  hideTotals: boolean;
  durationSeconds: PollDurationSeconds;
}

export type SanitizePollInputResult =
  { ok: true; poll: SanitizedPollInput | null } | { ok: false; error: string };

export interface PostPollRow {
  id: string;
  post_id: string;
  multiple: number;
  hide_totals?: number;
  expires_at: string;
  voters_count: number;
  votes_count: number;
  created_at: string;
}

export interface PostPollOptionRow {
  id: string;
  poll_id: string;
  position: number;
  label: string;
  votes_count: number;
}

export interface PostPollVoteRow {
  poll_id: string;
  option_id: string;
}

export function sanitizePollInput(raw: unknown): SanitizePollInputResult {
  if (raw === undefined || raw === null) {
    return { ok: true, poll: null };
  }
  if (typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, error: '投票参数格式无效' };
  }

  const record = raw as {
    options?: unknown;
    multiple?: unknown;
    hideTotals?: unknown;
    durationSeconds?: unknown;
  };

  if (!Array.isArray(record.options)) {
    return { ok: false, error: '投票选项必须为数组' };
  }
  if (
    record.options.length < MIN_POLL_OPTIONS ||
    record.options.length > MAX_POLL_OPTIONS
  ) {
    return {
      ok: false,
      error: `投票选项数量需在 ${MIN_POLL_OPTIONS} 到 ${MAX_POLL_OPTIONS} 个之间`,
    };
  }

  const options: string[] = [];
  const seen = new Set<string>();
  for (const item of record.options) {
    if (typeof item !== 'string') {
      return { ok: false, error: '投票选项内容格式无效' };
    }
    const trimmed = item.trim();
    if (!trimmed) {
      return { ok: false, error: '投票选项不能为空' };
    }
    if (trimmed.length > MAX_POLL_OPTION_LENGTH) {
      return {
        ok: false,
        error: `每个投票选项长度不能超过 ${MAX_POLL_OPTION_LENGTH} 个字符`,
      };
    }
    if (seen.has(trimmed)) {
      return { ok: false, error: '投票选项不能重复' };
    }
    seen.add(trimmed);
    options.push(trimmed);
  }

  let multiple = false;
  if (record.multiple !== undefined) {
    if (typeof record.multiple !== 'boolean') {
      return { ok: false, error: '投票单多选模式参数无效' };
    }
    multiple = record.multiple;
  }

  let hideTotals = false;
  if (record.hideTotals !== undefined) {
    if (typeof record.hideTotals !== 'boolean') {
      return { ok: false, error: '投票隐藏票数参数无效' };
    }
    hideTotals = record.hideTotals;
  }

  const durationNum =
    typeof record.durationSeconds === 'number'
      ? record.durationSeconds
      : Number.NaN;
  if (
    !Number.isInteger(durationNum) ||
    !ALLOWED_POLL_DURATIONS.has(durationNum)
  ) {
    return {
      ok: false,
      error: '投票截止时长仅支持 1 小时、24 小时、3 天或 7 天',
    };
  }

  return {
    ok: true,
    poll: {
      options,
      multiple,
      hideTotals,
      durationSeconds: durationNum as PollDurationSeconds,
    },
  };
}

export function buildCreatePollStatements(
  db: D1Database,
  postId: string,
  input: SanitizedPollInput,
  nowIso: string,
): {
  statements: D1PreparedStatement[];
  summary: PollSummary;
} {
  const pollId = crypto.randomUUID();
  const expiresAt = new Date(
    Date.parse(nowIso) + input.durationSeconds * 1000,
  ).toISOString();

  const optionSummaries: PollOptionSummary[] = input.options.map(
    (label, index) => ({
      id: crypto.randomUUID(),
      position: index,
      label,
      votesCount: input.hideTotals ? null : 0,
    }),
  );

  const statements: D1PreparedStatement[] = [
    db
      .prepare(
        `INSERT INTO post_polls (id, post_id, multiple, hide_totals, expires_at, voters_count, votes_count, created_at)
         VALUES (?, ?, ?, ?, ?, 0, 0, ?)`,
      )
      .bind(
        pollId,
        postId,
        input.multiple ? 1 : 0,
        input.hideTotals ? 1 : 0,
        expiresAt,
        nowIso,
      ),
    ...optionSummaries.map((opt) =>
      db
        .prepare(
          `INSERT INTO post_poll_options (id, poll_id, position, label, votes_count)
           VALUES (?, ?, ?, ?, 0)`,
        )
        .bind(opt.id, pollId, opt.position, opt.label),
    ),
  ];

  return {
    statements,
    summary: {
      id: pollId,
      multiple: input.multiple,
      hideTotals: input.hideTotals,
      expiresAt,
      expired: false,
      votesCount: 0,
      votersCount: 0,
      voted: false,
      ownOptionIds: [],
      options: optionSummaries,
    },
  };
}

export function buildDeletePostsPollsStatements(
  db: D1Database,
  postIds: readonly string[],
): D1PreparedStatement[] {
  const uniqueIds = Array.from(
    new Set(postIds.filter((id) => typeof id === 'string' && id.length > 0)),
  );
  if (uniqueIds.length === 0) {
    return [];
  }

  const placeholders = uniqueIds.map(() => '?').join(', ');
  return [
    db
      .prepare(
        `DELETE FROM post_poll_votes
         WHERE poll_id IN (SELECT id FROM post_polls WHERE post_id IN (${placeholders}))`,
      )
      .bind(...uniqueIds),
    db
      .prepare(
        `DELETE FROM post_poll_options
         WHERE poll_id IN (SELECT id FROM post_polls WHERE post_id IN (${placeholders}))`,
      )
      .bind(...uniqueIds),
    db
      .prepare(`DELETE FROM post_polls WHERE post_id IN (${placeholders})`)
      .bind(...uniqueIds),
  ];
}

export function buildPollsStatementsForPostIds(
  db: D1Database,
  postIds: string[],
  viewerId?: string | null,
): {
  pollStmts: D1PreparedStatement[];
  optionStmts: D1PreparedStatement[];
  voteStmts: D1PreparedStatement[];
} {
  const uniqueIds = Array.from(
    new Set(postIds.filter((id) => typeof id === 'string' && id.trim())),
  );
  if (uniqueIds.length === 0) {
    return { pollStmts: [], optionStmts: [], voteStmts: [] };
  }

  const pollStmts: D1PreparedStatement[] = [];
  const optionStmts: D1PreparedStatement[] = [];
  const voteStmts: D1PreparedStatement[] = [];

  for (let i = 0; i < uniqueIds.length; i += QUERY_CHUNK_SIZE) {
    const chunk = uniqueIds.slice(i, i + QUERY_CHUNK_SIZE);
    const placeholders = chunk.map(() => '?').join(', ');

    pollStmts.push(
      db
        .prepare(
          `SELECT id, post_id, multiple, hide_totals, expires_at, voters_count, votes_count, created_at
           FROM post_polls
           WHERE post_id IN (${placeholders})`,
        )
        .bind(...chunk),
    );

    optionStmts.push(
      db
        .prepare(
          `SELECT o.id, o.poll_id, o.position, o.label, o.votes_count
           FROM post_poll_options o
           JOIN post_polls pp ON pp.id = o.poll_id
           WHERE pp.post_id IN (${placeholders})
           ORDER BY o.poll_id ASC, o.position ASC`,
        )
        .bind(...chunk),
    );

    if (viewerId) {
      voteStmts.push(
        db
          .prepare(
            `SELECT v.poll_id, v.option_id
             FROM post_poll_votes v
             JOIN post_polls pp ON pp.id = v.poll_id
             WHERE pp.post_id IN (${placeholders})
               AND v.user_id = ?`,
          )
          .bind(...chunk, viewerId),
      );
    }
  }

  return { pollStmts, optionStmts, voteStmts };
}

export function serializePoll(
  pollRow: PostPollRow,
  optionRows: PostPollOptionRow[],
  ownOptionIdSet: ReadonlySet<string>,
  nowMs = Date.now(),
): PollSummary {
  const sortedOptions = [...optionRows].sort(
    (a, b) => Number(a.position) - Number(b.position),
  );
  const ownOptionIds = sortedOptions
    .filter((opt) => ownOptionIdSet.has(opt.id))
    .map((opt) => opt.id);

  const expired = Date.parse(pollRow.expires_at) <= nowMs;
  const hideTotals = Boolean(pollRow.hide_totals);
  const maskOptionVotes = hideTotals && !expired;

  return {
    id: pollRow.id,
    multiple: Boolean(pollRow.multiple),
    hideTotals,
    expiresAt: pollRow.expires_at,
    expired,
    votesCount: Number(pollRow.votes_count ?? 0),
    votersCount: Number(pollRow.voters_count ?? 0),
    voted: ownOptionIds.length > 0,
    ownOptionIds,
    options: sortedOptions.map((opt) => ({
      id: opt.id,
      position: Number(opt.position),
      label: opt.label,
      votesCount: maskOptionVotes ? null : Number(opt.votes_count ?? 0),
    })),
  };
}

export function mapPollRows(
  pollRows: PostPollRow[],
  optionRows: PostPollOptionRow[],
  voteRows: PostPollVoteRow[],
  nowMs = Date.now(),
): Map<string, PollSummary> {
  const optionsByPollId = new Map<string, PostPollOptionRow[]>();
  for (const opt of optionRows) {
    const list = optionsByPollId.get(opt.poll_id) ?? [];
    list.push(opt);
    optionsByPollId.set(opt.poll_id, list);
  }

  const votesByPollId = new Map<string, Set<string>>();
  for (const vote of voteRows) {
    const set = votesByPollId.get(vote.poll_id) ?? new Set<string>();
    set.add(vote.option_id);
    votesByPollId.set(vote.poll_id, set);
  }

  const result = new Map<string, PollSummary>();
  for (const poll of pollRows) {
    const options = optionsByPollId.get(poll.id) ?? [];
    const ownSet = votesByPollId.get(poll.id) ?? new Set<string>();
    result.set(poll.post_id, serializePoll(poll, options, ownSet, nowMs));
  }
  return result;
}

export const DEFAULT_EXPIRED_POLL_BATCH_LIMIT = 50;
export const MAX_EXPIRED_POLL_BATCH_LIMIT = 50;

interface DueExpiredPollRow {
  id: string;
  post_id: string;
  multiple: number;
  expires_at: string;
  voters_count: number;
  votes_count: number;
  post_author_id: string | null;
}

interface PollVoterRow {
  poll_id: string;
  user_id: string;
}

export interface RunExpiredPollNotificationsBatchOptions {
  now?: Date;
  limit?: number;
  executionCtx?: ExecutionContext;
  realtimeBudget?: RealtimePushBudget;
  webPushBudget?: WebPushFanoutBudget;
  maxRealtimeSubrequests?: number;
  webPushFetchImpl?: typeof fetch;
}

export interface RunExpiredPollNotificationsBatchResult {
  scanned: number;
  claimed: number;
  notifiedPolls: number;
  skippedDeletedPosts: number;
  skippedAlreadyClaimed: number;
  notificationsInserted: number;
  failedPolls: number;
}

export function formatExpiredPollContentPreview(params: {
  votersCount: number;
  votesCount: number;
  options: ReadonlyArray<Pick<PostPollOptionRow, 'label' | 'votes_count'>>;
}): string {
  const votersCount = Math.max(0, Number(params.votersCount ?? 0));
  const votesCount = Math.max(0, Number(params.votesCount ?? 0));
  if (votesCount === 0 || params.options.length === 0) {
    return '投票已结束 · 暂无投票';
  }

  let maxVotes = 0;
  for (const opt of params.options) {
    const count = Number(opt.votes_count ?? 0);
    if (count > maxVotes) {
      maxVotes = count;
    }
  }
  if (maxVotes <= 0) {
    return `投票已结束 · 共 ${votersCount} 人参与`;
  }

  const winners = params.options.filter(
    (opt) => Number(opt.votes_count ?? 0) === maxVotes,
  );
  const pct = Math.round((maxVotes / votesCount) * 100);
  const participantsText =
    votersCount > 0 ? `共 ${votersCount} 人投票` : `共 ${votesCount} 票`;
  if (winners.length === 1) {
    return `${participantsText} · 最高票：「${winners[0].label}」（${pct}%）`.slice(
      0,
      160,
    );
  }
  const labels = winners.map((w) => w.label).join(' / ');
  return `${participantsText} · 并列最高：「${labels}」（${pct}%）`.slice(
    0,
    160,
  );
}

/**
 * Scans expired post polls that have not yet dispatched expiration notifications,
 * atomically claims them via conditional UPDATE, and fans out `poll` notifications
 * to the poll creator and all distinct voters within shared realtime & Web Push budgets.
 */
export async function runExpiredPollNotificationsBatch(
  env: Pick<
    Bindings,
    | 'DB'
    | 'USER_REALTIME'
    | 'REALTIME_PUSH_BUDGET_SCHEDULED'
    | 'VAPID_PUBLIC_KEY'
    | 'VAPID_PRIVATE_KEY'
    | 'VAPID_SUBJECT'
    | 'WEB_PUSH_FANOUT_BUDGET'
  >,
  options?: RunExpiredPollNotificationsBatchOptions,
): Promise<RunExpiredPollNotificationsBatchResult> {
  const nowIso = (options?.now ?? new Date()).toISOString();
  const limit = Math.max(
    1,
    Math.min(
      MAX_EXPIRED_POLL_BATCH_LIMIT,
      Math.floor(options?.limit ?? DEFAULT_EXPIRED_POLL_BATCH_LIMIT),
    ),
  );

  // Step 1: Scan due unnotified polls using idx_post_polls_pending_expiration_notify
  const dueRes = await env.DB.prepare(
    `SELECT pp.id, pp.post_id, pp.multiple, pp.expires_at, pp.voters_count, pp.votes_count,
            p.author_id AS post_author_id
     FROM post_polls pp
     LEFT JOIN posts p ON p.id = pp.post_id
     WHERE pp.expired_notified_at IS NULL
       AND pp.expires_at <= ?
     ORDER BY pp.expires_at ASC
     LIMIT ?`,
  )
    .bind(nowIso, limit)
    .all<DueExpiredPollRow>();

  const dueRows = (dueRes.results ?? []) as DueExpiredPollRow[];
  if (dueRows.length === 0) {
    return {
      scanned: 0,
      claimed: 0,
      notifiedPolls: 0,
      skippedDeletedPosts: 0,
      skippedAlreadyClaimed: 0,
      notificationsInserted: 0,
      failedPolls: 0,
    };
  }

  // Step 2: Atomic batch conditional claim so concurrent cron runs never double-dispatch
  const claimResults = await env.DB.batch(
    dueRows.map((row) =>
      env.DB.prepare(
        `UPDATE post_polls
         SET expired_notified_at = ?
         WHERE id = ?
           AND expired_notified_at IS NULL
           AND expires_at <= ?`,
      ).bind(nowIso, row.id, nowIso),
    ),
  );

  const claimedActiveRows: DueExpiredPollRow[] = [];
  let claimed = 0;
  let skippedDeletedPosts = 0;
  let skippedAlreadyClaimed = 0;

  for (let i = 0; i < dueRows.length; i += 1) {
    if (Number(claimResults[i]?.meta?.changes ?? 0) !== 1) {
      skippedAlreadyClaimed += 1;
      continue;
    }
    claimed += 1;
    const row = dueRows[i];
    if (!row.post_author_id) {
      skippedDeletedPosts += 1;
      continue;
    }
    claimedActiveRows.push(row);
  }

  if (claimedActiveRows.length === 0) {
    return {
      scanned: dueRows.length,
      claimed,
      notifiedPolls: 0,
      skippedDeletedPosts,
      skippedAlreadyClaimed,
      notificationsInserted: 0,
      failedPolls: 0,
    };
  }

  // Step 3: Batch-fetch options and distinct voters for all claimed active polls
  const claimedPollIds = claimedActiveRows.map((r) => r.id);
  const placeholders = claimedPollIds.map(() => '?').join(', ');
  const [optionsRes, votersRes] = await env.DB.batch([
    env.DB.prepare(
      `SELECT id, poll_id, position, label, votes_count
       FROM post_poll_options
       WHERE poll_id IN (${placeholders})
       ORDER BY poll_id ASC, position ASC`,
    ).bind(...claimedPollIds),
    env.DB.prepare(
      `SELECT DISTINCT poll_id, user_id
       FROM post_poll_votes
       WHERE poll_id IN (${placeholders})`,
    ).bind(...claimedPollIds),
  ]);

  const optionsByPollId = new Map<string, PostPollOptionRow[]>();
  for (const opt of (optionsRes?.results ?? []) as PostPollOptionRow[]) {
    const list = optionsByPollId.get(opt.poll_id) ?? [];
    list.push(opt);
    optionsByPollId.set(opt.poll_id, list);
  }

  const votersByPollId = new Map<string, string[]>();
  for (const vote of (votersRes?.results ?? []) as PollVoterRow[]) {
    const list = votersByPollId.get(vote.poll_id) ?? [];
    list.push(vote.user_id);
    votersByPollId.set(vote.poll_id, list);
  }

  // Step 4: Fan out notifications with shared realtime & Web Push budgets
  const sharedRealtimeBudget =
    options?.realtimeBudget ??
    createScheduledBatchRealtimeBudget(env, {
      scope: 'expired-polls-batch',
      maxSubrequests: options?.maxRealtimeSubrequests,
    });
  const sharedWebPushBudget =
    options?.webPushBudget ??
    (isWebPushConfigured(env) ? createWebPushFanoutBudget(env) : undefined);

  let notifiedPolls = 0;
  let notificationsInserted = 0;
  let failedPolls = 0;

  const fanoutPollRows: DueExpiredPollRow[] = [];
  const fanoutItems: CreateOrUpdateNotificationsBatchParams[] = [];

  for (const poll of claimedActiveRows) {
    const authorId = poll.post_author_id;
    if (!authorId) {
      continue;
    }
    const pollOptions = optionsByPollId.get(poll.id) ?? [];
    const voterIds = votersByPollId.get(poll.id) ?? [];
    const recipientIds = [authorId, ...voterIds];
    const contentPreview = formatExpiredPollContentPreview({
      votersCount: poll.voters_count,
      votesCount: poll.votes_count,
      options: pollOptions,
    });

    fanoutPollRows.push(poll);
    fanoutItems.push({
      recipientIds,
      actorId: authorId,
      type: 'poll',
      postId: poll.post_id,
      contentPreview,
      nowIso,
      realtimeBudget: sharedRealtimeBudget,
      webPushBudget: sharedWebPushBudget,
      webPushFetchImpl: options?.webPushFetchImpl,
    });
  }

  const fanoutOutcomes = await createOrUpdateNotificationsMultiBatch(
    env,
    fanoutItems,
    {
      itemChunkSize: 10,
      realtimeBudget: sharedRealtimeBudget,
      webPushBudget: sharedWebPushBudget,
      webPushFetchImpl: options?.webPushFetchImpl,
    },
  );

  for (let i = 0; i < fanoutOutcomes.length; i += 1) {
    const outcome = fanoutOutcomes[i];
    if (outcome.ok) {
      notifiedPolls += 1;
      notificationsInserted += outcome.result.insertedCount;
    } else {
      failedPolls += 1;
      const poll = fanoutPollRows[i];
      console.error('Failed to fan out expired poll notifications:', {
        pollId: poll?.id,
        postId: poll?.post_id,
        error: outcome.error,
      });
    }
  }

  return {
    scanned: dueRows.length,
    claimed,
    notifiedPolls,
    skippedDeletedPosts,
    skippedAlreadyClaimed,
    notificationsInserted,
    failedPolls,
  };
}
