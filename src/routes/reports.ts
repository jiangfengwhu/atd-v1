import { Hono } from 'hono';
import { parsePostImages } from '../lib/posts-query';
import {
  isValidReportReasonCategory,
  isValidReportStatus,
  isValidReportTargetType,
  REPORT_RATE_LIMIT_MAX_PER_HOUR,
  REPORT_RATE_LIMIT_WINDOW_MS,
  REPORT_REASON_LABELS,
  REPORT_STATUS_LABELS,
  type ReportReasonCategory,
  type ReportStatus,
  type ReportTargetType,
} from '../lib/safety';
import { makeContentPreview } from '../lib/validation';
import type { AppEnv } from '../types';
import { getSessionUser } from './auth';

export const reportRoutes = new Hono<AppEnv>();

const DEFAULT_MY_REPORTS_LIMIT = 20;
const MAX_MY_REPORTS_LIMIT = 50;

export interface SafeReportSnapshotSummary {
  targetType: ReportTargetType;
  authorNickname: string;
  previewText: string;
}

export function extractSafeReportSnapshotSummary(
  targetType: ReportTargetType,
  rawSnapshot: string | null | undefined,
): SafeReportSnapshotSummary {
  let authorNickname = '';
  let previewText = '';

  if (rawSnapshot) {
    try {
      const parsed = JSON.parse(rawSnapshot) as Record<string, unknown>;
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        const rawAuthor =
          targetType === 'user'
            ? parsed.nickname
            : targetType === 'message'
              ? parsed.senderNickname
              : targetType === 'moderation_list'
                ? parsed.ownerNickname
                : parsed.authorNickname;
        if (typeof rawAuthor === 'string') {
          authorNickname = makeContentPreview(rawAuthor, 40);
        }

        const rawText =
          targetType === 'user'
            ? parsed.bio
            : targetType === 'moderation_list'
              ? [parsed.name, parsed.description]
                  .filter(
                    (v): v is string =>
                      typeof v === 'string' && v.trim().length > 0,
                  )
                  .join(' · ')
              : parsed.content;
        if (typeof rawText === 'string') {
          previewText = makeContentPreview(rawText, 120);
        }
      }
    } catch {
      // Ignore malformed historical snapshots and return empty safe defaults
    }
  }

  return {
    targetType,
    authorNickname,
    previewText,
  };
}

interface MyReportRow {
  id: string;
  target_type: ReportTargetType;
  target_id: string;
  reason_category: ReportReasonCategory;
  details: string;
  content_snapshot: string;
  status: ReportStatus;
  resolution_note: string;
  handled_at: string | null;
  created_at: string;
  updated_at: string;
}

