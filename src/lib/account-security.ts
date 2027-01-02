import type {
  D1Database,
  D1PreparedStatement,
} from '@cloudflare/workers-types';
import { constantTimeEqual, sha256Hex } from './crypto';

export type SessionClientType = 'desktop' | 'mobile' | 'tablet' | 'web';

export type LoginAuthMethod = 'email_otp' | 'totp' | 'recovery_code';

export type LoginHistoryStatus =
  'active' | 'logged_out' | 'revoked' | 'expired';

export type LoginAlertEmailStatus =
  | 'not_needed'
  | 'skipped_disabled'
  | 'skipped_unconfigured'
  | 'pending'
  | 'sent'
  | 'failed';

export type OtpPurpose =
  'login' | 'change_email_current' | 'change_email_new' | 'delete_account';

export const OTP_TTL_MS = 10 * 60 * 1000;
export const OTP_COOLDOWN_MS = 60 * 1000;
export const OTP_MAX_ATTEMPTS = 5;
export const SESSION_ACTIVITY_TOUCH_INTERVAL_MS = 5 * 60 * 1000;
export const LOGIN_HISTORY_RETENTION_DAYS = 90;
export const LOGIN_HISTORY_RETENTION_MS =
  LOGIN_HISTORY_RETENTION_DAYS * 24 * 60 * 60 * 1000;
export const LOGIN_HISTORY_MAX_ENTRIES_PER_USER = 200;
export const LOGIN_HISTORY_LIST_LIMIT = 30;
export const NEW_DEVICE_ALERT_EMAIL_TIMEOUT_MS = 8000;
export const UNACKNOWLEDGED_NEW_DEVICE_ALERT_WINDOW_DAYS = 30;
export const UNACKNOWLEDGED_NEW_DEVICE_ALERT_WINDOW_MS =
  UNACKNOWLEDGED_NEW_DEVICE_ALERT_WINDOW_DAYS * 24 * 60 * 60 * 1000;

export interface ParsedSessionDeviceMeta {
  deviceLabel: string;
  clientType: SessionClientType;
}

/**
 * Parse a User-Agent header into a privacy-minimized device/browser summary.
 * Never returns raw IP addresses or full User-Agent strings.
 */
export function parseSessionDeviceMeta(
  userAgent: string | null | undefined,
): ParsedSessionDeviceMeta {
  const ua = (userAgent ?? '').trim();
  if (!ua) {
    return { deviceLabel: '未知设备', clientType: 'web' };
  }

  let browser = '浏览器';
  if (/MicroMessenger\//i.test(ua)) {
    browser = '微信内置浏览器';
  } else if (/EdgA?\/|EdgiOS\//i.test(ua)) {
    browser = 'Edge';
  } else if (/OPR\/|Opera/i.test(ua)) {
    browser = 'Opera';
  } else if (/Firefox\/|FxiOS\//i.test(ua)) {
    browser = 'Firefox';
  } else if (/Chrome\/|CriOS\/|HeadlessChrome\//i.test(ua)) {
    browser = 'Chrome';
  } else if (/Safari\//i.test(ua) && !/Chrome|CriOS|Chromium/i.test(ua)) {
    browser = 'Safari';
  }

  let os = '未知系统';
  let clientType: SessionClientType = 'web';

  if (/iPad/i.test(ua)) {
    os = 'iPadOS';
    clientType = 'tablet';
  } else if (/iPhone|iPod/i.test(ua)) {
    os = 'iOS';
    clientType = 'mobile';
  } else if (/Android/i.test(ua)) {
    os = 'Android';
    clientType = /Mobile/i.test(ua) ? 'mobile' : 'tablet';
  } else if (/Macintosh|Mac OS X/i.test(ua)) {
    os = 'macOS';
    clientType = 'desktop';
  } else if (/Windows/i.test(ua)) {
    os = 'Windows';
    clientType = 'desktop';
  } else if (/CrOS/i.test(ua)) {
    os = 'ChromeOS';
    clientType = 'desktop';
  } else if (/Linux/i.test(ua)) {
    os = 'Linux';
    clientType = 'desktop';
  }

  const deviceLabel = `${browser} · ${os}`.slice(0, 80);
  return { deviceLabel, clientType };
}

/**
 * Determine whether a session's last_active_at timestamp should be refreshed
 * using a 5-minute throttle interval to avoid excessive D1 writes.
 */
