import type {
  D1Database,
  D1PreparedStatement,
} from '@cloudflare/workers-types';
import type { Bindings } from '../types';
import {
  constantTimeEqual,
  decryptAes256Gcm,
  generateRecoveryCodes,
  hashRecoveryCode,
  normalizeRecoveryCode,
  RECOVERY_CODE_COUNT,
  randomTokenHex,
  sha256Hex,
  verifyTotpCode,
} from './crypto';

export const MFA_CHALLENGE_TTL_MS = 5 * 60 * 1000;
export const MFA_CHALLENGE_MAX_ATTEMPTS = 5;
export const TOTP_FACTOR_MAX_FAILED_ATTEMPTS = 5;
export const TOTP_FACTOR_LOCKOUT_MS = 5 * 60 * 1000;

const LOCAL_DEV_ONLY_TOTP_KEY = 'atd-v1-local-dev-only-totp-aes256-key';
const MIN_TOTP_ENCRYPTION_KEY_LENGTH = 16;

export interface UserTotpFactorRow {
  user_id: string;
  secret_ciphertext: string;
  secret_iv: string;
  enabled: number;
  enabled_at: string | null;
  last_used_step: number | null;
  failed_attempts: number;
  locked_until: string | null;
  created_at: string;
  updated_at: string;
}

export interface UserTwoFactorStatus {
  enabled: boolean;
  enabledAt: string | null;
  recoveryCodesRemaining: number;
}

export function resolveTotpEncryptionKey(
  env: Pick<Bindings, 'TOTP_ENCRYPTION_KEY' | 'ALLOW_DEV_OTP_FALLBACK'>,
  requestUrl: string,
): { ok: true; key: string } | { ok: false; error: string } {
  const configured = (env.TOTP_ENCRYPTION_KEY ?? '').trim();
  if (configured) {
    if (configured.length < MIN_TOTP_ENCRYPTION_KEY_LENGTH) {
      return {
        ok: false,
        error:
          '站点 TOTP_ENCRYPTION_KEY 长度不足（至少 16 位），暂不可使用双因素认证，请联系管理员',
      };
    }
    return { ok: true, key: configured };
  }

  let hostname = '';
  try {
    hostname = new URL(requestUrl).hostname.toLowerCase();
  } catch {
    hostname = '';
  }

  const allowLocalFallback =
    hostname === 'localhost' ||
    hostname === '127.0.0.1' ||
    hostname === '::1' ||
    env.ALLOW_DEV_OTP_FALLBACK === 'true';

  if (allowLocalFallback) {
    return { ok: true, key: LOCAL_DEV_ONLY_TOTP_KEY };
  }

  return {
    ok: false,
    error:
      '站点尚未配置双因素认证加密密钥（TOTP_ENCRYPTION_KEY），暂不可开启双因素认证，请联系管理员',
  };
}

export async function getUserTotpFactor(
  db: D1Database,
  userId: string,
): Promise<UserTotpFactorRow | null> {
  return db
    .prepare(
      `SELECT user_id, secret_ciphertext, secret_iv, enabled, enabled_at,
              last_used_step, failed_attempts, locked_until, created_at, updated_at
       FROM user_totp_factors
       WHERE user_id = ?
       LIMIT 1`,
    )
    .bind(userId)
    .first<UserTotpFactorRow>();
}

export async function countUnusedRecoveryCodes(
  db: D1Database,
  userId: string,
): Promise<number> {
  const row = await db
    .prepare(
      `SELECT COUNT(*) AS cnt
       FROM user_recovery_codes
       WHERE user_id = ? AND used_at IS NULL`,
    )
    .bind(userId)
    .first<{ cnt: number }>();
  return Number(row?.cnt ?? 0);
}

export async function getUserTwoFactorStatus(
  db: D1Database,
  userId: string,
): Promise<UserTwoFactorStatus> {
  const factor = await getUserTotpFactor(db, userId);
  if (!factor || Number(factor.enabled) !== 1) {
    return {
      enabled: false,
      enabledAt: null,
      recoveryCodesRemaining: 0,
    };
  }
  const recoveryCodesRemaining = await countUnusedRecoveryCodes(db, userId);
  return {
    enabled: true,
    enabledAt: factor.enabled_at ?? null,
    recoveryCodesRemaining,
  };
}

export async function buildReplaceRecoveryCodesStatements(
  db: D1Database,
  userId: string,
  nowIso: string,
  count: number = RECOVERY_CODE_COUNT,
): Promise<{ plaintextCodes: string[]; statements: D1PreparedStatement[] }> {
  const plaintextCodes = generateRecoveryCodes(count);
  const statements: D1PreparedStatement[] = [
    db
      .prepare('DELETE FROM user_recovery_codes WHERE user_id = ?')
      .bind(userId),
  ];

  for (const code of plaintextCodes) {
    const salt = randomTokenHex(16);
    const hash = await hashRecoveryCode(code, salt);
    statements.push(
      db
        .prepare(
          `INSERT INTO user_recovery_codes (id, user_id, code_salt, code_hash, used_at, created_at)
           VALUES (?, ?, ?, ?, NULL, ?)`,
        )
        .bind(crypto.randomUUID(), userId, salt, hash, nowIso),
    );
  }

  return { plaintextCodes, statements };
}

