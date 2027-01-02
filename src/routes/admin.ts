import { type Context, Hono, type MiddlewareHandler } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import {
  computeAnnouncementStatus,
  isValidAnnouncementStatus,
  normalizeAnnouncementTone,
  type SiteAnnouncementStatus,
  validateAnnouncementPayload,
} from '../../shared/site-announcements';
import {
  ADMIN_PASSWORD_MAX_LENGTH,
  ADMIN_PASSWORD_MIN_LENGTH,
  ensureAdminConfig,
  invalidateSiteNameCache,
} from '../lib/admin-config';
import { ADMIN_SESSION_COOKIE, isHttpsRequest } from '../lib/cookies';
import {
  hashPasswordPBKDF2,
  randomTokenHex,
  sha256Hex,
  verifyPasswordPBKDF2,
} from '../lib/crypto';
import {
  isValidFeedbackTicketStatus,
  replyAndTransitionFeedbackTicket,
  serializeFeedbackTicket,
} from '../lib/feedback-tickets';
import { createOrUpdateNotification } from '../lib/notifications';
import {
  getOfficialFeedbackAuthor,
  OFFICIAL_FEEDBACK_USER_ID,
} from '../lib/official';
import {
  deleteCommentCascade,
  deleteCommentReplyCascade,
  deletePostCascade,
} from '../lib/posts';
import { invalidatePublicApiCache } from '../lib/public-api-cache';
import {
  deleteCommentOrReplyCascade,
  isValidReportStatus,
  isValidReportTargetType,
  REPORT_REASON_LABELS,
  REPORT_STATUS_LABELS,
  type ReportReasonCategory,
  type ReportStatus,
  type ReportTargetType,
} from '../lib/safety';
import {
  getTrendsAdminStatus,
  isValidTrendFilterMode,
  isValidTrendGeo,
  runTrendsSync,
  type TrendFilterMode,
  type TrendGeo,
  updateTrendConfig,
} from '../lib/trends';
import {
  escapeSqlLike,
  isValidFromEmail,
  makeContentPreview,
  maskApiKey,
} from '../lib/validation';
import type { AppEnv } from '../types';
import { deleteModerationListCascade } from './moderation-lists';

const ADMIN_SESSION_TTL_SECONDS = 24 * 60 * 60;
const MAX_FAILED_LOGIN_ATTEMPTS = 8;
const LOCK_DURATION_MS = 5 * 60 * 1000;
const STALE_LOGIN_ATTEMPT_TTL_MS = 24 * 60 * 60 * 1000;
const LOCAL_DEV_IP_KEY = 'local-dev';
const UNKNOWN_IP_KEY = 'unknown';

export function getAdminLoginIpKey(c: Context<AppEnv>): string {
  const cfConnectingIp = c.req.header('cf-connecting-ip')?.trim();
  if (cfConnectingIp) {
    return cfConnectingIp.toLowerCase().slice(0, 128);
  }
  try {
    const { hostname } = new URL(c.req.url);
    if (
      hostname === '127.0.0.1' ||
      hostname === 'localhost' ||
      hostname === '::1' ||
      hostname === '[::1]'
    ) {
      return LOCAL_DEV_IP_KEY;
    }
  } catch {
    // Ignore malformed URL and fall through to deterministic fallback
  }
  return UNKNOWN_IP_KEY;
}

export async function isValidAdminSession(
  c: Context<AppEnv>,
): Promise<boolean> {
  const token = getCookie(c, ADMIN_SESSION_COOKIE);
  if (!token) return false;
  const tokenHash = await sha256Hex(token);
  const now = new Date().toISOString();
  const row = await c.env.DB.prepare(
    'SELECT id FROM admin_sessions WHERE token_hash = ? AND expires_at > ? LIMIT 1',
  )
    .bind(tokenHash, now)
    .first<{ id: string }>();
  return Boolean(row);
}

export async function isConfiguredAdminSession(
  c: Context<AppEnv>,
): Promise<boolean> {
  const authed = await isValidAdminSession(c);
  if (!authed) return false;
  const config = await ensureAdminConfig(
    c.env.DB,
    c.env.ADMIN_INITIAL_PASSWORD,
  );
  return Boolean(config.password_hash) && !config.is_default_password;
}

const requireAdminAuth: MiddlewareHandler<AppEnv> = async (c, next) => {
  const authed = await isValidAdminSession(c);
  if (!authed) {
    return c.json({ error: '未授权访问管理后台' }, 401);
  }
  await next();
};

const requireConfiguredAdminSession: MiddlewareHandler<AppEnv> = async (
  c,
  next,
) => {
  const authed = await isValidAdminSession(c);
  if (!authed) {
    return c.json({ error: '未授权访问管理后台' }, 401);
  }
  const config = await ensureAdminConfig(
    c.env.DB,
    c.env.ADMIN_INITIAL_PASSWORD,
  );
  if (!config.password_hash || config.is_default_password) {
    return c.json(
      {
        error:
          '当前仍在使用默认管理员密码，请先修改为高强度密码后再访问管理接口',
        code: 'DEFAULT_PASSWORD_CHANGE_REQUIRED',
      },
      403,
    );
  }
  await next();
};

async function createAdminSession(
  c: Context<AppEnv>,
  nowIso: string,
): Promise<void> {
  const rawToken = randomTokenHex(32);
  const tokenHash = await sha256Hex(rawToken);
  const expiresAt = new Date(
    Date.now() + ADMIN_SESSION_TTL_SECONDS * 1000,
  ).toISOString();

  await c.env.DB.prepare(
    'INSERT INTO admin_sessions (id, token_hash, expires_at, created_at) VALUES (?, ?, ?, ?)',
  )
    .bind(crypto.randomUUID(), tokenHash, expiresAt, nowIso)
    .run();

  const secure = isHttpsRequest(c.req.url, c.req.raw.headers);
  setCookie(c, ADMIN_SESSION_COOKIE, rawToken, {
    path: '/',
    httpOnly: true,
    sameSite: 'Lax',
    maxAge: ADMIN_SESSION_TTL_SECONDS,
    secure,
  });
}

