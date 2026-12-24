import type {
  D1Database,
  D1PreparedStatement,
} from '@cloudflare/workers-types';
import {
  extractMentionTokens,
  MAX_MENTIONS_PER_POST,
  MENTION_PATTERN,
  OFFICIAL_FEEDBACK_ALIASES,
  URL_MASK_PATTERN,
} from '../../shared/mentions';
import { OFFICIAL_FEEDBACK_USER_ID } from './official';

export {
  extractMentionTokens,
  MAX_MENTIONS_PER_POST,
  MENTION_PATTERN,
  OFFICIAL_FEEDBACK_ALIASES,
  URL_MASK_PATTERN,
};

const D1_IN_CLAUSE_CHUNK_SIZE = 50;
const D1_OFFICIAL_IN_CLAUSE_CHUNK_SIZE = 40;
const OFFICIAL_ALIAS_SET = new Set(OFFICIAL_FEEDBACK_ALIASES);

export interface ResolvedMention {
  userId: string;
  nickname: string;
  matchedText: string;
  isOfficial: boolean;
  isFeedbackAccount?: boolean;
  officialBadge?: string;
}

export interface MentionUserLookupRow {
  id: string;
  nickname: string;
  created_at: string;
  is_official: number;
  is_feedback_account: number;
  official_badge: string;
  official_handle: string;
}

export function buildResolveMentionUsersByNicknameSql(
  tokenCount: number,
): string {
  const whereClause =
    tokenCount === 1
      ? 'u.nickname_lower = ?'
      : `u.nickname_lower IN (${Array.from({ length: tokenCount }, () => '?').join(', ')})`;

  return `SELECT u.id, u.nickname, u.created_at,
        CASE WHEN oa.user_id IS NOT NULL THEN 1 ELSE 0 END AS is_official,
        COALESCE(oa.is_feedback_account, 0) AS is_feedback_account,
        COALESCE(oa.badge_label, '') AS official_badge,
        COALESCE(oa.handle, '') AS official_handle
 FROM users u
 LEFT JOIN official_accounts oa ON oa.user_id = u.id
 WHERE ${whereClause}`;
}

export function buildResolveMentionOfficialAccountsSql(
  tokenCount: number,
): string {
  const placeholders = Array.from({ length: tokenCount }, () => '?').join(', ');
  const handleClause =
    tokenCount === 1
      ? 'LOWER(oa.handle) = ?'
      : `LOWER(oa.handle) IN (${placeholders})`;
  const badgeClause =
    tokenCount === 1
      ? 'LOWER(oa.badge_label) = ?'
      : `LOWER(oa.badge_label) IN (${placeholders})`;

  return `SELECT u.id, u.nickname, u.created_at,
        1 AS is_official,
        COALESCE(oa.is_feedback_account, 0) AS is_feedback_account,
        COALESCE(oa.badge_label, '') AS official_badge,
        COALESCE(oa.handle, '') AS official_handle
 FROM official_accounts oa
 JOIN users u ON u.id = oa.user_id
 WHERE ${handleClause}
    OR ${badgeClause}`;
}

export const RESOLVE_MENTION_BY_USER_ID_SQL = `SELECT u.id, u.nickname, u.created_at,
        CASE WHEN oa.user_id IS NOT NULL THEN 1 ELSE 0 END AS is_official,
        COALESCE(oa.is_feedback_account, 0) AS is_feedback_account,
        COALESCE(oa.badge_label, '') AS official_badge,
        COALESCE(oa.handle, '') AS official_handle
 FROM users u
 LEFT JOIN official_accounts oa ON oa.user_id = u.id
 WHERE u.id = ?`;