export function shouldTouchSessionActivity(
  lastActiveAt: string | null | undefined,
  nowMs: number = Date.now(),
): boolean {
  if (!lastActiveAt) return true;
  const parsed = new Date(lastActiveAt).getTime();
  if (!Number.isFinite(parsed)) return true;
  return nowMs - parsed >= SESSION_ACTIVITY_TOUCH_INTERVAL_MS;
}

/**
 * Hash an OTP code with purpose and optional user_id isolation.
 * Login OTPs preserve the historical `${email}:${code}` hash format while
 * queries still enforce `purpose = 'login'`.
 */
export async function hashEmailOtpCode(params: {
  purpose: OtpPurpose;
  email: string;
  code: string;
  userId?: string | null;
}): Promise<string> {
  const normalizedEmail = params.email.trim().toLowerCase();
  if (params.purpose === 'login') {
    return sha256Hex(`${normalizedEmail}:${params.code}`);
  }
  return sha256Hex(
    `${params.purpose}:${params.userId ?? ''}:${normalizedEmail}:${params.code}`,
  );
}

export interface VerifyScopedOtpResult {
  ok: boolean;
  otpId?: string;
  status?: 401 | 429;
  error?: string;
}

/**
 * Verify a scoped OTP without consuming it (or consume it atomically when
 * `consume` is true). Enforces purpose + user_id + email isolation, 10-minute
 * expiry, and max 5 failed attempts.
 */
export async function verifyScopedOtp(params: {
  db: D1Database;
  purpose: OtpPurpose;
  email: string;
  code: string;
  userId?: string | null;
  consume: boolean;
}): Promise<VerifyScopedOtpResult> {
  const normalizedEmail = params.email.trim().toLowerCase();
  const isLogin = params.purpose === 'login';

  const otp = isLogin
    ? await params.db
        .prepare(
          `SELECT id, code_hash, attempts, expires_at
           FROM email_otps
           WHERE email = ? AND purpose = 'login' AND consumed = 0
           ORDER BY created_at DESC
           LIMIT 1`,
        )
        .bind(normalizedEmail)
        .first<{
          id: string;
          code_hash: string;
          attempts: number;
          expires_at: string;
        }>()
    : await params.db
        .prepare(
          `SELECT id, code_hash, attempts, expires_at
           FROM email_otps
           WHERE email = ? AND purpose = ? AND user_id = ? AND consumed = 0
           ORDER BY created_at DESC
           LIMIT 1`,
        )
        .bind(normalizedEmail, params.purpose, params.userId ?? '')
        .first<{
          id: string;
          code_hash: string;
          attempts: number;
          expires_at: string;
        }>();

  if (!otp) {
    return {
      ok: false,
      status: 401,
      error: '验证码无效或已失效，请重新获取',
    };
  }

  if (new Date(otp.expires_at).getTime() <= Date.now()) {
    await params.db
      .prepare('UPDATE email_otps SET consumed = 1 WHERE id = ?')
      .bind(otp.id)
      .run();
    return {
      ok: false,
      status: 401,
      error: '验证码已过期，请重新获取',
    };
  }

  if (otp.attempts >= OTP_MAX_ATTEMPTS) {
    await params.db
      .prepare('UPDATE email_otps SET consumed = 1 WHERE id = ?')
      .bind(otp.id)
      .run();
    return {
      ok: false,
      status: 429,
      error: '验证码错误次数过多，请重新获取',
    };
  }

  const expectedHash = await hashEmailOtpCode({
    purpose: params.purpose,
    email: normalizedEmail,
    code: params.code,
    userId: params.userId,
  });

  if (!constantTimeEqual(expectedHash, otp.code_hash)) {
    const attemptRes = await params.db
      .prepare(
        `UPDATE email_otps
         SET attempts = attempts + 1,
             consumed = CASE WHEN attempts + 1 >= ? THEN 1 ELSE consumed END
         WHERE id = ? AND consumed = 0 AND attempts < ?`,
      )
      .bind(OTP_MAX_ATTEMPTS, otp.id, OTP_MAX_ATTEMPTS)
      .run();
    if (!attemptRes.meta.changes || attemptRes.meta.changes === 0) {
      return {
        ok: false,
        status: 429,
        error: '验证码错误次数过多，请重新获取',
      };
    }
    return {
      ok: false,
      status: 401,
      error: '验证码错误，请核对后重试',
    };
  }

  if (params.consume) {
    const nowIso = new Date().toISOString();
    const consumeRes = await params.db
      .prepare(
        `UPDATE email_otps
         SET consumed = 1
         WHERE id = ? AND consumed = 0 AND attempts < ? AND expires_at > ?`,
      )
      .bind(otp.id, OTP_MAX_ATTEMPTS, nowIso)
      .run();
    if (!consumeRes.meta.changes || consumeRes.meta.changes < 1) {
      return {
        ok: false,
        status: 401,
        error: '验证码已被使用或已失效，请重新获取',
      };
    }

    // Defense-in-depth: mark any remaining unconsumed OTPs in the same scope as consumed
    if (isLogin) {
      await params.db
        .prepare(
          `UPDATE email_otps
           SET consumed = 1
           WHERE email = ? AND purpose = 'login' AND consumed = 0 AND id != ?`,
        )
        .bind(normalizedEmail, otp.id)
        .run();
    } else {
      await params.db
        .prepare(
          `UPDATE email_otps
           SET consumed = 1
           WHERE email = ? AND purpose = ? AND user_id = ? AND consumed = 0 AND id != ?`,
        )
        .bind(normalizedEmail, params.purpose, params.userId ?? '', otp.id)
        .run();
    }
  }

  return { ok: true, otpId: otp.id };
}