export const adminRoutes = new Hono<AppEnv>();

adminRoutes.post('/login', async (c) => {
  const body = await c.req.json<{ password?: unknown }>().catch(() => null);
  const password = typeof body?.password === 'string' ? body.password : '';
  if (!password) {
    return c.json({ error: '请输入管理员密码' }, 400);
  }

  const config = await ensureAdminConfig(
    c.env.DB,
    c.env.ADMIN_INITIAL_PASSWORD,
  );
  if (!config.password_hash) {
    return c.json(
      {
        error:
          '管理员密码尚未初始化，请先在服务端配置至少 12 位的 ADMIN_INITIAL_PASSWORD 密钥',
      },
      503,
    );
  }
  const ipKey = getAdminLoginIpKey(c);
  const checkNowMs = Date.now();
  const attemptRow = await c.env.DB.prepare(
    'SELECT failed_attempts, locked_until FROM admin_login_attempts WHERE ip_key = ?',
  )
    .bind(ipKey)
    .first<{ failed_attempts: number; locked_until: string | null }>();
  if (
    attemptRow?.locked_until &&
    new Date(attemptRow.locked_until).getTime() > checkNowMs
  ) {
    return c.json({ error: '密码错误次数过多，请稍后再试' }, 429);
  }

  const ok = await verifyPasswordPBKDF2(password, config.password_hash);
  if (!ok) {
    const failNowMs = Date.now();
    const failNowIso = new Date(failNowMs).toISOString();
    const lockUntilIso = new Date(failNowMs + LOCK_DURATION_MS).toISOString();
    const staleCutoffIso = new Date(
      failNowMs - STALE_LOGIN_ATTEMPT_TTL_MS,
    ).toISOString();
    await c.env.DB.batch([
      c.env.DB.prepare(
        `INSERT INTO admin_login_attempts (ip_key, failed_attempts, locked_until, updated_at)
         VALUES (?, 1, CASE WHEN 1 >= ? THEN ? ELSE NULL END, ?)
         ON CONFLICT(ip_key) DO UPDATE SET
           failed_attempts = CASE
             WHEN admin_login_attempts.locked_until IS NOT NULL
               AND julianday(admin_login_attempts.locked_until) <= julianday(excluded.updated_at)
             THEN 1
             ELSE admin_login_attempts.failed_attempts + 1
           END,
           locked_until = CASE
             WHEN admin_login_attempts.locked_until IS NOT NULL
               AND julianday(admin_login_attempts.locked_until) <= julianday(excluded.updated_at)
             THEN CASE WHEN 1 >= ? THEN ? ELSE NULL END
             WHEN admin_login_attempts.failed_attempts + 1 >= ?
             THEN ?
             ELSE NULL
           END,
           updated_at = excluded.updated_at`,
      ).bind(
        ipKey,
        MAX_FAILED_LOGIN_ATTEMPTS,
        lockUntilIso,
        failNowIso,
        MAX_FAILED_LOGIN_ATTEMPTS,
        lockUntilIso,
        MAX_FAILED_LOGIN_ATTEMPTS,
        lockUntilIso,
      ),
      c.env.DB.prepare(
        `DELETE FROM admin_login_attempts
         WHERE ip_key != ?
           AND (
             (locked_until IS NOT NULL AND julianday(locked_until) <= julianday(?))
             OR updated_at < ?
           )`,
      ).bind(ipKey, failNowIso, staleCutoffIso),
    ]);
    return c.json({ error: '管理员密码错误' }, 401);
  }

  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const staleCutoffIso = new Date(
    nowMs - STALE_LOGIN_ATTEMPT_TTL_MS,
  ).toISOString();
  await c.env.DB.prepare(
    `DELETE FROM admin_login_attempts
     WHERE ip_key = ?
        OR (locked_until IS NOT NULL AND julianday(locked_until) <= julianday(?))
        OR updated_at < ?`,
  )
    .bind(ipKey, nowIso, staleCutoffIso)
    .run();

  await createAdminSession(c, nowIso);

  return c.json({
    ok: true,
    mustChangeDefaultPassword: Boolean(config.is_default_password),
  });
});

adminRoutes.get('/me', async (c) => {
  const authed = await isValidAdminSession(c);
  if (!authed) {
    return c.json({ authenticated: false });
  }
  const config = await ensureAdminConfig(
    c.env.DB,
    c.env.ADMIN_INITIAL_PASSWORD,
  );
  return c.json({
    authenticated: true,
    mustChangeDefaultPassword: Boolean(config.is_default_password),
  });
});

adminRoutes.post('/logout', async (c) => {
  const token = getCookie(c, ADMIN_SESSION_COOKIE);
  if (token) {
    const tokenHash = await sha256Hex(token);
    await c.env.DB.prepare('DELETE FROM admin_sessions WHERE token_hash = ?')
      .bind(tokenHash)
      .run();
  }
  const secure = isHttpsRequest(c.req.url, c.req.raw.headers);
  deleteCookie(c, ADMIN_SESSION_COOKIE, {
    path: '/',
    httpOnly: true,
    sameSite: 'Lax',
    secure,
  });
  return c.json({ ok: true });
});