export function buildResolveMentionCandidateStatements(
  db: D1Database,
  tokens: string[],
): D1PreparedStatement[] {
  if (tokens.length === 0) return [];

  const loweredTokens = Array.from(new Set(tokens.map((t) => t.toLowerCase())));
  const includesOfficialAlias = loweredTokens.some((t) =>
    OFFICIAL_ALIAS_SET.has(t),
  );

  const statements: D1PreparedStatement[] = [];

  for (let i = 0; i < loweredTokens.length; i += D1_IN_CLAUSE_CHUNK_SIZE) {
    const chunk = loweredTokens.slice(i, i + D1_IN_CLAUSE_CHUNK_SIZE);
    statements.push(
      db
        .prepare(buildResolveMentionUsersByNicknameSql(chunk.length))
        .bind(...chunk),
    );
  }

  for (
    let i = 0;
    i < loweredTokens.length;
    i += D1_OFFICIAL_IN_CLAUSE_CHUNK_SIZE
  ) {
    const chunk = loweredTokens.slice(i, i + D1_OFFICIAL_IN_CLAUSE_CHUNK_SIZE);
    statements.push(
      db
        .prepare(buildResolveMentionOfficialAccountsSql(chunk.length))
        .bind(...chunk, ...chunk),
    );
  }

  if (includesOfficialAlias) {
    statements.push(
      db
        .prepare(RESOLVE_MENTION_BY_USER_ID_SQL)
        .bind(OFFICIAL_FEEDBACK_USER_ID),
    );
  }

  return statements;
}

export function sortMentionCandidates(
  rows: MentionUserLookupRow[],
): MentionUserLookupRow[] {
  const candidateMap = new Map<string, MentionUserLookupRow>();
  for (const row of rows) {
    if (!candidateMap.has(row.id)) {
      candidateMap.set(row.id, row);
    }
  }

  const candidates = Array.from(candidateMap.values());
  candidates.sort((a, b) => {
    if (b.is_official !== a.is_official) {
      return b.is_official - a.is_official;
    }
    if (b.is_feedback_account !== a.is_feedback_account) {
      return b.is_feedback_account - a.is_feedback_account;
    }
    if (a.created_at < b.created_at) return -1;
    if (a.created_at > b.created_at) return 1;
    return 0;
  });
  return candidates;
}

export function resolveMentionTokensFromCandidates(
  tokens: string[],
  sortedCandidates: MentionUserLookupRow[],
): ResolvedMention[] {
  if (tokens.length === 0 || sortedCandidates.length === 0) return [];

  const resolved: ResolvedMention[] = [];
  const seenUserIds = new Set<string>();

  for (const token of tokens) {
    const lower = token.toLowerCase();
    const exactMatch = sortedCandidates.find(
      (c) =>
        c.nickname === token ||
        (c.official_handle && c.official_handle === token) ||
        (c.official_badge && c.official_badge === token),
    );
    const ciMatch =
      exactMatch ??
      sortedCandidates.find(
        (c) =>
          c.nickname.toLowerCase() === lower ||
          (c.official_handle && c.official_handle.toLowerCase() === lower) ||
          (c.official_badge && c.official_badge.toLowerCase() === lower) ||
          (OFFICIAL_ALIAS_SET.has(lower) && c.id === OFFICIAL_FEEDBACK_USER_ID),
      );

    if (!ciMatch || seenUserIds.has(ciMatch.id)) continue;
    seenUserIds.add(ciMatch.id);

    const isOfficial = Boolean(ciMatch.is_official);
    const isFeedbackAccount = Boolean(ciMatch.is_feedback_account);
    resolved.push({
      userId: ciMatch.id,
      nickname: ciMatch.nickname,
      matchedText: token,
      isOfficial,
      ...(isOfficial
        ? {
            isFeedbackAccount,
            officialBadge: ciMatch.official_badge || '官方',
          }
        : {}),
    });
  }

  return resolved;
}

/**
 * Resolve extracted @mention tokens against existing users and official account handles.
 * Unknown tokens are safely ignored.
 */