reportRoutes.get('/mine', async (c) => {
  const user = await getSessionUser(c);
  if (!user) {
    return c.json({ error: '请先登录后再查看举报记录' }, 401);
  }

  const rawStatus = (c.req.query('status') ?? 'all').trim();
  if (rawStatus !== 'all' && !isValidReportStatus(rawStatus)) {
    return c.json({ error: '举报状态筛选参数无效' }, 400);
  }

  const limitRaw = c.req.query('limit');
  const offsetRaw = c.req.query('offset');
  const parsedLimit =
    limitRaw !== undefined ? Number(limitRaw) : DEFAULT_MY_REPORTS_LIMIT;
  const parsedOffset = offsetRaw !== undefined ? Number(offsetRaw) : 0;

  if (
    !Number.isFinite(parsedLimit) ||
    !Number.isInteger(parsedLimit) ||
    parsedLimit < 1
  ) {
    return c.json({ error: 'limit 参数无效' }, 400);
  }
  if (
    !Number.isFinite(parsedOffset) ||
    !Number.isInteger(parsedOffset) ||
    parsedOffset < 0
  ) {
    return c.json({ error: 'offset 参数无效' }, 400);
  }

  const limit = Math.min(parsedLimit, MAX_MY_REPORTS_LIMIT);
  const offset = parsedOffset;

  const whereClause =
    rawStatus === 'all'
      ? 'WHERE reporter_id = ?'
      : 'WHERE reporter_id = ? AND status = ?';
  const listParams: (string | number)[] =
    rawStatus === 'all'
      ? [user.id, limit, offset]
      : [user.id, rawStatus, limit, offset];

  const [listRes, countsRes] = await c.env.DB.batch([
    c.env.DB.prepare(
      `SELECT id, target_type, target_id, reason_category, details, content_snapshot,
              status, resolution_note, handled_at, created_at, updated_at
       FROM content_reports
       ${whereClause}
       ORDER BY created_at DESC, id DESC
       LIMIT ? OFFSET ?`,
    ).bind(...listParams),
    c.env.DB.prepare(
      `SELECT status, COUNT(*) AS cnt
       FROM content_reports
       WHERE reporter_id = ?
       GROUP BY status`,
    ).bind(user.id),
  ]);

  const counts = {
    all: 0,
    pending: 0,
    resolved: 0,
    dismissed: 0,
  };
  for (const row of (countsRes.results ?? []) as Array<{
    status: string;
    cnt: number;
  }>) {
    const cnt = Number(row.cnt ?? 0);
    if (
      row.status === 'pending' ||
      row.status === 'resolved' ||
      row.status === 'dismissed'
    ) {
      counts[row.status] = cnt;
      counts.all += cnt;
    }
  }

  const total = rawStatus === 'all' ? counts.all : counts[rawStatus];
  const rows = (listRes.results ?? []) as MyReportRow[];
  const reports = rows.map((row) => ({
    id: row.id,
    targetType: row.target_type,
    targetId: row.target_id,
    reasonCategory: row.reason_category,
    reasonLabel:
      REPORT_REASON_LABELS[row.reason_category] ?? REPORT_REASON_LABELS.other,
    details: row.details,
    status: row.status,
    statusLabel: REPORT_STATUS_LABELS[row.status] ?? row.status,
    resolutionNote: row.resolution_note,
    handledAt: row.handled_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    snapshotSummary: extractSafeReportSnapshotSummary(
      row.target_type,
      row.content_snapshot,
    ),
  }));

  return c.json({
    reports,
    total,
    hasMore: offset + reports.length < total,
    counts,
  });
});