adminRoutes.post('/password', requireAdminAuth, async (c) => {
  const body = await c.req
    .json<{ currentPassword?: unknown; newPassword?: unknown }>()
    .catch(() => null);
  const currentPassword =
    typeof body?.currentPassword === 'string' ? body.currentPassword : '';
  const newPassword =
    typeof body?.newPassword === 'string' ? body.newPassword : '';

  if (!currentPassword) {
    return c.json({ error: '请输入当前密码' }, 400);
  }
  if (newPassword === 'admin') {
    return c.json({ error: '新密码不能设置为默认密码 admin' }, 400);
  }
  if (
    newPassword.length < ADMIN_PASSWORD_MIN_LENGTH ||
    newPassword.length > ADMIN_PASSWORD_MAX_LENGTH
  ) {
    return c.json(
      {
        error: `新密码长度需在 ${ADMIN_PASSWORD_MIN_LENGTH} 到 ${ADMIN_PASSWORD_MAX_LENGTH} 个字符之间`,
      },
      400,
    );
  }

  const config = await ensureAdminConfig(
    c.env.DB,
    c.env.ADMIN_INITIAL_PASSWORD,
  );
  if (!config.password_hash) {
    return c.json(
      {
        error:
          '管理员密码尚未初始化，请先在服务端配置至少 12 位的 ADMIN_INITIAL_PASSWORD 密钥',
      },
      503,
    );
  }
  const validCurrent = await verifyPasswordPBKDF2(
    currentPassword,
    config.password_hash,
  );
  if (!validCurrent) {
    return c.json({ error: '原密码不正确' }, 401);
  }

  const newHash = await hashPasswordPBKDF2(newPassword);
  const nowIso = new Date().toISOString();

  await c.env.DB.prepare(
    'UPDATE admin_config SET password_hash = ?, is_default_password = 0, updated_at = ? WHERE id = 1',
  )
    .bind(newHash, nowIso)
    .run();

  // Invalidate all previous admin sessions and rotate current caller session
  await c.env.DB.prepare('DELETE FROM admin_sessions').run();
  await createAdminSession(c, nowIso);

  return c.json({ ok: true });
});

const protectedAdmin = new Hono<AppEnv>();
protectedAdmin.use('*', requireConfiguredAdminSession);

protectedAdmin.get('/settings', async (c) => {
  const config = await ensureAdminConfig(
    c.env.DB,
    c.env.ADMIN_INITIAL_PASSWORD,
  );
  const [usersRow, postsRow, commentsRow] = await Promise.all([
    c.env.DB.prepare('SELECT COUNT(*) AS count FROM users').first<{
      count: number;
    }>(),
    c.env.DB.prepare('SELECT COUNT(*) AS count FROM posts').first<{
      count: number;
    }>(),
    c.env.DB.prepare('SELECT COUNT(*) AS count FROM comments').first<{
      count: number;
    }>(),
  ]);

  const rawKey = config.resend_api_key.trim();
  return c.json({
    hasResendApiKey: Boolean(rawKey),
    resendApiKeyMasked: maskApiKey(rawKey),
    resendFromEmail: config.resend_from_email,
    siteName: config.site_name,
    stats: {
      usersCount: Number(usersRow?.count ?? 0),
      postsCount: Number(postsRow?.count ?? 0),
      commentsCount: Number(commentsRow?.count ?? 0),
    },
    updatedAt: config.updated_at,
  });
});

protectedAdmin.put('/settings', async (c) => {
  const body = await c.req
    .json<{
      resendApiKey?: unknown;
      resendFromEmail?: unknown;
      siteName?: unknown;
    }>()
    .catch(() => null);
  if (!body || typeof body !== 'object') {
    return c.json({ error: '请求体格式错误' }, 400);
  }

  const config = await ensureAdminConfig(
    c.env.DB,
    c.env.ADMIN_INITIAL_PASSWORD,
  );

  let nextApiKey = config.resend_api_key;
  if (body.resendApiKey !== undefined) {
    if (
      typeof body.resendApiKey !== 'string' ||
      body.resendApiKey.trim().length > 200
    ) {
      return c.json({ error: 'Resend API Key 格式无效' }, 400);
    }
    nextApiKey = body.resendApiKey.trim();
  }

  let nextFromEmail = config.resend_from_email;
  if (body.resendFromEmail !== undefined) {
    if (typeof body.resendFromEmail !== 'string') {
      return c.json({ error: '发件邮箱格式无效' }, 400);
    }
    const trimmedFrom = body.resendFromEmail.trim();
    if (trimmedFrom === '') {
      nextFromEmail = 'onboarding@resend.dev';
    } else if (!isValidFromEmail(trimmedFrom)) {
      return c.json({ error: '发件邮箱格式无效' }, 400);
    } else {
      nextFromEmail = trimmedFrom;
    }
  }

  let nextSiteName = config.site_name;
  if (body.siteName !== undefined) {
    if (typeof body.siteName !== 'string') {
      return c.json({ error: '社区名称格式无效' }, 400);
    }
    const trimmedSite = body.siteName.trim();
    if (trimmedSite.length < 1 || trimmedSite.length > 60) {
      return c.json({ error: '社区名称长度需在 1 到 60 个字符之间' }, 400);
    }
    nextSiteName = trimmedSite;
  }

  const nowIso = new Date().toISOString();
  await c.env.DB.prepare(
    `UPDATE admin_config
     SET resend_api_key = ?, resend_from_email = ?, site_name = ?, updated_at = ?
     WHERE id = 1`,
  )
    .bind(nextApiKey, nextFromEmail, nextSiteName, nowIso)
    .run();

  invalidateSiteNameCache();

  return c.json({
    ok: true,
    hasResendApiKey: Boolean(nextApiKey),
    resendApiKeyMasked: maskApiKey(nextApiKey),
    resendFromEmail: nextFromEmail,
    siteName: nextSiteName,
  });
});