export async function resolveMentionedUsers(
  db: D1Database,
  tokens: string[],
): Promise<ResolvedMention[]> {
  if (tokens.length === 0) return [];

  const statements = buildResolveMentionCandidateStatements(db, tokens);
  const batchResults = await db.batch<MentionUserLookupRow>(statements);
  const allRows: MentionUserLookupRow[] = [];
  for (const res of batchResults) {
    for (const row of res.results ?? []) {
      allRows.push(row);
    }
  }

  const candidates = sortMentionCandidates(allRows);
  return resolveMentionTokensFromCandidates(tokens, candidates);
}

export interface PostMentionRow {
  post_id: string;
  mentioned_user_id: string;
  matched_text: string;
  nickname: string;
  is_official: number;
  is_feedback_account: number;
  official_badge: string;
}

export function buildMentionsStatementsForPostIds(
  db: D1Database,
  postIds: string[],
): D1PreparedStatement[] {
  const uniqueIds = Array.from(new Set(postIds));
  if (uniqueIds.length === 0) return [];

  const statements: D1PreparedStatement[] = [];
  for (let i = 0; i < uniqueIds.length; i += D1_IN_CLAUSE_CHUNK_SIZE) {
    const chunk = uniqueIds.slice(i, i + D1_IN_CLAUSE_CHUNK_SIZE);
    const whereClause =
      chunk.length === 1
        ? 'pm.post_id = ?'
        : `pm.post_id IN (${chunk.map(() => '?').join(', ')})`;

    statements.push(
      db
        .prepare(
          `SELECT pm.post_id, pm.mentioned_user_id, pm.matched_text,
                  u.nickname,
                  CASE WHEN oa.user_id IS NOT NULL THEN 1 ELSE 0 END AS is_official,
                  COALESCE(oa.is_feedback_account, 0) AS is_feedback_account,
                  COALESCE(oa.badge_label, '') AS official_badge
           FROM post_mentions pm
           JOIN users u ON u.id = pm.mentioned_user_id
           LEFT JOIN official_accounts oa ON oa.user_id = u.id
           WHERE ${whereClause}
           ORDER BY is_official DESC, pm.created_at ASC`,
        )
        .bind(...chunk),
    );
  }

  return statements;
}

export function mapMentionRows(
  rows: PostMentionRow[],
): Map<string, ResolvedMention[]> {
  const result = new Map<string, ResolvedMention[]>();
  for (const row of rows) {
    const isOfficial = Boolean(row.is_official);
    const list = result.get(row.post_id) ?? [];
    list.push({
      userId: row.mentioned_user_id,
      nickname: row.nickname,
      matchedText: row.matched_text || row.nickname,
      isOfficial,
      ...(isOfficial
        ? {
            isFeedbackAccount: Boolean(row.is_feedback_account),
            officialBadge: row.official_badge || '官方',
          }
        : {}),
    });
    result.set(row.post_id, list);
  }
  return result;
}

export type CommentMentionTargetType = 'comment' | 'reply';

export interface CommentMentionRow {
  target_type: CommentMentionTargetType;
  target_id: string;
  mentioned_user_id: string;
  matched_text: string;
  nickname: string;
  is_official: number;
  is_feedback_account: number;
  official_badge: string;
}