export async function createLoginMfaChallenge(params: {
  db: D1Database;
  userId: string;
  reactivated: boolean;
  nowMs?: number;
}): Promise<{ challengeToken: string; expiresInSeconds: number }> {
  const nowMs = params.nowMs ?? Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const expiresAtIso = new Date(nowMs + MFA_CHALLENGE_TTL_MS).toISOString();
  const challengeToken = randomTokenHex(32);
  const tokenHash = await sha256Hex(challengeToken);

  await params.db.batch([
    params.db
      .prepare(
        `UPDATE auth_mfa_challenges
         SET consumed = 1
         WHERE user_id = ? AND consumed = 0`,
      )
      .bind(params.userId),
    params.db
      .prepare(
        `INSERT INTO auth_mfa_challenges (id, user_id, token_hash, attempts, consumed, reactivated, expires_at, created_at)
         VALUES (?, ?, ?, 0, 0, ?, ?, ?)`,
      )
      .bind(
        crypto.randomUUID(),
        params.userId,
        tokenHash,
        params.reactivated ? 1 : 0,
        expiresAtIso,
        nowIso,
      ),
  ]);

  return {
    challengeToken,
    expiresInSeconds: Math.floor(MFA_CHALLENGE_TTL_MS / 1000),
  };
}

export interface VerifyFactorResult {
  ok: boolean;
  status?: 400 | 401 | 429 | 500;
  error?: string;
  method?: 'totp' | 'recovery_code';
  matchedStep?: number;
  recoveryCodesRemaining?: number;
}

export function isFactorLocked(
  factor: Pick<UserTotpFactorRow, 'locked_until'>,
  nowMs: number = Date.now(),
): boolean {
  if (!factor.locked_until) return false;
  const lockedMs = new Date(factor.locked_until).getTime();
  return Number.isFinite(lockedMs) && lockedMs > nowMs;
}

export async function recordFactorFailedAttempt(
  db: D1Database,
  userId: string,
  currentFailedAttempts: number,
  nowMs: number = Date.now(),
): Promise<{ locked: boolean }> {
  const nextAttempts = Math.max(0, Number(currentFailedAttempts ?? 0)) + 1;
  const locked = nextAttempts >= TOTP_FACTOR_MAX_FAILED_ATTEMPTS;
  const lockedUntil = locked
    ? new Date(nowMs + TOTP_FACTOR_LOCKOUT_MS).toISOString()
    : null;
  const nowIso = new Date(nowMs).toISOString();

  await db
    .prepare(
      `UPDATE user_totp_factors
       SET failed_attempts = ?,
           locked_until = ?,
           updated_at = ?
       WHERE user_id = ?`,
    )
    .bind(nextAttempts, lockedUntil, nowIso, userId)
    .run();

  return { locked };
}