protectedAdmin.get('/posts', async (c) => {
  const q = (c.req.query('q') || '').trim();
  const limitRaw = c.req.query('limit');
  const offsetRaw = c.req.query('offset');

  const limit =
    limitRaw !== undefined && limitRaw !== '' ? Number(limitRaw) : 20;
  const offset =
    offsetRaw !== undefined && offsetRaw !== '' ? Number(offsetRaw) : 0;

  if (
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > 50 ||
    !Number.isInteger(offset) ||
    offset < 0
  ) {
    return c.json({ error: '分页参数无效' }, 400);
  }

  const filterParams: (string | number)[] = [];
  let whereSql = '';
  if (q) {
    const pattern = `%${escapeSqlLike(q)}%`;
    whereSql =
      "WHERE (p.content LIKE ? ESCAPE '\\' OR u.nickname LIKE ? ESCAPE '\\' OR u.email LIKE ? ESCAPE '\\')";
    filterParams.push(pattern, pattern, pattern);
  }

  const [countRow, rows] = await Promise.all([
    c.env.DB.prepare(
      `SELECT COUNT(*) AS count
       FROM posts p
       JOIN users u ON u.id = p.author_id
       ${whereSql}`,
    )
      .bind(...filterParams)
      .first<{ count: number }>(),
    c.env.DB.prepare(
      `SELECT p.id, p.content, p.image_url, p.likes_count, p.comments_count, p.created_at,
              u.id AS author_id, u.nickname AS author_nickname, u.email AS author_email
       FROM posts p
       JOIN users u ON u.id = p.author_id
       ${whereSql}
       ORDER BY p.created_at DESC, p.id DESC
       LIMIT ? OFFSET ?`,
    )
      .bind(...filterParams, limit, offset)
      .all<{
        id: string;
        content: string;
        image_url: string;
        likes_count: number;
        comments_count: number;
        created_at: string;
        author_id: string;
        author_nickname: string;
        author_email: string;
      }>(),
  ]);

  const total = Number(countRow?.count ?? 0);
  const items = rows.results ?? [];

  return c.json({
    posts: items.map((r) => ({
      id: r.id,
      content: r.content,
      contentPreview: makeContentPreview(r.content, 80),
      imageUrl: r.image_url,
      likesCount: Number(r.likes_count),
      commentsCount: Number(r.comments_count),
      createdAt: r.created_at,
      author: {
        id: r.author_id,
        nickname: r.author_nickname,
        email: r.author_email,
      },
    })),
    total,
    hasMore: offset + items.length < total,
  });
});

protectedAdmin.delete('/posts/:id', async (c) => {
  const postId = c.req.param('id');
  const existing = await c.env.DB.prepare(
    'SELECT id, author_id FROM posts WHERE id = ? LIMIT 1',
  )
    .bind(postId)
    .first<{ id: string; author_id: string }>();

  if (!existing) {
    return c.json({ error: '帖子不存在' }, 404);
  }

  await deletePostCascade(c.env, postId);

  return c.json({ ok: true });
});

protectedAdmin.delete('/posts/:id/comments/:commentId', async (c) => {
  const postId = c.req.param('id');
  const commentId = c.req.param('commentId');

  const existing = await c.env.DB.prepare(
    'SELECT id FROM comments WHERE id = ? AND post_id = ? LIMIT 1',
  )
    .bind(commentId, postId)
    .first<{ id: string }>();

  if (!existing) {
    return c.json({ error: '评论不存在' }, 404);
  }

  const { deletedCount, commentsCount } = await deleteCommentCascade(
    c.env,
    postId,
    commentId,
  );

  return c.json({ ok: true, deletedCount, commentsCount });
});

protectedAdmin.delete(
  '/posts/:id/comments/:commentId/replies/:replyId',
  async (c) => {
    const postId = c.req.param('id');
    const commentId = c.req.param('commentId');
    const replyId = c.req.param('replyId');

    const existing = await c.env.DB.prepare(
      `SELECT id, author_id, content
       FROM comment_replies
       WHERE id = ? AND comment_id = ? AND post_id = ?
       LIMIT 1`,
    )
      .bind(replyId, commentId, postId)
      .first<{ id: string; author_id: string; content: string }>();

    if (!existing) {
      return c.json({ error: '回复不存在' }, 404);
    }

    const { deletedCount, commentsCount } = await deleteCommentReplyCascade(
      c.env,
      {
        postId,
        commentId,
        replyId,
        replyAuthorId: existing.author_id,
        replyContent: existing.content,
      },
    );

    return c.json({ ok: true, deletedCount, commentsCount });
  },
);

protectedAdmin.get('/feedback-tickets', async (c) => {
  const rawStatus = (c.req.query('status') || '').trim();
  const hasFilter = rawStatus && rawStatus !== 'all';
  if (hasFilter && !isValidFeedbackTicketStatus(rawStatus)) {
    return c.json({ error: '工单状态筛选参数无效' }, 400);
  }

  const whereSql = hasFilter ? 'WHERE ft.status = ?' : '';
  const bindings = hasFilter ? [rawStatus] : [];

  const rows = await c.env.DB.prepare(
    `SELECT ft.id, ft.post_id, ft.author_id, ft.feedback_queue_id, ft.content,
            ft.status, ft.status_note, ft.updated_by_admin, ft.created_at, ft.updated_at,
            p.content AS post_content, p.comments_count AS post_comments_count, p.created_at AS post_created_at,
            u.nickname AS author_nickname, u.email AS author_email
     FROM feedback_tickets ft
     JOIN posts p ON p.id = ft.post_id
     JOIN users u ON u.id = ft.author_id
     ${whereSql}
     ORDER BY ft.created_at DESC
     LIMIT 100`,
  )
    .bind(...bindings)
    .all<{
      id: string;
      post_id: string;
      author_id: string;
      feedback_queue_id: string;
      content: string;
      status: string;
      status_note: string;
      updated_by_admin: number;
      created_at: string;
      updated_at: string;
      post_content: string;
      post_comments_count: number;
      post_created_at: string;
      author_nickname: string;
      author_email: string;
    }>();

  return c.json({
    tickets: (rows.results ?? []).map((r) => ({
      ...serializeFeedbackTicket(r),
      content: r.content,
      post: {
        id: r.post_id,
        content: r.post_content,
        contentPreview: makeContentPreview(r.post_content, 100),
        commentsCount: Number(r.post_comments_count ?? 0),
        createdAt: r.post_created_at,
      },
      author: {
        id: r.author_id,
        nickname: r.author_nickname,
        email: r.author_email,
      },
    })),
  });
});

