import type {
  D1Database,
  D1PreparedStatement,
} from '@cloudflare/workers-types';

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
  votesCount: number;
}

export interface PollSummary {
  id: string;
  multiple: boolean;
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
  durationSeconds: PollDurationSeconds;
}

export type SanitizePollInputResult =
  { ok: true; poll: SanitizedPollInput | null } | { ok: false; error: string };

export interface PostPollRow {
  id: string;
  post_id: string;
  multiple: number;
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
      votesCount: 0,
    }),
  );

  const statements: D1PreparedStatement[] = [
    db
      .prepare(
        `INSERT INTO post_polls (id, post_id, multiple, expires_at, voters_count, votes_count, created_at)
         VALUES (?, ?, ?, ?, 0, 0, ?)`,
      )
      .bind(pollId, postId, input.multiple ? 1 : 0, expiresAt, nowIso),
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

export function buildDeletePostPollStatements(
  db: D1Database,
  postId: string,
): D1PreparedStatement[] {
  return [
    db
      .prepare(
        `DELETE FROM post_poll_votes
         WHERE poll_id IN (SELECT id FROM post_polls WHERE post_id = ?)`,
      )
      .bind(postId),
    db
      .prepare(
        `DELETE FROM post_poll_options
         WHERE poll_id IN (SELECT id FROM post_polls WHERE post_id = ?)`,
      )
      .bind(postId),
    db.prepare('DELETE FROM post_polls WHERE post_id = ?').bind(postId),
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
          `SELECT id, post_id, multiple, expires_at, voters_count, votes_count, created_at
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

  return {
    id: pollRow.id,
    multiple: Boolean(pollRow.multiple),
    expiresAt: pollRow.expires_at,
    expired: Date.parse(pollRow.expires_at) <= nowMs,
    votesCount: Number(pollRow.votes_count ?? 0),
    votersCount: Number(pollRow.voters_count ?? 0),
    voted: ownOptionIds.length > 0,
    ownOptionIds,
    options: sortedOptions.map((opt) => ({
      id: opt.id,
      position: Number(opt.position),
      label: opt.label,
      votesCount: Number(opt.votes_count ?? 0),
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