/**
 * Build atomic batch statements to permanently delete a user account and all
 * associated sessions, profile preferences, social graph records, and content.
 */
export function buildDeleteUserAccountStatements(
  db: D1Database,
  userId: string,
  email: string,
  nowIso: string,
): D1PreparedStatement[] {
  const normalizedEmail = email.trim().toLowerCase();

  return [
    // 1. Revoke all sessions, login history, OTPs, and 2FA factors/challenges
    db.prepare('DELETE FROM sessions WHERE user_id = ?').bind(userId),
    db.prepare('DELETE FROM user_login_history WHERE user_id = ?').bind(userId),
    db
      .prepare('DELETE FROM email_otps WHERE user_id = ? OR LOWER(email) = ?')
      .bind(userId, normalizedEmail),
    db
      .prepare('DELETE FROM auth_mfa_challenges WHERE user_id = ?')
      .bind(userId),
    db
      .prepare('DELETE FROM user_recovery_codes WHERE user_id = ?')
      .bind(userId),
    db.prepare('DELETE FROM user_totp_factors WHERE user_id = ?').bind(userId),

    // 2. Clean up follow counters before removing follow graph edges
    db
      .prepare(
        `UPDATE users
         SET followers_count = MAX(0, followers_count - 1)
         WHERE id IN (
           SELECT following_id FROM user_follows WHERE follower_id = ?
         )`,
      )
      .bind(userId),
    db
      .prepare(
        'DELETE FROM user_follows WHERE follower_id = ? OR following_id = ?',
      )
      .bind(userId, userId),
    db
      .prepare(
        'DELETE FROM follow_requests WHERE requester_id = ? OR target_id = ?',
      )
      .bind(userId, userId),
    db
      .prepare(
        'DELETE FROM user_endorsed_accounts WHERE user_id = ? OR target_user_id = ?',
      )
      .bind(userId, userId),

    // 3. Clean up safety, preferences, lists, and notifications
    db
      .prepare('DELETE FROM user_blocks WHERE blocker_id = ? OR blocked_id = ?')
      .bind(userId, userId),
    db
      .prepare('DELETE FROM user_mutes WHERE muter_id = ? OR muted_id = ?')
      .bind(userId, userId),
    db.prepare('DELETE FROM user_muted_words WHERE user_id = ?').bind(userId),
    db.prepare('DELETE FROM user_muted_threads WHERE user_id = ?').bind(userId),
    db
      .prepare('DELETE FROM user_notification_preferences WHERE user_id = ?')
      .bind(userId),
    db
      .prepare(
        `DELETE FROM user_list_members
         WHERE member_user_id = ?
            OR list_id IN (SELECT id FROM user_lists WHERE owner_id = ?)`,
      )
      .bind(userId, userId),
    db.prepare('DELETE FROM user_lists WHERE owner_id = ?').bind(userId),
    db
      .prepare(
        `DELETE FROM moderation_list_subscriptions
         WHERE subscriber_id = ?
            OR list_id IN (SELECT id FROM moderation_lists WHERE owner_id = ?)`,
      )
      .bind(userId, userId),
    db
      .prepare(
        `DELETE FROM moderation_list_members
         WHERE member_user_id = ?
            OR list_id IN (SELECT id FROM moderation_lists WHERE owner_id = ?)`,
      )
      .bind(userId, userId),
    db.prepare('DELETE FROM moderation_lists WHERE owner_id = ?').bind(userId),
    db.prepare('DELETE FROM user_export_logs WHERE user_id = ?').bind(userId),
    db
      .prepare(
        `DELETE FROM bookmark_collection_items
         WHERE user_id = ?
            OR collection_id IN (SELECT id FROM bookmark_collections WHERE owner_id = ?)
            OR post_id IN (SELECT id FROM posts WHERE author_id = ?)`,
      )
      .bind(userId, userId, userId),
    db
      .prepare('DELETE FROM bookmark_collections WHERE owner_id = ?')
      .bind(userId),
    db
      .prepare(
        'DELETE FROM notifications WHERE recipient_id = ? OR actor_id = ?',
      )
      .bind(userId, userId),

    // 4. Clean up direct messages, reactions, and shared post cards
    db
      .prepare(
        `DELETE FROM direct_message_reactions
         WHERE user_id = ?
            OR message_id IN (
              SELECT id FROM direct_messages WHERE sender_id = ? OR receiver_id = ?
            )`,
      )
      .bind(userId, userId, userId),
    db
      .prepare(
        `DELETE FROM direct_message_post_shares
         WHERE message_id IN (
           SELECT id FROM direct_messages WHERE sender_id = ? OR receiver_id = ?
         )
            OR post_id IN (SELECT id FROM posts WHERE author_id = ?)`,
      )
      .bind(userId, userId, userId),
    db
      .prepare(
        'DELETE FROM direct_messages WHERE sender_id = ? OR receiver_id = ?',
      )
      .bind(userId, userId),

    // 5. Clean up reports and mentions referencing this user
    db
      .prepare(
        'DELETE FROM content_reports WHERE reporter_id = ? OR target_author_id = ?',
      )
      .bind(userId, userId),
    db
      .prepare('DELETE FROM post_mentions WHERE mentioned_user_id = ?')
      .bind(userId),
    db
      .prepare('DELETE FROM comment_mentions WHERE mentioned_user_id = ?')
      .bind(userId),

    // 6. Clean up user's engagements (likes, bookmarks, reposts, poll votes) on other posts
    db
      .prepare(
        `UPDATE posts
         SET likes_count = MAX(0, likes_count - 1)
         WHERE id IN (SELECT post_id FROM post_likes WHERE user_id = ?)`,
      )
      .bind(userId),
    db.prepare('DELETE FROM post_likes WHERE user_id = ?').bind(userId),
    db
      .prepare(
        `UPDATE comments
         SET likes_count = MAX(0, likes_count - 1)
         WHERE id IN (SELECT comment_id FROM comment_likes WHERE user_id = ?)`,
      )
      .bind(userId),
    db.prepare('DELETE FROM comment_likes WHERE user_id = ?').bind(userId),
    db
      .prepare(
        `UPDATE comment_replies
         SET likes_count = MAX(0, likes_count - 1)
         WHERE id IN (SELECT reply_id FROM comment_reply_likes WHERE user_id = ?)`,
      )
      .bind(userId),
    db
      .prepare('DELETE FROM comment_reply_likes WHERE user_id = ?')
      .bind(userId),
    db.prepare('DELETE FROM post_bookmarks WHERE user_id = ?').bind(userId),
    db
      .prepare(
        `UPDATE post_metrics
         SET reposts_count = MAX(0, reposts_count - 1), updated_at = ?
         WHERE post_id IN (SELECT post_id FROM post_reposts WHERE user_id = ?)`,
      )
      .bind(nowIso, userId),
    db.prepare('DELETE FROM post_reposts WHERE user_id = ?').bind(userId),
    db
      .prepare(
        `UPDATE post_poll_options
         SET votes_count = MAX(0, votes_count - 1)
         WHERE id IN (SELECT option_id FROM post_poll_votes WHERE user_id = ?)`,
      )
      .bind(userId),
    db
      .prepare(
        `UPDATE post_polls
         SET votes_count = MAX(
               0,
               votes_count - (
                 SELECT COUNT(*) FROM post_poll_votes pv
                 WHERE pv.poll_id = post_polls.id AND pv.user_id = ?
               )
             ),
             voters_count = MAX(0, voters_count - 1)
         WHERE id IN (SELECT DISTINCT poll_id FROM post_poll_votes WHERE user_id = ?)`,
      )
      .bind(userId, userId),
    db.prepare('DELETE FROM post_poll_votes WHERE user_id = ?').bind(userId),

    // 7. Clean up comments & replies authored by this user on other posts
    db
      .prepare(
        `UPDATE posts
         SET comments_count = MAX(
           0,
           comments_count - (
             SELECT COUNT(*) FROM comment_replies cr
             WHERE cr.post_id = posts.id AND cr.author_id = ?
           )
         )
         WHERE id IN (SELECT DISTINCT post_id FROM comment_replies WHERE author_id = ?)`,
      )
      .bind(userId, userId),
    db
      .prepare(
        `DELETE FROM comment_reply_likes
         WHERE reply_id IN (SELECT id FROM comment_replies WHERE author_id = ?)`,
      )
      .bind(userId),
    db.prepare('DELETE FROM comment_replies WHERE author_id = ?').bind(userId),
    db
      .prepare(
        'UPDATE comment_replies SET reply_to_user_id = NULL WHERE reply_to_user_id = ?',
      )
      .bind(userId),
    db
      .prepare(
        `UPDATE posts
         SET comments_count = MAX(
           0,
           comments_count - (
             (SELECT COUNT(*) FROM comments cm WHERE cm.post_id = posts.id AND cm.author_id = ?) +
             (SELECT COUNT(*) FROM comment_replies cr
              JOIN comments cm ON cm.id = cr.comment_id
              WHERE cm.post_id = posts.id AND cm.author_id = ?)
           )
         )
         WHERE id IN (SELECT DISTINCT post_id FROM comments WHERE author_id = ?)`,
      )
      .bind(userId, userId, userId),
    db
      .prepare(
        `DELETE FROM comment_reply_likes
         WHERE reply_id IN (
           SELECT id FROM comment_replies
           WHERE comment_id IN (SELECT id FROM comments WHERE author_id = ?)
         )`,
      )
      .bind(userId),
    db
      .prepare(
        `DELETE FROM comment_replies
         WHERE comment_id IN (SELECT id FROM comments WHERE author_id = ?)`,
      )
      .bind(userId),
    db
      .prepare(
        `DELETE FROM comment_likes
         WHERE comment_id IN (SELECT id FROM comments WHERE author_id = ?)`,
      )
      .bind(userId),
    db
      .prepare(
        `DELETE FROM comment_mentions
         WHERE (target_type = 'comment' AND target_id IN (SELECT id FROM comments WHERE author_id = ?))
            OR (target_type = 'reply' AND target_id IN (SELECT id FROM comment_replies WHERE author_id = ?))`,
      )
      .bind(userId, userId),
    db
      .prepare(
        `DELETE FROM comment_ticket_events
         WHERE comment_id IN (SELECT id FROM comments WHERE author_id = ?)`,
      )
      .bind(userId),
    db.prepare('DELETE FROM comments WHERE author_id = ?').bind(userId),

    // 8. Clean up all posts authored by this user and their dependent rows
    db
      .prepare(
        `DELETE FROM post_poll_votes
         WHERE poll_id IN (
           SELECT id FROM post_polls WHERE post_id IN (SELECT id FROM posts WHERE author_id = ?)
         )`,
      )
      .bind(userId),
    db
      .prepare(
        `DELETE FROM post_poll_options
         WHERE poll_id IN (
           SELECT id FROM post_polls WHERE post_id IN (SELECT id FROM posts WHERE author_id = ?)
         )`,
      )
      .bind(userId),
    db
      .prepare(
        'DELETE FROM post_polls WHERE post_id IN (SELECT id FROM posts WHERE author_id = ?)',
      )
      .bind(userId),
    db
      .prepare(
        'DELETE FROM post_tags WHERE post_id IN (SELECT id FROM posts WHERE author_id = ?)',
      )
      .bind(userId),
    db.prepare('DELETE FROM user_tag_stats WHERE author_id = ?').bind(userId),
    db
      .prepare(
        'DELETE FROM notifications WHERE post_id IN (SELECT id FROM posts WHERE author_id = ?)',
      )
      .bind(userId),
    db
      .prepare(
        'DELETE FROM comment_ticket_events WHERE post_id IN (SELECT id FROM posts WHERE author_id = ?)',
      )
      .bind(userId),
    db
      .prepare(
        'DELETE FROM feedback_tickets WHERE post_id IN (SELECT id FROM posts WHERE author_id = ?)',
      )
      .bind(userId),
    db
      .prepare(
        'DELETE FROM comment_mentions WHERE post_id IN (SELECT id FROM posts WHERE author_id = ?)',
      )
      .bind(userId),
    db
      .prepare(
        'DELETE FROM post_edit_history WHERE post_id IN (SELECT id FROM posts WHERE author_id = ?)',
      )
      .bind(userId),
    db
      .prepare(
        'DELETE FROM post_mentions WHERE post_id IN (SELECT id FROM posts WHERE author_id = ?)',
      )
      .bind(userId),
    db
      .prepare(
        'DELETE FROM post_links WHERE post_id IN (SELECT id FROM posts WHERE author_id = ?)',
      )
      .bind(userId),
    db
      .prepare(
        'DELETE FROM post_bookmarks WHERE post_id IN (SELECT id FROM posts WHERE author_id = ?)',
      )
      .bind(userId),
    db
      .prepare(
        'DELETE FROM post_reposts WHERE post_id IN (SELECT id FROM posts WHERE author_id = ?)',
      )
      .bind(userId),
    db
      .prepare(
        `UPDATE post_metrics
         SET quotes_count = MAX(0, quotes_count - 1), updated_at = ?
         WHERE post_id IN (
           SELECT quoted_post_id FROM posts
           WHERE author_id = ? AND quoted_post_id IS NOT NULL
         )`,
      )
      .bind(nowIso, userId),
    db
      .prepare(
        'DELETE FROM post_metrics WHERE post_id IN (SELECT id FROM posts WHERE author_id = ?)',
      )
      .bind(userId),
    db
      .prepare(
        'DELETE FROM post_likes WHERE post_id IN (SELECT id FROM posts WHERE author_id = ?)',
      )
      .bind(userId),
    db
      .prepare(
        `DELETE FROM comment_reply_likes
         WHERE reply_id IN (
           SELECT id FROM comment_replies
           WHERE post_id IN (SELECT id FROM posts WHERE author_id = ?)
         )`,
      )
      .bind(userId),
    db
      .prepare(
        `DELETE FROM comment_likes
         WHERE comment_id IN (
           SELECT id FROM comments
           WHERE post_id IN (SELECT id FROM posts WHERE author_id = ?)
         )`,
      )
      .bind(userId),
    db
      .prepare(
        'DELETE FROM comment_replies WHERE post_id IN (SELECT id FROM posts WHERE author_id = ?)',
      )
      .bind(userId),
    db
      .prepare(
        'DELETE FROM comments WHERE post_id IN (SELECT id FROM posts WHERE author_id = ?)',
      )
      .bind(userId),
    db
      .prepare(
        `UPDATE trend_topics
         SET status = 'removed', post_id = NULL, updated_at = ?
         WHERE post_id IN (SELECT id FROM posts WHERE author_id = ?)`,
      )
      .bind(nowIso, userId),
    db
      .prepare(
        `DELETE FROM user_pinned_posts
         WHERE user_id = ?
            OR post_id IN (SELECT id FROM posts WHERE author_id = ?)`,
      )
      .bind(userId, userId),
    db
      .prepare(
        `UPDATE user_profiles
         SET pinned_post_id = NULL, updated_at = ?
         WHERE pinned_post_id IN (SELECT id FROM posts WHERE author_id = ?)`,
      )
      .bind(nowIso, userId),
    db.prepare('DELETE FROM posts WHERE author_id = ?').bind(userId),

    // 9. Clean up uploaded media, user profile, and user row
    db.prepare('DELETE FROM media_assets WHERE uploader_id = ?').bind(userId),
    db.prepare('DELETE FROM user_profiles WHERE user_id = ?').bind(userId),
    db.prepare('DELETE FROM users WHERE id = ?').bind(userId),
  ];
}

function escapeEmailHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function normalizeLoginAuthMethod(
  value: string | null | undefined,
): LoginAuthMethod {
  if (value === 'totp' || value === 'recovery_code') {
    return value;
  }
  return 'email_otp';
}

export function formatLoginAuthMethodLabel(method: LoginAuthMethod): string {
  switch (method) {
    case 'totp':
      return '双重验证（动态口令）';
    case 'recovery_code':
      return '双重验证（备用恢复码）';
    default:
      return '邮箱验证码';
  }
}

export function normalizeLoginAlertEmailStatus(
  value: string | null | undefined,
): LoginAlertEmailStatus {
  switch (value) {
    case 'skipped_disabled':
    case 'skipped_unconfigured':
    case 'pending':
    case 'sent':
    case 'failed':
      return value;
    default:
      return 'not_needed';
  }
}

/**
 * Compute the effective status of a login history record, taking session
 * expiration and live session existence into account without mutating active
 * session queries.
 */
export function resolveLoginHistoryEffectiveStatus(
  row: {
    status: string | null | undefined;
    expires_at: string;
    active_session_exists?: number | boolean | null;
    active_session_expires_at?: string | null;
  },
  nowMs: number = Date.now(),
): LoginHistoryStatus {
  if (row.status === 'logged_out') return 'logged_out';
  if (row.status === 'revoked') return 'revoked';
  if (row.status === 'expired') return 'expired';

  const expiresMs = new Date(row.expires_at).getTime();
  if (Number.isFinite(expiresMs) && expiresMs <= nowMs) {
    return 'expired';
  }

  if (row.active_session_exists !== undefined) {
    const exists = Boolean(row.active_session_exists);
    if (!exists) {
      return 'expired';
    }
    if (row.active_session_expires_at) {
      const sessionExpiresMs = new Date(
        row.active_session_expires_at,
      ).getTime();
      if (Number.isFinite(sessionExpiresMs) && sessionExpiresMs <= nowMs) {
        return 'expired';
      }
    }
  }

  return 'active';
}

function formatLoginAlertTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  try {
    return `${date.toLocaleString('zh-CN', {
      timeZone: 'Asia/Shanghai',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    })} (UTC+8)`;
  } catch {
    return iso;
  }
}

/**
 * Build privacy-minimized Chinese new-device login alert email copy.
 * Only includes desensitized device summary (browser · OS), auth method, and
 * login time — never raw IP addresses or full User-Agent strings.
 */
export function buildNewDeviceLoginAlertEmail(params: {
  siteName: string;
  nickname: string;
  deviceLabel: string;
  authMethod: LoginAuthMethod;
  loginAtIso: string;
  securityUrl: string;
}): { subject: string; html: string } {
  const siteName = params.siteName.trim() || 'dev社区';
  const nickname = params.nickname.trim() || '你';
  const deviceLabel = params.deviceLabel.trim() || '未知设备';
  const authMethodLabel = formatLoginAuthMethodLabel(params.authMethod);
  const formattedTime = formatLoginAlertTimestamp(params.loginAtIso);
  const subject = `${siteName} 新设备登录安全提醒：${deviceLabel}`;
  const html = `
    <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;max-width:520px;margin:0 auto;padding:32px 24px;background:#faf8f5;border-radius:16px;color:#18181b;">
      <h2 style="margin:0 0 12px;font-size:20px;">${escapeEmailHtml(siteName)} · 新设备登录提醒</h2>
      <p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:#3f3f46;">
        你好，${escapeEmailHtml(nickname)}：你的账号刚刚在一台近 90 天未登录过的新设备上完成了登录。
      </p>
      <div style="background:#ffffff;border:1px solid #e4e4e7;border-radius:12px;padding:16px 18px;margin:0 0 18px;">
        <p style="margin:0 0 8px;font-size:13px;color:#52525b;"><strong>设备摘要：</strong>${escapeEmailHtml(deviceLabel)}</p>
        <p style="margin:0 0 8px;font-size:13px;color:#52525b;"><strong>登录方式：</strong>${escapeEmailHtml(authMethodLabel)}</p>
        <p style="margin:0;font-size:13px;color:#52525b;"><strong>登录时间：</strong>${escapeEmailHtml(formattedTime)}</p>
      </div>
      <p style="margin:0 0 16px;font-size:13px;line-height:1.6;color:#52525b;">
        如果这是你本人的正常操作，可以忽略此邮件。如非本人登录，请立即前往账号安全中心的「活跃设备」下线异常设备，并建议开启双重验证（2FA）。
      </p>
      <p style="margin:0 0 18px;">
        <a href="${escapeEmailHtml(params.securityUrl)}" style="display:inline-block;padding:10px 18px;border-radius:999px;background:#18181b;color:#ffffff;text-decoration:none;font-size:13px;font-weight:600;">
          前往账号安全中心核查设备
        </a>
      </p>
      <p style="margin:0;font-size:12px;color:#a1a1aa;">
        为保护隐私，本邮件仅记录脱敏后的浏览器与系统摘要，不包含原始 IP 地址或完整 User-Agent。你也可以在账号安全中心随时关闭新设备登录邮件提醒。
      </p>
    </div>
  `;
  return { subject, html };
}