protectedAdmin.post('/feedback-tickets/:id/reply', async (c) => {
  const ticketId = c.req.param('id');
  const body = await c.req
    .json<{ status?: unknown; content?: unknown }>()
    .catch(() => null);
  if (!body || typeof body !== 'object') {
    return c.json({ error: '请求体格式错误' }, 400);
  }

  if (!isValidFeedbackTicketStatus(body.status)) {
    return c.json({ error: '请选择有效的工单状态' }, 400);
  }

  const content = typeof body.content === 'string' ? body.content.trim() : '';
  if (content.length < 1 || content.length > 1000) {
    return c.json({ error: '回复内容长度需在 1 到 1000 个字符之间' }, 400);
  }

  const ticket = await c.env.DB.prepare(
    `SELECT ft.id, ft.post_id, ft.author_id, ft.feedback_queue_id, ft.status, ft.created_at
     FROM feedback_tickets ft
     JOIN posts p ON p.id = ft.post_id
     WHERE ft.id = ?
     LIMIT 1`,
  )
    .bind(ticketId)
    .first<{
      id: string;
      post_id: string;
      author_id: string;
      feedback_queue_id: string;
      status: string;
      created_at: string;
    }>();

  if (!ticket) {
    return c.json({ error: '反馈工单或关联帖子不存在' }, 404);
  }

  const transition = await replyAndTransitionFeedbackTicket(c.env, {
    ticket,
    postAuthorId: ticket.author_id,
    content,
    toStatus: body.status,
    actorType: 'admin',
    author: getOfficialFeedbackAuthor(),
  });

  return c.json(
    {
      ok: true,
      ticket: transition.ticket,
      comment: {
        id: transition.commentId,
        postId: ticket.post_id,
        content,
        author: transition.author,
        ticketEvent: transition.ticketEvent,
        replies: [],
        createdAt: transition.nowIso,
      },
    },
    201,
  );
});

protectedAdmin.get('/trends/status', async (c) => {
  const status = await getTrendsAdminStatus(c.env.DB);
  return c.json(status);
});

protectedAdmin.put('/trends/config', async (c) => {
  const body = await c.req
    .json<{
      enabled?: unknown;
      geo?: unknown;
      maxPostsPerRun?: unknown;
      filterMode?: unknown;
      dedupWindowHours?: unknown;
    }>()
    .catch(() => null);
  if (!body || typeof body !== 'object') {
    return c.json({ error: '请求体格式错误' }, 400);
  }

  const patch: {
    enabled?: boolean;
    geo?: TrendGeo;
    maxPostsPerRun?: number;
    filterMode?: TrendFilterMode;
    dedupWindowHours?: number;
  } = {};

  if (body.enabled !== undefined) {
    if (typeof body.enabled !== 'boolean') {
      return c.json({ error: '自动采集开关参数无效' }, 400);
    }
    patch.enabled = body.enabled;
  }

  if (body.geo !== undefined) {
    const normalizedGeo =
      typeof body.geo === 'string' ? body.geo.trim().toUpperCase() : '';
    if (!isValidTrendGeo(normalizedGeo)) {
      return c.json({ error: '目标地区不支持（可选 US/TW/HK/JP/SG/GB）' }, 400);
    }
    patch.geo = normalizedGeo;
  }

  if (body.maxPostsPerRun !== undefined) {
    const maxPosts = Number(body.maxPostsPerRun);
    if (!Number.isInteger(maxPosts) || maxPosts < 1 || maxPosts > 10) {
      return c.json({ error: '单次发帖上限需为 1 到 10 的整数' }, 400);
    }
    patch.maxPostsPerRun = maxPosts;
  }

  if (body.filterMode !== undefined) {
    if (!isValidTrendFilterMode(body.filterMode)) {
      return c.json(
        { error: '过滤模式无效（可选 tech_only / balanced / all）' },
        400,
      );
    }
    patch.filterMode = body.filterMode;
  }

  if (body.dedupWindowHours !== undefined) {
    const hours = Number(body.dedupWindowHours);
    if (!Number.isInteger(hours) || hours < 24 || hours > 168) {
      return c.json(
        { error: '去重时间窗口需为 24 到 168 小时之间的整数' },
        400,
      );
    }
    patch.dedupWindowHours = hours;
  }

  const config = await updateTrendConfig(c.env.DB, patch);
  return c.json({ ok: true, config });
});

protectedAdmin.post('/trends/sync', async (c) => {
  const body = await c.req
    .json<{
      geo?: unknown;
      maxPostsPerRun?: unknown;
      filterMode?: unknown;
      publishTemplates?: unknown;
    }>()
    .catch(() => ({}));

  let geoOverride: TrendGeo | undefined;
  if (
    body &&
    typeof body === 'object' &&
    'geo' in body &&
    body.geo !== undefined
  ) {
    const normalizedGeo =
      typeof body.geo === 'string' ? body.geo.trim().toUpperCase() : '';
    if (!isValidTrendGeo(normalizedGeo)) {
      return c.json({ error: '目标地区不支持（可选 US/TW/HK/JP/SG/GB）' }, 400);
    }
    geoOverride = normalizedGeo;
  }

  let maxPostsOverride: number | undefined;
  if (
    body &&
    typeof body === 'object' &&
    'maxPostsPerRun' in body &&
    body.maxPostsPerRun !== undefined
  ) {
    const maxPosts = Number(body.maxPostsPerRun);
    if (!Number.isInteger(maxPosts) || maxPosts < 1 || maxPosts > 10) {
      return c.json({ error: '单次发帖上限需为 1 到 10 的整数' }, 400);
    }
    maxPostsOverride = maxPosts;
  }

  let filterModeOverride: TrendFilterMode | undefined;
  if (
    body &&
    typeof body === 'object' &&
    'filterMode' in body &&
    body.filterMode !== undefined
  ) {
    if (!isValidTrendFilterMode(body.filterMode)) {
      return c.json(
        { error: '过滤模式无效（可选 tech_only / balanced / all）' },
        400,
      );
    }
    filterModeOverride = body.filterMode;
  }

  const publishTemplates =
    body &&
    typeof body === 'object' &&
    'publishTemplates' in body &&
    body.publishTemplates === true;

  const result = await runTrendsSync(c.env.DB, {
    triggerSource: 'manual',
    force: true,
    publishPosts: publishTemplates,
    geo: geoOverride,
    maxPostsPerRun: maxPostsOverride,
    filterMode: filterModeOverride,
  });

  if (result.run.status === 'failed') {
    return c.json(
      {
        ok: false,
        error: result.run.errorMessage || '同步 Google Trends 失败',
        run: result.run,
        publishedPostIds: result.publishedPostIds,
      },
      502,
    );
  }

  return c.json({
    ok: true,
    run: result.run,
    publishedPostIds: result.publishedPostIds,
  });
});