export function buildInsertCommentMentionsStatements(
  db: D1Database,
  targetType: CommentMentionTargetType,
  targetId: string,
  postId: string,
  mentions: ResolvedMention[],
  createdAt: string,
): D1PreparedStatement[] {
  return mentions.map((m) =>
    db
      .prepare(
        `INSERT OR IGNORE INTO comment_mentions
           (target_type, target_id, post_id, mentioned_user_id, matched_text, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
      )
      .bind(targetType, targetId, postId, m.userId, m.matchedText, createdAt),
  );
}

const D1_COMMENT_MENTIONS_CHUNK_SIZE = 20;

/**
 * Build chunked queries for comment & reply mentions scoped strictly to the given top-level comment IDs.
 * Splits into two indexed queries per chunk (top-level comments via idx_comment_mentions_target,
 * and replies driven from comment_replies via idx_comment_replies_comment_created_id)
 * so bound parameters per statement stay <= 21 (well under D1's 100-param limit).
 */
export function buildCommentMentionsStatementsForCommentIds(
  db: D1Database,
  postId: string,
  commentIds: string[],
): D1PreparedStatement[] {
  const uniqueIds = Array.from(new Set(commentIds));
  if (uniqueIds.length === 0) return [];

  const statements: D1PreparedStatement[] = [];
  for (let i = 0; i < uniqueIds.length; i += D1_COMMENT_MENTIONS_CHUNK_SIZE) {
    const chunk = uniqueIds.slice(i, i + D1_COMMENT_MENTIONS_CHUNK_SIZE);
    const placeholders = chunk.map(() => '?').join(', ');
    const commentClause =
      chunk.length === 1
        ? 'cm.target_id = ?'
        : `cm.target_id IN (${placeholders})`;
    const replyClause =
      chunk.length === 1
        ? 'r.comment_id = ?'
        : `r.comment_id IN (${placeholders})`;

    statements.push(
      db
        .prepare(
          `SELECT cm.target_type, cm.target_id, cm.mentioned_user_id, cm.matched_text,
                  u.nickname,
                  CASE WHEN oa.user_id IS NOT NULL THEN 1 ELSE 0 END AS is_official,
                  COALESCE(oa.is_feedback_account, 0) AS is_feedback_account,
                  COALESCE(oa.badge_label, '') AS official_badge
           FROM comment_mentions cm
           JOIN users u ON u.id = cm.mentioned_user_id
           LEFT JOIN official_accounts oa ON oa.user_id = u.id
           WHERE cm.target_type = 'comment'
             AND ${commentClause}
             AND cm.post_id = ?
           ORDER BY is_official DESC, cm.created_at ASC`,
        )
        .bind(...chunk, postId),
      db
        .prepare(
          `SELECT cm.target_type, cm.target_id, cm.mentioned_user_id, cm.matched_text,
                  u.nickname,
                  CASE WHEN oa.user_id IS NOT NULL THEN 1 ELSE 0 END AS is_official,
                  COALESCE(oa.is_feedback_account, 0) AS is_feedback_account,
                  COALESCE(oa.badge_label, '') AS official_badge
           FROM comment_replies r
           CROSS JOIN comment_mentions cm
             ON cm.target_type = 'reply'
            AND cm.target_id = r.id
           JOIN users u ON u.id = cm.mentioned_user_id
           LEFT JOIN official_accounts oa ON oa.user_id = u.id
           WHERE ${replyClause}
             AND cm.post_id = ?
           ORDER BY is_official DESC, cm.created_at ASC`,
        )
        .bind(...chunk, postId),
    );
  }

  return statements;
}

export function mapCommentMentionRows(rows: CommentMentionRow[]): {
  commentMentions: Map<string, ResolvedMention[]>;
  replyMentions: Map<string, ResolvedMention[]>;
} {
  const commentMentions = new Map<string, ResolvedMention[]>();
  const replyMentions = new Map<string, ResolvedMention[]>();

  for (const row of rows) {
    const isOfficial = Boolean(row.is_official);
    const mention: ResolvedMention = {
      userId: row.mentioned_user_id,
      nickname: row.nickname,
      matchedText: row.matched_text || row.nickname,
      isOfficial,
      ...(isOfficial
        ? {
            isFeedbackAccount: Boolean(row.is_feedback_account),
            officialBadge: row.official_badge || '官方',
          }
        : {}),
    };
    const targetMap =
      row.target_type === 'reply' ? replyMentions : commentMentions;
    const list = targetMap.get(row.target_id) ?? [];
    list.push(mention);
    targetMap.set(row.target_id, list);
  }

  return { commentMentions, replyMentions };
}
