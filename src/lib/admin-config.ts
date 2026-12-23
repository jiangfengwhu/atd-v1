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

export async function ensureAdminConfig(
  db: D1Database,
): Promise<AdminConfigRow> {
  const existing = await db
    .prepare('SELECT * FROM admin_config WHERE id = 1')
    .first<AdminConfigRow>();
  if (existing) {
    setCachedSiteName(existing.site_name);
    return existing;
  }

  const defaultHash = await hashPasswordPBKDF2('admin');
  const now = new Date().toISOString();
  await db
    .prepare(
      `INSERT OR IGNORE INTO admin_config
       (id, password_hash, is_default_password, resend_api_key, resend_from_email, site_name, failed_attempts, locked_until, updated_at)
       VALUES (1, ?, 1, '', 'onboarding@resend.dev', 'dev社区', 0, NULL, ?)`,
    )
    .bind(defaultHash, now)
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