interface AdminReportRow {
  id: string;
  reporter_id: string;
  reporter_nickname: string;
  reporter_email: string;
  target_type: ReportTargetType;
  target_id: string;
  target_author_id: string;
  target_author_nickname: string;
  target_author_email: string;
  reason_category: ReportReasonCategory;
  details: string;
  content_snapshot: string;
  status: ReportStatus;
  resolution_note: string;
  handled_at: string | null;
  created_at: string;
  updated_at: string;
  post_exists: number;
  comment_exists: number;
  moderation_list_exists: number;
}

function parseSnapshot(raw: string): Record<string, unknown> | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

protectedAdmin.get('/reports', async (c) => {
  const rawStatus = (c.req.query('status') || '').trim();
  const rawTargetType = (c.req.query('targetType') || '').trim();
  const limitRaw = c.req.query('limit');
  const offsetRaw = c.req.query('offset');

  const limit = limitRaw !== undefined ? Number(limitRaw) : 50;
  const offset = offsetRaw !== undefined ? Number(offsetRaw) : 0;

  if (
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > 100 ||
    !Number.isInteger(offset) ||
    offset < 0
  ) {
    return c.json({ error: '分页参数无效' }, 400);
  }

  const hasStatusFilter = rawStatus && rawStatus !== 'all';
  if (hasStatusFilter && !isValidReportStatus(rawStatus)) {
    return c.json({ error: '举报状态筛选参数无效' }, 400);
  }

  const hasTypeFilter = rawTargetType && rawTargetType !== 'all';
  if (hasTypeFilter && !isValidReportTargetType(rawTargetType)) {
    return c.json({ error: '举报类型筛选参数无效' }, 400);
  }

  const conditions: string[] = [];
  const bindings: (string | number)[] = [];
  if (hasStatusFilter) {
    conditions.push('cr.status = ?');
    bindings.push(rawStatus);
  }
  if (hasTypeFilter) {
    conditions.push('cr.target_type = ?');
    bindings.push(rawTargetType);
  }

  const whereSql =
    conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const orderBySql = hasStatusFilter
    ? 'ORDER BY cr.created_at DESC'
    : "ORDER BY CASE WHEN cr.status = 'pending' THEN 0 ELSE 1 END, cr.created_at DESC";

  const [countRes, statusCountsRes, rowsRes] = await c.env.DB.batch([
    c.env.DB.prepare(
      `SELECT COUNT(*) AS total FROM content_reports cr ${whereSql}`,
    ).bind(...bindings),
    c.env.DB.prepare(
      'SELECT status, COUNT(*) AS cnt FROM content_reports GROUP BY status',
    ),
    c.env.DB.prepare(
      `SELECT cr.id, cr.reporter_id, cr.target_type, cr.target_id, cr.target_author_id,
              cr.reason_category, cr.details, cr.content_snapshot, cr.status,
              cr.resolution_note, cr.handled_at, cr.created_at, cr.updated_at,
              COALESCE(rep.nickname, '已注销用户') AS reporter_nickname,
              COALESCE(rep.email, '') AS reporter_email,
              COALESCE(ta.nickname, '已注销用户') AS target_author_nickname,
              COALESCE(ta.email, '') AS target_author_email,
              CASE WHEN cr.target_type = 'post' AND p.id IS NOT NULL THEN 1 ELSE 0 END AS post_exists,
              CASE WHEN cr.target_type = 'comment' AND (cm.id IS NOT NULL OR rp.id IS NOT NULL) THEN 1 ELSE 0 END AS comment_exists,
              CASE WHEN cr.target_type = 'moderation_list' AND ml.id IS NOT NULL THEN 1 ELSE 0 END AS moderation_list_exists
       FROM content_reports cr
       LEFT JOIN users rep ON rep.id = cr.reporter_id
       LEFT JOIN users ta ON ta.id = cr.target_author_id
       LEFT JOIN posts p ON cr.target_type = 'post' AND p.id = cr.target_id
       LEFT JOIN comments cm ON cr.target_type = 'comment' AND cm.id = cr.target_id
       LEFT JOIN comment_replies rp ON cr.target_type = 'comment' AND rp.id = cr.target_id
       LEFT JOIN moderation_lists ml ON cr.target_type = 'moderation_list' AND ml.id = cr.target_id
       ${whereSql}
       ${orderBySql}
       LIMIT ? OFFSET ?`,
    ).bind(...bindings, limit, offset),
  ]);

  const total = Number(
    (countRes.results?.[0] as { total: number } | undefined)?.total ?? 0,
  );
  const counts = { pending: 0, resolved: 0, dismissed: 0 };
  for (const row of (statusCountsRes.results ?? []) as Array<{
    status: string;
    cnt: number;
  }>) {
    if (
      row.status === 'pending' ||
      row.status === 'resolved' ||
      row.status === 'dismissed'
    ) {
      counts[row.status] = Number(row.cnt ?? 0);
    }
  }

  const reports = ((rowsRes.results ?? []) as AdminReportRow[]).map((r) => ({
    id: r.id,
    targetType: r.target_type,
    targetId: r.target_id,
    reasonCategory: r.reason_category,
    reasonLabel:
      REPORT_REASON_LABELS[r.reason_category] ?? String(r.reason_category),
    details: r.details,
    contentSnapshot: r.content_snapshot,
    snapshot: parseSnapshot(r.content_snapshot),
    status: r.status,
    statusLabel: REPORT_STATUS_LABELS[r.status] ?? String(r.status),
    resolutionNote: r.resolution_note,
    handledAt: r.handled_at,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
    targetExists:
      r.target_type === 'post'
        ? Boolean(r.post_exists)
        : r.target_type === 'comment'
          ? Boolean(r.comment_exists)
          : r.target_type === 'moderation_list'
            ? Boolean(r.moderation_list_exists)
            : true,
    reporter: {
      id: r.reporter_id,
      nickname: r.reporter_nickname,
      email: r.reporter_email,
    },
    targetAuthor: {
      id: r.target_author_id,
      nickname: r.target_author_nickname,
      email: r.target_author_email,
    },
  }));

  return c.json({
    reports,
    total,
    counts,
  });
});

