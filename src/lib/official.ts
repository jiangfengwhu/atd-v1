import type {
  D1Database,
  D1PreparedStatement,
  D1Result,
} from '@cloudflare/workers-types';
import { OFFICIAL_FEEDBACK_ALIASES } from '../../shared/mentions';

export { OFFICIAL_FEEDBACK_ALIASES };

export const OFFICIAL_FEEDBACK_USER_ID = 'official_feedback';
export const OFFICIAL_FEEDBACK_EMAIL = 'official_feedback@system.local';
export const OFFICIAL_FEEDBACK_NICKNAME = '官方反馈';
export const OFFICIAL_FEEDBACK_HANDLE = 'official_feedback';
export const OFFICIAL_FEEDBACK_BADGE = '官方';

export interface OfficialFeedbackAuthor {
  id: typeof OFFICIAL_FEEDBACK_USER_ID;
  nickname: typeof OFFICIAL_FEEDBACK_NICKNAME;
  avatarSeed: typeof OFFICIAL_FEEDBACK_HANDLE;
  avatarUrl: string;
  isOfficial: true;
  officialBadge: typeof OFFICIAL_FEEDBACK_BADGE;
}

export const OFFICIAL_FEEDBACK_AUTHOR: Readonly<OfficialFeedbackAuthor> =
  Object.freeze({
    id: OFFICIAL_FEEDBACK_USER_ID,
    nickname: OFFICIAL_FEEDBACK_NICKNAME,
    avatarSeed: OFFICIAL_FEEDBACK_HANDLE,
    avatarUrl: '',
    isOfficial: true,
    officialBadge: OFFICIAL_FEEDBACK_BADGE,
  });

export function getOfficialFeedbackAuthor(): OfficialFeedbackAuthor {
  return { ...OFFICIAL_FEEDBACK_AUTHOR };
}

export const OFFICIAL_TRENDS_USER_ID = 'official_trends';
export const OFFICIAL_TRENDS_EMAIL = 'official_trends@system.local';
export const OFFICIAL_TRENDS_NICKNAME = '热点观察';
export const OFFICIAL_TRENDS_HANDLE = 'official_trends';
export const OFFICIAL_TRENDS_BADGE = '官方';
export const OFFICIAL_TRENDS_AVATAR_URL = '/avatars/official-trends.svg';

export const OFFICIAL_TRENDS_ALIASES = [
  OFFICIAL_TRENDS_USER_ID.toLowerCase(),
  OFFICIAL_TRENDS_HANDLE.toLowerCase(),
  OFFICIAL_TRENDS_NICKNAME.toLowerCase(),
  '官方热点',
  '趋势观察',
];

const RESERVED_OFFICIAL_NAMES = new Set([
  ...OFFICIAL_FEEDBACK_ALIASES,
  ...OFFICIAL_TRENDS_ALIASES,
]);

const RESERVED_OFFICIAL_EMAILS = new Set([
  OFFICIAL_FEEDBACK_EMAIL,
  OFFICIAL_TRENDS_EMAIL,
]);

const RESERVED_OFFICIAL_USER_IDS = new Set([
  OFFICIAL_FEEDBACK_USER_ID,
  OFFICIAL_TRENDS_USER_ID,
]);

/**
 * Check if a requested nickname collides with a reserved official account identifier.
 */
export function isReservedOfficialNickname(nickname: string): boolean {
  const normalized = nickname.trim().toLowerCase();
  if (!normalized) return false;
  return RESERVED_OFFICIAL_NAMES.has(normalized);
}

/**
 * Check whether an email belongs to an official system account that must not log in via OTP.
 */
export async function isOfficialAccountEmail(
  db: D1Database,
  email: string,
): Promise<boolean> {
  const normalized = email.trim().toLowerCase();
  if (!normalized) return false;
  if (RESERVED_OFFICIAL_EMAILS.has(normalized)) return true;

  const row = await db
    .prepare(
      `SELECT 1 AS ok
       FROM users u
       JOIN official_accounts oa ON oa.user_id = u.id
       WHERE LOWER(u.email) = ?
       LIMIT 1`,
    )
    .bind(normalized)
    .first<{ ok: number }>();

  return Boolean(row?.ok);
}

export interface IsOfficialUserIdStatementPlan {
  statement: D1PreparedStatement | null;
  immediateResult: boolean | null;
}

/**
 * Builds the optional D1 prepared statement to check whether a user ID belongs to an
 * official system account, short-circuiting empty IDs and reserved official user IDs.
 */
export function buildIsOfficialUserIdStatement(
  db: D1Database,
  userId: string,
): IsOfficialUserIdStatementPlan {
  if (!userId) {
    return { statement: null, immediateResult: false };
  }
  if (isReservedOfficialUserId(userId)) {
    return { statement: null, immediateResult: true };
  }
  return {
    statement: db
      .prepare(
        'SELECT 1 AS ok FROM official_accounts WHERE user_id = ? LIMIT 1',
      )
      .bind(userId),
    immediateResult: null,
  };
}

/**
 * Resolves the D1 batch result corresponding to an IsOfficialUserIdStatementPlan.
 */
export function resolveIsOfficialUserIdResult(
  plan: IsOfficialUserIdStatementPlan,
  result?: D1Result,
): boolean {
  if (plan.immediateResult !== null) {
    return plan.immediateResult;
  }
  const row = result?.results?.[0] as { ok: number } | undefined;
  return Boolean(row?.ok);
}

/**
 * Check whether a user ID is one of the built-in reserved official account IDs.
 */
export function isReservedOfficialUserId(userId: string): boolean {
  if (!userId) return false;
  return RESERVED_OFFICIAL_USER_IDS.has(userId);
}

/**
 * Check whether a user ID belongs to an official system account.
 */
export async function isOfficialUserId(
  db: D1Database,
  userId: string,
): Promise<boolean> {
  const plan = buildIsOfficialUserIdStatement(db, userId);
  if (plan.immediateResult !== null || !plan.statement) {
    return Boolean(plan.immediateResult);
  }
  const row = await plan.statement.first<{ ok: number }>();
  return Boolean(row?.ok);
}
