import type {
  D1Database,
  D1PreparedStatement,
} from '@cloudflare/workers-types';
import { constantTimeEqual, sha256Hex } from './crypto';

export type SessionClientType = 'desktop' | 'mobile' | 'tablet' | 'web';

export type OtpPurpose =
  'login' | 'change_email_current' | 'change_email_new' | 'delete_account';

export const OTP_TTL_MS = 10 * 60 * 1000;
export const OTP_COOLDOWN_MS = 60 * 1000;
export const OTP_MAX_ATTEMPTS = 5;
export const SESSION_ACTIVITY_TOUCH_INTERVAL_MS = 5 * 60 * 1000;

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
    // 1. Revoke all sessions, OTPs, and 2FA factors/challenges
    db.prepare('DELETE FROM sessions WHERE user_id = ?').bind(userId),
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