const REPORT_TARGET_TYPE_LABELS: Record<ReportTargetType, string> = {
  post: '动态',
  comment: '评论',
  user: '用户',
  message: '私信',
  moderation_list: '治理名单',
};

function buildReportResolvedNotificationPreview(params: {
  targetType: ReportTargetType;
  reasonCategory: ReportReasonCategory;
  status: 'resolved' | 'dismissed';
  resolutionNote: string;
}): string {
  const targetLabel = REPORT_TARGET_TYPE_LABELS[params.targetType] ?? '内容';
  const reasonLabel =
    REPORT_REASON_LABELS[params.reasonCategory] ?? REPORT_REASON_LABELS.other;
  const statusLabel = REPORT_STATUS_LABELS[params.status];
  const base = `你举报的${targetLabel}（${reasonLabel}）${statusLabel}`;
  const note = params.resolutionNote.trim();
  if (!note) {
    return base.slice(0, 160);
  }
  return `${base}：${note}`.slice(0, 160);
}

protectedAdmin.patch('/reports/:id', async (c) => {
  const reportId = c.req.param('id');
  const existing = await c.env.DB.prepare(
    `SELECT id, reporter_id, target_type, target_id, reason_category, status, resolution_note
     FROM content_reports
     WHERE id = ?
     LIMIT 1`,
  )
    .bind(reportId)
    .first<{
      id: string;
      reporter_id: string;
      target_type: ReportTargetType;
      target_id: string;
      reason_category: ReportReasonCategory;
      status: ReportStatus;
      resolution_note: string;
    }>();

  if (!existing) {
    return c.json({ error: '举报记录不存在' }, 404);
  }

  const body = await c.req
    .json<{
      status?: unknown;
      resolutionNote?: unknown;
      deleteTarget?: unknown;
    }>()
    .catch(() => null);

  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return c.json({ error: '请求格式错误' }, 400);
  }

  const nextStatus =
    typeof body.status === 'string' ? body.status.trim() : existing.status;
  if (!isValidReportStatus(nextStatus)) {
    return c.json({ error: '处置状态参数无效' }, 400);
  }

  const resolutionNote =
    typeof body.resolutionNote === 'string'
      ? body.resolutionNote.trim()
      : existing.resolution_note;
  if (resolutionNote.length > 500) {
    return c.json({ error: '处置备注不能超过 500 个字符' }, 400);
  }

  const deleteTarget = body.deleteTarget === true;
  let deletedTarget = false;

  if (deleteTarget) {
    if (existing.target_type === 'post') {
      const post = await c.env.DB.prepare(
        'SELECT id FROM posts WHERE id = ? LIMIT 1',
      )
        .bind(existing.target_id)
        .first<{ id: string }>();
      if (post) {
        await deletePostCascade(c.env, existing.target_id);
        deletedTarget = true;
      }
    } else if (existing.target_type === 'comment') {
      deletedTarget = await deleteCommentOrReplyCascade(
        c.env,
        existing.target_id,
      );
    } else if (existing.target_type === 'moderation_list') {
      deletedTarget = await deleteModerationListCascade(
        c.env.DB,
        existing.target_id,
      );
    }
  }

  const nowIso = new Date().toISOString();
  const handledAt = nextStatus === 'pending' ? null : nowIso;

  await c.env.DB.prepare(
    `UPDATE content_reports
     SET status = ?, resolution_note = ?, handled_at = ?, updated_at = ?
     WHERE id = ?`,
  )
    .bind(nextStatus, resolutionNote, handledAt, nowIso, reportId)
    .run();

  if (
    existing.reporter_id &&
    nextStatus !== existing.status &&
    (nextStatus === 'resolved' || nextStatus === 'dismissed')
  ) {
    const contentPreview = buildReportResolvedNotificationPreview({
      targetType: existing.target_type,
      reasonCategory: existing.reason_category,
      status: nextStatus,
      resolutionNote,
    });
    try {
      await createOrUpdateNotification(c.env, {
        recipientId: existing.reporter_id,
        actorId: OFFICIAL_FEEDBACK_USER_ID,
        type: 'report_resolved',
        contentPreview,
      });
    } catch (err) {
      console.error(
        `[admin/reports] Failed to dispatch report_resolved notification for report ${reportId}:`,
        err,
      );
    }
  }

  return c.json({
    ok: true,
    deletedTarget,
    report: {
      id: reportId,
      targetType: existing.target_type,
      targetId: existing.target_id,
      status: nextStatus,
      statusLabel: REPORT_STATUS_LABELS[nextStatus],
      resolutionNote,
      handledAt,
      updatedAt: nowIso,
    },
  });
});

interface AdminAnnouncementRow {
  id: string;
  title: string;
  content: string;
  tone: string;
  starts_at: string | null;
  ends_at: string | null;
  is_published: number;
  created_at: string;
  updated_at: string;
  dismissals_count?: number | null;
}