/**
 * Build privacy-minimized Chinese in-app notification preview for new-device
 * logins. Only includes desensitized device summary (browser · OS), auth
 * method, and login time — never raw IP addresses or full User-Agent strings.
 */
export function buildNewDeviceLoginNotificationPreview(params: {
  deviceLabel: string;
  authMethod: LoginAuthMethod;
  loginAtIso: string;
}): string {
  const deviceLabel = params.deviceLabel.trim() || '未知设备';
  const authMethodLabel = formatLoginAuthMethodLabel(params.authMethod);
  const formattedTime = formatLoginAlertTimestamp(params.loginAtIso);
  return `新设备「${deviceLabel}」通过${authMethodLabel}登录（${formattedTime}），如非本人请立即前往账号与安全中心核查下线。`;
}

/**
 * Send a new-device login alert email through Resend with timeout and full
 * fault isolation, persisting the delivery outcome back to `user_login_history`.
 */
export async function sendNewDeviceLoginAlertEmail(params: {
  db: D1Database;
  historyId: string;
  toEmail: string;
  resendApiKey: string;
  fromEmail: string;
  siteName: string;
  nickname: string;
  deviceLabel: string;
  authMethod: LoginAuthMethod;
  loginAtIso: string;
  securityUrl: string;
  timeoutMs?: number;
}): Promise<LoginAlertEmailStatus> {
  const apiKey = params.resendApiKey.trim();
  if (!apiKey) {
    await params.db
      .prepare(
        `UPDATE user_login_history
         SET alert_email_status = 'skipped_unconfigured'
         WHERE id = ?`,
      )
      .bind(params.historyId)
      .run()
      .catch(() => {});
    return 'skipped_unconfigured';
  }

  const { subject, html } = buildNewDeviceLoginAlertEmail({
    siteName: params.siteName,
    nickname: params.nickname,
    deviceLabel: params.deviceLabel,
    authMethod: params.authMethod,
    loginAtIso: params.loginAtIso,
    securityUrl: params.securityUrl,
  });

  const controller = new AbortController();
  const timeoutMs = params.timeoutMs ?? NEW_DEVICE_ALERT_EMAIL_TIMEOUT_MS;
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const resendRes = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: params.fromEmail,
        to: [params.toEmail],
        subject,
        html,
      }),
      signal: controller.signal,
    });

    if (!resendRes.ok) {
      await params.db
        .prepare(
          `UPDATE user_login_history
           SET alert_email_status = 'failed'
           WHERE id = ?`,
        )
        .bind(params.historyId)
        .run()
        .catch(() => {});
      return 'failed';
    }

    const sentAtIso = new Date().toISOString();
    await params.db
      .prepare(
        `UPDATE user_login_history
         SET alert_email_status = 'sent', alert_email_sent_at = ?
         WHERE id = ?`,
      )
      .bind(sentAtIso, params.historyId)
      .run()
      .catch(() => {});
    return 'sent';
  } catch {
    await params.db
      .prepare(
        `UPDATE user_login_history
         SET alert_email_status = 'failed'
         WHERE id = ?`,
      )
      .bind(params.historyId)
      .run()
      .catch(() => {});
    return 'failed';
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Bound D1 storage growth by pruning login history entries older than 90 days
 * and capping retained entries per user.
 */
export async function pruneUserLoginHistory(
  db: D1Database,
  userId: string,
  nowMs: number = Date.now(),
): Promise<void> {
  const cutoffIso = new Date(nowMs - LOGIN_HISTORY_RETENTION_MS).toISOString();
  await db.batch([
    db
      .prepare(
        `DELETE FROM user_login_history
         WHERE user_id = ? AND created_at < ?`,
      )
      .bind(userId, cutoffIso),
    db
      .prepare(
        `DELETE FROM user_login_history
         WHERE user_id = ?
           AND id NOT IN (
             SELECT id FROM user_login_history
             WHERE user_id = ?
             ORDER BY created_at DESC, id DESC
             LIMIT ?
           )`,
      )
      .bind(userId, userId, LOGIN_HISTORY_MAX_ENTRIES_PER_USER),
  ]);
}