reportRoutes.post('/', async (c) => {
  const user = await getSessionUser(c);
  if (!user) {
    return c.json({ error: '请先登录后再提交举报' }, 401);
  }

  const body = await c.req
    .json<{
      targetType?: unknown;
      targetId?: unknown;
      reasonCategory?: unknown;
      details?: unknown;
    }>()
    .catch(() => null);

  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return c.json({ error: '请求格式错误' }, 400);
  }

  const targetType =
    typeof body.targetType === 'string' ? body.targetType.trim() : '';
  const targetId =
    typeof body.targetId === 'string' ? body.targetId.trim() : '';
  const reasonCategory =
    typeof body.reasonCategory === 'string' ? body.reasonCategory.trim() : '';
  const details = typeof body.details === 'string' ? body.details.trim() : '';

  if (!isValidReportTargetType(targetType)) {
    return c.json({ error: '举报目标类型无效' }, 400);
  }
  if (!targetId || targetId.length > 128) {
    return c.json({ error: '举报目标 ID 无效' }, 400);
  }
  if (!isValidReportReasonCategory(reasonCategory)) {
    return c.json({ error: '请选择有效的举报原因分类' }, 400);
  }
  if (details.length > 500) {
    return c.json({ error: '补充说明不能超过 500 个字符' }, 400);
  }

  // Deduplicate pending report for same reporter + target before rate limiting
  const existingPending = await c.env.DB.prepare(
    `SELECT id, status, created_at
     FROM content_reports
     WHERE reporter_id = ? AND target_type = ? AND target_id = ? AND status = 'pending'
     LIMIT 1`,
  )
    .bind(user.id, targetType, targetId)
    .first<{ id: string; status: string; created_at: string }>();

  if (existingPending) {
    return c.json({
      ok: true,
      duplicate: true,
      message: '你已举报过该内容，管理员正在审核处理中',
      report: {
        id: existingPending.id,
        targetType,
        targetId,
        reasonCategory,
        reasonLabel: REPORT_REASON_LABELS[reasonCategory],
        status: 'pending' as const,
        statusLabel: REPORT_STATUS_LABELS.pending,
        createdAt: existingPending.created_at,
      },
    });
  }

  // Per-user hourly rate limit
  const windowStartIso = new Date(
    Date.now() - REPORT_RATE_LIMIT_WINDOW_MS,
  ).toISOString();
  const recentCountRow = await c.env.DB.prepare(
    `SELECT COUNT(*) AS cnt
     FROM content_reports
     WHERE reporter_id = ? AND created_at > ?`,
  )
    .bind(user.id, windowStartIso)
    .first<{ cnt: number }>();

  if (Number(recentCountRow?.cnt ?? 0) >= REPORT_RATE_LIMIT_MAX_PER_HOUR) {
    return c.json({ error: '举报提交过于频繁，请稍后再试' }, 429);
  }

  let targetAuthorId = '';
  let contentSnapshot = '';

  if (targetType === 'post') {
    const post = await c.env.DB.prepare(
      `SELECT p.id, p.author_id, p.content, p.image_url, p.images_json, p.created_at, u.nickname AS author_nickname
       FROM posts p
       JOIN users u ON u.id = p.author_id
       WHERE p.id = ?
       LIMIT 1`,
    )
      .bind(targetId)
      .first<{
        id: string;
        author_id: string;
        content: string;
        image_url: string;
        images_json: string | null;
        created_at: string;
        author_nickname: string;
      }>();

    if (!post) {
      return c.json({ error: '举报的动态不存在或已被删除' }, 404);
    }
    if (post.author_id === user.id) {
      return c.json({ error: '不能举报自己发布的内容' }, 400);
    }
    targetAuthorId = post.author_id;
    const images = parsePostImages(post.images_json, post.image_url);
    const imageUrl = post.image_url || images[0]?.url || '';
    contentSnapshot = JSON.stringify({
      type: 'post',
      postId: post.id,
      authorNickname: post.author_nickname,
      content: makeContentPreview(post.content, 500),
      imageUrl,
      images,
      createdAt: post.created_at,
    });
  } else if (targetType === 'comment') {
    const comment = await c.env.DB.prepare(
      `SELECT cm.id, cm.post_id, cm.author_id, cm.content, cm.created_at, u.nickname AS author_nickname
       FROM comments cm
       JOIN users u ON u.id = cm.author_id
       WHERE cm.id = ?
       LIMIT 1`,
    )
      .bind(targetId)
      .first<{
        id: string;
        post_id: string;
        author_id: string;
        content: string;
        created_at: string;
        author_nickname: string;
      }>();

    if (comment) {
      if (comment.author_id === user.id) {
        return c.json({ error: '不能举报自己发表的评论' }, 400);
      }
      targetAuthorId = comment.author_id;
      contentSnapshot = JSON.stringify({
        type: 'comment',
        commentId: comment.id,
        postId: comment.post_id,
        authorNickname: comment.author_nickname,
        content: makeContentPreview(comment.content, 500),
        createdAt: comment.created_at,
      });
    } else {
      const reply = await c.env.DB.prepare(
        `SELECT cr.id, cr.comment_id, cr.post_id, cr.author_id, cr.content, cr.created_at, u.nickname AS author_nickname
         FROM comment_replies cr
         JOIN users u ON u.id = cr.author_id
         WHERE cr.id = ?
         LIMIT 1`,
      )
        .bind(targetId)
        .first<{
          id: string;
          comment_id: string;
          post_id: string;
          author_id: string;
          content: string;
          created_at: string;
          author_nickname: string;
        }>();

      if (!reply) {
        return c.json({ error: '举报的评论不存在或已被删除' }, 404);
      }
      if (reply.author_id === user.id) {
        return c.json({ error: '不能举报自己发表的评论' }, 400);
      }
      targetAuthorId = reply.author_id;
      contentSnapshot = JSON.stringify({
        type: 'reply',
        replyId: reply.id,
        commentId: reply.comment_id,
        postId: reply.post_id,
        authorNickname: reply.author_nickname,
        content: makeContentPreview(reply.content, 500),
        createdAt: reply.created_at,
      });
    }
  } else if (targetType === 'user') {
    if (targetId === user.id) {
      return c.json({ error: '不能举报自己' }, 400);
    }
    const targetUser = await c.env.DB.prepare(
      `SELECT u.id, u.nickname, COALESCE(up.bio, '') AS bio, u.created_at
       FROM users u
       LEFT JOIN user_profiles up ON up.user_id = u.id
       WHERE u.id = ?
       LIMIT 1`,
    )
      .bind(targetId)
      .first<{
        id: string;
        nickname: string;
        bio: string;
        created_at: string;
      }>();

    if (!targetUser) {
      return c.json({ error: '举报的用户不存在' }, 404);
    }
    targetAuthorId = targetUser.id;
    contentSnapshot = JSON.stringify({
      type: 'user',
      userId: targetUser.id,
      nickname: targetUser.nickname,
      bio: makeContentPreview(targetUser.bio, 300),
      createdAt: targetUser.created_at,
    });
  } else if (targetType === 'message') {
    const dm = await c.env.DB.prepare(
      `SELECT dm.id, dm.sender_id, dm.receiver_id, dm.content, dm.created_at, u.nickname AS sender_nickname
       FROM direct_messages dm
       JOIN users u ON u.id = dm.sender_id
       WHERE dm.id = ? AND (dm.sender_id = ? OR dm.receiver_id = ?)
       LIMIT 1`,
    )
      .bind(targetId, user.id, user.id)
      .first<{
        id: string;
        sender_id: string;
        receiver_id: string;
        content: string;
        created_at: string;
        sender_nickname: string;
      }>();

    if (!dm) {
      return c.json({ error: '举报的私信不存在或无权访问' }, 404);
    }
    if (dm.sender_id === user.id) {
      return c.json({ error: '不能举报自己发送的私信' }, 400);
    }
    targetAuthorId = dm.sender_id;
    contentSnapshot = JSON.stringify({
      type: 'message',
      messageId: dm.id,
      senderNickname: dm.sender_nickname,
      content: makeContentPreview(dm.content, 500),
      createdAt: dm.created_at,
    });
  } else if (targetType === 'moderation_list') {
    const modList = await c.env.DB.prepare(
      `SELECT ml.id, ml.owner_id, ml.name, ml.description, ml.recommended_mode, ml.created_at,
              COALESCE(u.nickname, '社区用户') AS owner_nickname
       FROM moderation_lists ml
       LEFT JOIN users u ON u.id = ml.owner_id
       WHERE ml.id = ?
       LIMIT 1`,
    )
      .bind(targetId)
      .first<{
        id: string;
        owner_id: string;
        name: string;
        description: string;
        recommended_mode: string;
        created_at: string;
        owner_nickname: string;
      }>();

    if (!modList) {
      return c.json({ error: '举报的治理名单不存在或已被删除' }, 404);
    }
    if (modList.owner_id === user.id) {
      return c.json({ error: '不能举报自己创建的治理名单' }, 400);
    }
    targetAuthorId = modList.owner_id;
    contentSnapshot = JSON.stringify({
      type: 'moderation_list',
      listId: modList.id,
      ownerNickname: modList.owner_nickname,
      name: modList.name,
      description: makeContentPreview(modList.description, 300),
      recommendedMode: modList.recommended_mode,
      createdAt: modList.created_at,
    });
  }

  const reportId = crypto.randomUUID();
  const nowIso = new Date().toISOString();

  await c.env.DB.prepare(
    `INSERT INTO content_reports
       (id, reporter_id, target_type, target_id, target_author_id, reason_category, details, content_snapshot, status, resolution_note, handled_at, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending', '', NULL, ?, ?)`,
  )
    .bind(
      reportId,
      user.id,
      targetType,
      targetId,
      targetAuthorId,
      reasonCategory,
      details,
      contentSnapshot,
      nowIso,
      nowIso,
    )
    .run();

  return c.json(
    {
      ok: true,
      duplicate: false,
      message: '举报已提交，感谢你帮助维护社区安全',
      report: {
        id: reportId,
        targetType,
        targetId,
        targetAuthorId,
        reasonCategory,
        reasonLabel: REPORT_REASON_LABELS[reasonCategory],
        status: 'pending' as const,
        statusLabel: REPORT_STATUS_LABELS.pending,
        createdAt: nowIso,
      },
    },
    201,
  );
});
