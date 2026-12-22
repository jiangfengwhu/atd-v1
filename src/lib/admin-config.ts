import type { D1Database } from '@cloudflare/workers-types';
import { hashPasswordPBKDF2 } from './crypto';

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

export async function ensureAdminConfig(
  db: D1Database,
  bootstrapPassword?: string
): Promise<AdminConfigRow> {
  const configuredSecret = typeof bootstrapPassword === 'string' ? bootstrapPassword.trim() : '';
  const existing = await db
    .prepare('SELECT * FROM admin_config WHERE id = 1')
    .first<AdminConfigRow>();
  if (existing) {
    if (!existing.password_hash.trim() && configuredSecret) {
      const bootstrappedHash = await hashPasswordPBKDF2(configuredSecret);
      const now = new Date().toISOString();
      await db
        .prepare(
          `UPDATE admin_config
           SET password_hash = ?, is_default_password = 0, updated_at = ?
           WHERE id = 1 AND password_hash = ''`
        )
        .bind(bootstrappedHash, now)
        .run();
      const updated = await db
        .prepare('SELECT * FROM admin_config WHERE id = 1')
        .first<AdminConfigRow>();
      if (updated) {
        return updated;
      }
    }
    return existing;
  }

  const initialHash = configuredSecret ? await hashPasswordPBKDF2(configuredSecret) : '';
  const now = new Date().toISOString();
  await db
    .prepare(
      `INSERT OR IGNORE INTO admin_config
       (id, password_hash, is_default_password, resend_api_key, resend_from_email, site_name, failed_attempts, locked_until, updated_at)
       VALUES (1, ?, 0, '', 'onboarding@resend.dev', 'dev社区', 0, NULL, ?)`
    )
    .bind(initialHash, now)
    .run();

  const row = await db
    .prepare('SELECT * FROM admin_config WHERE id = 1')
    .first<AdminConfigRow>();
  if (!row) {
    throw new Error('Failed to initialize admin_config');
  }
  return row;
}