export async function verifyUserSecondFactor(params: {
  db: D1Database;
  userId: string;
  encryptionKey: string;
  totpCode?: string;
  recoveryCode?: string;
  allowRecoveryCode?: boolean;
  trackFactorAttempts?: boolean;
  nowMs?: number;
}): Promise<VerifyFactorResult> {
  const nowMs = params.nowMs ?? Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const factor = await getUserTotpFactor(params.db, params.userId);
  if (!factor || Number(factor.enabled) !== 1) {
    return {
      ok: false,
      status: 400,
      error: '当前账号尚未开启双因素认证',
    };
  }

  const trackAttempts = params.trackFactorAttempts !== false;
  if (trackAttempts && isFactorLocked(factor, nowMs)) {
    return {
      ok: false,
      status: 429,
      error: '双因素验证失败次数过多，请 5 分钟后再试',
    };
  }

  const rawTotp = (params.totpCode ?? '').trim();
  const rawRecovery = (params.recoveryCode ?? '').trim();
  const allowRecovery = params.allowRecoveryCode !== false;

  if (!rawTotp && !rawRecovery) {
    return {
      ok: false,
      status: 400,
      error: allowRecovery
        ? '请输入 6 位动态口令或一次性备用恢复码'
        : '请输入验证器生成的 6 位动态口令',
    };
  }

  if (rawRecovery) {
    if (!allowRecovery) {
      return {
        ok: false,
        status: 400,
        error: '该操作仅支持使用验证器 6 位动态口令确认',
      };
    }

    const normalized = normalizeRecoveryCode(rawRecovery);
    if (!/^[A-Z0-9]{8}$/.test(normalized)) {
      if (trackAttempts) {
        const { locked } = await recordFactorFailedAttempt(
          params.db,
          params.userId,
          factor.failed_attempts,
          nowMs,
        );
        if (locked) {
          return {
            ok: false,
            status: 429,
            error: '双因素验证失败次数过多，请 5 分钟后再试',
          };
        }
      }
      return {
        ok: false,
        status: 401,
        error: '备用恢复码格式无效或已被使用',
      };
    }

    const rows = await params.db
      .prepare(
        `SELECT id, code_salt, code_hash
         FROM user_recovery_codes
         WHERE user_id = ? AND used_at IS NULL`,
      )
      .bind(params.userId)
      .all<{ id: string; code_salt: string; code_hash: string }>();

    let matchedRowId: string | null = null;
    for (const row of rows.results ?? []) {
      const candidateHash = await hashRecoveryCode(normalized, row.code_salt);
      if (constantTimeEqual(candidateHash, row.code_hash)) {
        matchedRowId = row.id;
        break;
      }
    }

    if (!matchedRowId) {
      if (trackAttempts) {
        const { locked } = await recordFactorFailedAttempt(
          params.db,
          params.userId,
          factor.failed_attempts,
          nowMs,
        );
        if (locked) {
          return {
            ok: false,
            status: 429,
            error: '双因素验证失败次数过多，请 5 分钟后再试',
          };
        }
      }
      return {
        ok: false,
        status: 401,
        error: '备用恢复码无效或已被使用',
      };
    }

    const consumeRes = await params.db
      .prepare(
        `UPDATE user_recovery_codes
         SET used_at = ?
         WHERE id = ? AND user_id = ? AND used_at IS NULL`,
      )
      .bind(nowIso, matchedRowId, params.userId)
      .run();

    if (!consumeRes.meta.changes || consumeRes.meta.changes < 1) {
      return {
        ok: false,
        status: 401,
        error: '备用恢复码已被使用，请更换其他恢复码',
      };
    }

    await params.db
      .prepare(
        `UPDATE user_totp_factors
         SET failed_attempts = 0, locked_until = NULL, updated_at = ?
         WHERE user_id = ?`,
      )
      .bind(nowIso, params.userId)
      .run();

    const recoveryCodesRemaining = await countUnusedRecoveryCodes(
      params.db,
      params.userId,
    );

    return {
      ok: true,
      method: 'recovery_code',
      recoveryCodesRemaining,
    };
  }

  // Verify 6-digit TOTP code
  if (!/^\d{6}$/.test(rawTotp)) {
    return {
      ok: false,
      status: 400,
      error: '请输入 6 位数字动态口令',
    };
  }

  let secretBase32: string;
  try {
    secretBase32 = await decryptAes256Gcm(
      factor.secret_ciphertext,
      factor.secret_iv,
      params.encryptionKey,
    );
  } catch {
    return {
      ok: false,
      status: 500,
      error: '无法解密双因素认证密钥，请联系站点管理员检查加密配置',
    };
  }

  const verifyResult = await verifyTotpCode(secretBase32, rawTotp, {
    timestampMs: nowMs,
    lastUsedStep:
      factor.last_used_step === null || factor.last_used_step === undefined
        ? null
        : Number(factor.last_used_step),
  });

  if (!verifyResult.valid || verifyResult.matchedStep === undefined) {
    if (verifyResult.replayed) {
      return {
        ok: false,
        status: 401,
        error: '该动态口令已使用，请等待下一组 6 位动态口令刷新后重试',
      };
    }
    if (trackAttempts) {
      const { locked } = await recordFactorFailedAttempt(
        params.db,
        params.userId,
        factor.failed_attempts,
        nowMs,
      );
      if (locked) {
        return {
          ok: false,
          status: 429,
          error: '双因素验证失败次数过多，请 5 分钟后再试',
        };
      }
    }
    return {
      ok: false,
      status: 401,
      error: '动态口令错误或已过期，请核对验证器时间后重试',
    };
  }

  // Atomically update last_used_step to prevent concurrent replay in the same 30s window
  const updateRes = await params.db
    .prepare(
      `UPDATE user_totp_factors
       SET last_used_step = ?,
           failed_attempts = 0,
           locked_until = NULL,
           updated_at = ?
       WHERE user_id = ?
         AND enabled = 1
         AND (last_used_step IS NULL OR last_used_step < ?)`,
    )
    .bind(
      verifyResult.matchedStep,
      nowIso,
      params.userId,
      verifyResult.matchedStep,
    )
    .run();

  if (!updateRes.meta.changes || updateRes.meta.changes < 1) {
    return {
      ok: false,
      status: 401,
      error: '该动态口令已使用，请等待下一组 6 位动态口令刷新后重试',
    };
  }

  return {
    ok: true,
    method: 'totp',
    matchedStep: verifyResult.matchedStep,
  };
}
