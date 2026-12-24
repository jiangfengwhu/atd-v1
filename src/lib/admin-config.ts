import type { D1Database } from '@cloudflare/workers-types';
import { hashPasswordPBKDF2 } from './crypto';
import { invalidatePublicApiCache } from './public-api-cache';

export interface AdminConfigRow {
  id: number;
  password_hash: string;
  is_default_password: number;
  resend_api_key: string;
  resend_from_email: string;
  site_name: string;
  failed_attempts: number;
  locked_until: string | null;
  updated_at: string;
}

const SITE_NAME_CACHE_TTL_MS = 60_000;

let cachedSiteName: { value: string; expiresAt: number } | null = null;

export function getCachedSiteName(nowMs = Date.now()): string | null {
  if (cachedSiteName && cachedSiteName.expiresAt > nowMs) {
    return cachedSiteName.value;
  }
  return null;
}

export function setCachedSiteName(siteName: string, nowMs = Date.now()): void {
  cachedSiteName = {
    value: siteName,
    expiresAt: nowMs + SITE_NAME_CACHE_TTL_MS,
  };
}

export function invalidateSiteNameCache(): void {
  cachedSiteName = null;
  invalidatePublicApiCache('posts:');
}

export const ADMIN_PASSWORD_MIN_LENGTH = 12;
export const ADMIN_PASSWORD_MAX_LENGTH = 128;

export function isValidAdminPassword(password: string): boolean {
  return (
    password !== 'admin' &&
    password.length >= ADMIN_PASSWORD_MIN_LENGTH &&
    password.length <= ADMIN_PASSWORD_MAX_LENGTH
  );
}

export async function ensureAdminConfig(
  db: D1Database,
  initialPassword?: string,
): Promise<AdminConfigRow> {
  const existing = await db
    .prepare('SELECT * FROM admin_config WHERE id = 1')
    .first<AdminConfigRow>();
  if (existing) {
    if (
      !existing.password_hash &&
      typeof initialPassword === 'string' &&
      isValidAdminPassword(initialPassword)
    ) {
      const configuredHash = await hashPasswordPBKDF2(initialPassword);
      const now = new Date().toISOString();
      await db
        .prepare(
          `UPDATE admin_config
           SET password_hash = ?, is_default_password = 0, updated_at = ?
           WHERE id = 1 AND password_hash = ''`,
        )
        .bind(configuredHash, now)
        .run();
      const updated = await db
        .prepare('SELECT * FROM admin_config WHERE id = 1')
        .first<AdminConfigRow>();
      if (updated) {
        setCachedSiteName(updated.site_name);
        return updated;
      }
    }
    setCachedSiteName(existing.site_name);
    return existing;
  }

  const hasValidInitialPassword =
    typeof initialPassword === 'string' &&
    isValidAdminPassword(initialPassword);
  const passwordHash = hasValidInitialPassword
    ? await hashPasswordPBKDF2(initialPassword)
    : '';
  const isDefaultPassword = hasValidInitialPassword ? 0 : 1;
  const now = new Date().toISOString();
  await db
    .prepare(
      `INSERT OR IGNORE INTO admin_config
       (id, password_hash, is_default_password, resend_api_key, resend_from_email, site_name, failed_attempts, locked_until, updated_at)
       VALUES (1, ?, ?, '', 'onboarding@resend.dev', 'dev社区', 0, NULL, ?)`,
    )
    .bind(passwordHash, isDefaultPassword, now)
    .run();

  const row = await db
    .prepare('SELECT * FROM admin_config WHERE id = 1')
    .first<AdminConfigRow>();
  if (!row) {
    throw new Error('Failed to initialize admin_config');
  }
  setCachedSiteName(row.site_name);
  return row;
}