function serializeAdminAnnouncement(
  row: AdminAnnouncementRow,
  nowMs: number = Date.now(),
) {
  const isPublished = Number(row.is_published) === 1;
  return {
    id: row.id,
    title: row.title,
    content: row.content,
    tone: normalizeAnnouncementTone(row.tone),
    startsAt: row.starts_at,
    endsAt: row.ends_at,
    isPublished,
    status: computeAnnouncementStatus(
      {
        isPublished,
        startsAt: row.starts_at,
        endsAt: row.ends_at,
      },
      nowMs,
    ),
    dismissalsCount: Number(row.dismissals_count ?? 0),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

protectedAdmin.get('/announcements', async (c) => {
  const statusFilterRaw = (c.req.query('status') || '').trim();
  if (
    statusFilterRaw &&
    statusFilterRaw !== 'all' &&
    !isValidAnnouncementStatus(statusFilterRaw)
  ) {
    return c.json({ error: '公告状态筛选参数无效' }, 400);
  }
  const statusFilter: 'all' | SiteAnnouncementStatus =
    statusFilterRaw && isValidAnnouncementStatus(statusFilterRaw)
      ? statusFilterRaw
      : 'all';

  const result = await c.env.DB.prepare(
    `SELECT a.id, a.title, a.content, a.tone, a.starts_at, a.ends_at,
            a.is_published, a.created_at, a.updated_at,
            COALESCE(d.dismissals_count, 0) AS dismissals_count
     FROM site_announcements a
     LEFT JOIN (
       SELECT announcement_id, COUNT(*) AS dismissals_count
       FROM user_announcement_dismissals
       GROUP BY announcement_id
     ) d ON d.announcement_id = a.id
     ORDER BY a.created_at DESC, a.id DESC`,
  ).all<AdminAnnouncementRow>();

  const nowMs = Date.now();
  const allItems = (result.results ?? []).map((row) =>
    serializeAdminAnnouncement(row, nowMs),
  );

  const counts = {
    all: allItems.length,
    active: 0,
    scheduled: 0,
    expired: 0,
    draft: 0,
  };
  for (const item of allItems) {
    counts[item.status] += 1;
  }

  const announcements =
    statusFilter === 'all'
      ? allItems
      : allItems.filter((item) => item.status === statusFilter);

  return c.json({ announcements, counts });
});

protectedAdmin.post('/announcements', async (c) => {
  const body = await c.req.json().catch(() => null);
  const validation = validateAnnouncementPayload(body, {
    defaultIsPublished: true,
  });
  if (!validation.ok) {
    return c.json({ error: validation.error }, 400);
  }

  const id = crypto.randomUUID();
  const nowIso = new Date().toISOString();
  const { title, content, tone, startsAt, endsAt, isPublished } =
    validation.data;

  await c.env.DB.prepare(
    `INSERT INTO site_announcements
      (id, title, content, tone, starts_at, ends_at, is_published, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(
      id,
      title,
      content,
      tone,
      startsAt,
      endsAt,
      isPublished ? 1 : 0,
      nowIso,
      nowIso,
    )
    .run();

  invalidatePublicApiCache('announcements:');

  return c.json(
    {
      ok: true,
      announcement: serializeAdminAnnouncement({
        id,
        title,
        content,
        tone,
        starts_at: startsAt,
        ends_at: endsAt,
        is_published: isPublished ? 1 : 0,
        created_at: nowIso,
        updated_at: nowIso,
        dismissals_count: 0,
      }),
    },
    201,
  );
});

protectedAdmin.put('/announcements/:id', async (c) => {
  const announcementId = c.req.param('id')?.trim();
  if (!announcementId) {
    return c.json({ error: '公告 ID 无效' }, 400);
  }

  const existing = await c.env.DB.prepare(
    `SELECT a.id, a.title, a.content, a.tone, a.starts_at, a.ends_at,
            a.is_published, a.created_at, a.updated_at,
            COALESCE(d.dismissals_count, 0) AS dismissals_count
     FROM site_announcements a
     LEFT JOIN (
       SELECT announcement_id, COUNT(*) AS dismissals_count
       FROM user_announcement_dismissals
       GROUP BY announcement_id
     ) d ON d.announcement_id = a.id
     WHERE a.id = ?
     LIMIT 1`,
  )
    .bind(announcementId)
    .first<AdminAnnouncementRow>();

  if (!existing) {
    return c.json({ error: '公告不存在' }, 404);
  }

  const body = await c.req.json().catch(() => null);
  const validation = validateAnnouncementPayload(body, {
    defaultIsPublished: Number(existing.is_published) === 1,
  });
  if (!validation.ok) {
    return c.json({ error: validation.error }, 400);
  }

  const nowIso = new Date().toISOString();
  const {
    title,
    content,
    tone,
    startsAt,
    endsAt,
    isPublished,
    resetDismissals,
  } = validation.data;

  const statements = [
    c.env.DB.prepare(
      `UPDATE site_announcements
       SET title = ?, content = ?, tone = ?, starts_at = ?, ends_at = ?,
           is_published = ?, updated_at = ?
       WHERE id = ?`,
    ).bind(
      title,
      content,
      tone,
      startsAt,
      endsAt,
      isPublished ? 1 : 0,
      nowIso,
      announcementId,
    ),
  ];

  if (resetDismissals) {
    statements.push(
      c.env.DB.prepare(
        'DELETE FROM user_announcement_dismissals WHERE announcement_id = ?',
      ).bind(announcementId),
    );
  }

  await c.env.DB.batch(statements);
  invalidatePublicApiCache('announcements:');

  return c.json({
    ok: true,
    announcement: serializeAdminAnnouncement({
      id: existing.id,
      title,
      content,
      tone,
      starts_at: startsAt,
      ends_at: endsAt,
      is_published: isPublished ? 1 : 0,
      created_at: existing.created_at,
      updated_at: nowIso,
      dismissals_count: resetDismissals ? 0 : (existing.dismissals_count ?? 0),
    }),
  });
});

protectedAdmin.delete('/announcements/:id', async (c) => {
  const announcementId = c.req.param('id')?.trim();
  if (!announcementId) {
    return c.json({ error: '公告 ID 无效' }, 400);
  }

  const existing = await c.env.DB.prepare(
    'SELECT id FROM site_announcements WHERE id = ? LIMIT 1',
  )
    .bind(announcementId)
    .first<{ id: string }>();

  if (!existing) {
    return c.json({ error: '公告不存在' }, 404);
  }

  await c.env.DB.batch([
    c.env.DB.prepare(
      'DELETE FROM user_announcement_dismissals WHERE announcement_id = ?',
    ).bind(announcementId),
    c.env.DB.prepare('DELETE FROM site_announcements WHERE id = ?').bind(
      announcementId,
    ),
  ]);
  invalidatePublicApiCache('announcements:');

  return c.json({ ok: true });
});

adminRoutes.route('/', protectedAdmin);
