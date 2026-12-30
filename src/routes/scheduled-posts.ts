import { type Context, Hono } from 'hono';
import {
  buildQuotedPostsStatementsForIds,
  buildUnavailableQuotedPost,
  type QuotedPostRow,
  type QuotedPostSummary,
  serializeQuotedPost,
} from '../lib/posts-query';
import {
  MAX_PENDING_SCHEDULED_POSTS_PER_USER,
  publishScheduledPostRecord,
  type ScheduledPostRow,
  serializeScheduledPost,
  type ValidatedScheduledPostPayload,
  validateScheduledAt,
  validateScheduledPostPayload,
} from '../lib/scheduled-posts';
import type { AppEnv } from '../types';
import { getSessionUser } from './auth';

export const scheduledPostRoutes = new Hono<AppEnv>();

const DEFAULT_LIST_LIMIT = 20;
const MAX_LIST_LIMIT = 50;

type ScheduledPostRecordFields = Pick<
  ScheduledPostRow,
  | 'content'
  | 'image_url'
  | 'images_json'
  | 'tags_json'
  | 'content_warning'
  | 'self_labels_json'
  | 'is_sensitive'
  | 'quoted_post_id'
  | 'reply_policy'
  | 'reply_rules_json'
  | 'quote_policy'
  | 'visibility'
  | 'language'
  | 'poll_json'
  | 'scheduled_at'
  | 'updated_at'
>;

type OwnedScheduledPostResult =
  | {
      ok: true;
      user: NonNullable<Awaited<ReturnType<typeof getSessionUser>>>;
      id: string;
      existing: ScheduledPostRow;
    }
  | {
      ok: false;
      response: Response;
    };

function buildScheduledPostRecordFields(
  payload: ValidatedScheduledPostPayload,
  scheduledAt: string,
  nowIso: string,
): ScheduledPostRecordFields {
  return {
    content: payload.content,
    image_url: payload.imageUrl,
    images_json: JSON.stringify(payload.images),
    tags_json: JSON.stringify(payload.tags),
    content_warning: payload.contentWarning,
    self_labels_json: JSON.stringify(payload.selfLabels),
    is_sensitive: payload.isSensitive ? 1 : 0,
    quoted_post_id: payload.quotedPostId,
    reply_policy: payload.replyPolicy,
    reply_rules_json: payload.replyRulesJson,
    quote_policy: payload.quotePolicy,
    visibility: payload.visibility,
    language: payload.language,
    poll_json: payload.poll ? JSON.stringify(payload.poll) : null,
    scheduled_at: scheduledAt,
    updated_at: nowIso,
  };
}

function buildScheduledPostPayloadBindValues(
  fields: ScheduledPostRecordFields,
): unknown[] {
  return [
    fields.content,
    fields.image_url,
    fields.images_json,
    fields.tags_json,
    fields.content_warning,
    fields.self_labels_json ?? '[]',
    fields.is_sensitive,
    fields.quoted_post_id,
    fields.reply_policy,
    fields.reply_rules_json ?? null,
    fields.quote_policy,
    fields.visibility,
    fields.language,
    fields.poll_json,
    fields.scheduled_at,
  ];
}

async function parseJsonObjectBody(
  c: Context<AppEnv>,
): Promise<Record<string, unknown> | null> {
  const body = await c.req.json<unknown>().catch(() => null);
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return null;
  }
  return body as Record<string, unknown>;
}

async function countPendingScheduledPosts(
  db: AppEnv['Bindings']['DB'],
  authorId: string,
): Promise<number> {
  const row = await db
    .prepare(
      `SELECT COUNT(*) AS cnt
       FROM scheduled_posts
       WHERE author_id = ? AND status = 'pending'`,
    )
    .bind(authorId)
    .first<{ cnt: number }>();
  return Number(row?.cnt ?? 0);
}

async function requireOwnedScheduledPost(
  c: Context<AppEnv>,
): Promise<OwnedScheduledPostResult> {
  const user = await getSessionUser(c);
  if (!user) {
    return { ok: false, response: c.json({ error: '请先登录' }, 401) };
  }

  const id = c.req.param('id')?.trim();
  if (!id) {
    return { ok: false, response: c.json({ error: '定时任务 ID 无效' }, 400) };
  }

  const existing = await c.env.DB.prepare(
    'SELECT * FROM scheduled_posts WHERE id = ? AND author_id = ? LIMIT 1',
  )
    .bind(id, user.id)
    .first<ScheduledPostRow>();

  if (!existing) {
    return {
      ok: false,
      response: c.json({ error: '定时动态不存在或无权操作' }, 404),
    };
  }

  return { ok: true, user, id, existing };
}

async function hydrateQuotedPostsMap(
  db: AppEnv['Bindings']['DB'],
  rows: ScheduledPostRow[],
): Promise<Map<string, QuotedPostSummary>> {
  const quotedIds = Array.from(
    new Set(
      rows
        .map((r) => r.quoted_post_id)
        .filter((id): id is string => Boolean(id?.trim())),
    ),
  );
  const map = new Map<string, QuotedPostSummary>();
  if (quotedIds.length === 0) return map;

  const stmts = buildQuotedPostsStatementsForIds(db, quotedIds);
  if (stmts.length > 0) {
    const results = await db.batch(stmts);
    for (const res of results) {
      for (const qRow of (res.results ?? []) as QuotedPostRow[]) {
        map.set(qRow.id, serializeQuotedPost(qRow));
      }
    }
  }
  for (const qId of quotedIds) {
    if (!map.has(qId)) {
      map.set(qId, buildUnavailableQuotedPost(qId));
    }
  }
  return map;
}

scheduledPostRoutes.post('/', async (c) => {
  const user = await getSessionUser(c);
  if (!user) {
    return c.json({ error: '请先登录后再预约定时动态' }, 401);
  }

  const body = await parseJsonObjectBody(c);
  if (!body) {
    return c.json({ error: '请求格式错误' }, 400);
  }

  const timeValidation = validateScheduledAt(body.scheduledAt);
  if (!timeValidation.ok) {
    return c.json({ error: timeValidation.error }, 400);
  }

  const payloadValidation = await validateScheduledPostPayload(
    c.env.DB,
    user.id,
    body,
  );
  if (!payloadValidation.ok) {
    return c.json({ error: payloadValidation.error }, payloadValidation.status);
  }

  const pendingCount = await countPendingScheduledPosts(c.env.DB, user.id);
  if (pendingCount >= MAX_PENDING_SCHEDULED_POSTS_PER_USER) {
    return c.json(
      {
        error: `待发布定时动态已达上限（最多 ${MAX_PENDING_SCHEDULED_POSTS_PER_USER} 条），请先取消或等待部分任务发布`,
      },
      400,
    );
  }

  const { payload } = payloadValidation;
  const id = crypto.randomUUID();
  const nowIso = new Date().toISOString();
  const recordFields = buildScheduledPostRecordFields(
    payload,
    timeValidation.scheduledAt,
    nowIso,
  );

  await c.env.DB.prepare(
    `INSERT INTO scheduled_posts (
       id, author_id, content, image_url, images_json, tags_json,
       content_warning, self_labels_json, is_sensitive, quoted_post_id, reply_policy,
       reply_rules_json, quote_policy, visibility, language, poll_json, scheduled_at, status,
       published_post_id, error_message, retry_count, publishing_started_at,
       published_at, created_at, updated_at
     )
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', NULL, '', 0, NULL, NULL, ?, ?)`,
  )
    .bind(
      id,
      user.id,
      ...buildScheduledPostPayloadBindValues(recordFields),
      nowIso,
      recordFields.updated_at,
    )
    .run();

  const createdRow: ScheduledPostRow = {
    id,
    author_id: user.id,
    ...recordFields,
    status: 'pending',
    published_post_id: null,
    error_message: '',
    retry_count: 0,
    publishing_started_at: null,
    published_at: null,
    created_at: nowIso,
  };

  return c.json(
    {
      ok: true,
      scheduledPost: serializeScheduledPost(
        createdRow,
        payload.quotedPostSummary,
      ),
    },
    201,
  );
});

scheduledPostRoutes.get('/', async (c) => {
  const user = await getSessionUser(c);
  if (!user) {
    return c.json({ error: '请先登录' }, 401);
  }

  const statusFilterRaw = (c.req.query('status') || 'all').trim();
  const limitRaw = Number.parseInt(
    c.req.query('limit') || String(DEFAULT_LIST_LIMIT),
    10,
  );
  const offsetRaw = Number.parseInt(c.req.query('offset') || '0', 10);

  const limit = Number.isFinite(limitRaw)
    ? Math.max(1, Math.min(limitRaw, MAX_LIST_LIMIT))
    : DEFAULT_LIST_LIMIT;
  const offset = Number.isFinite(offsetRaw) ? Math.max(0, offsetRaw) : 0;

  let statusClause = `status IN ('pending', 'publishing', 'failed')`;
  if (statusFilterRaw === 'pending') {
    statusClause = `status IN ('pending', 'publishing')`;
  } else if (statusFilterRaw === 'failed') {
    statusClause = `status = 'failed'`;
  }

  const [listRes, countsRes] = await c.env.DB.batch([
    c.env.DB.prepare(
      `SELECT *
       FROM scheduled_posts
       WHERE author_id = ? AND ${statusClause}
       ORDER BY scheduled_at ASC, created_at ASC
       LIMIT ? OFFSET ?`,
    ).bind(user.id, limit, offset),
    c.env.DB.prepare(
      `SELECT
         SUM(CASE WHEN status IN ('pending', 'publishing') THEN 1 ELSE 0 END) AS pending_count,
         SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END) AS failed_count
       FROM scheduled_posts
       WHERE author_id = ? AND status IN ('pending', 'publishing', 'failed')`,
    ).bind(user.id),
  ]);

  const rows = (listRes.results ?? []) as ScheduledPostRow[];
  const countsRow = ((countsRes.results ?? [])[0] ?? {}) as {
    pending_count?: number | null;
    failed_count?: number | null;
  };
  const pendingCount = Number(countsRow.pending_count ?? 0);
  const failedCount = Number(countsRow.failed_count ?? 0);
  const total =
    statusFilterRaw === 'pending'
      ? pendingCount
      : statusFilterRaw === 'failed'
        ? failedCount
        : pendingCount + failedCount;

  const quotedMap = await hydrateQuotedPostsMap(c.env.DB, rows);
  const scheduledPosts = rows.map((row) =>
    serializeScheduledPost(
      row,
      row.quoted_post_id ? (quotedMap.get(row.quoted_post_id) ?? null) : null,
    ),
  );

  return c.json({
    scheduledPosts,
    counts: {
      pending: pendingCount,
      failed: failedCount,
    },
    pagination: {
      limit,
      offset,
      total,
      hasMore: offset + rows.length < total,
    },
  });
});

scheduledPostRoutes.patch('/:id', async (c) => {
  const owned = await requireOwnedScheduledPost(c);
  if (!owned.ok) {
    return owned.response;
  }
  const { user, id, existing } = owned;

  if (existing.status !== 'pending' && existing.status !== 'failed') {
    return c.json({ error: '仅待发布或发布失败状态的定时动态支持修改' }, 409);
  }

  const body = await parseJsonObjectBody(c);
  if (!body) {
    return c.json({ error: '请求格式错误' }, 400);
  }

  // Validate scheduledAt if provided, or require valid future time when transitioning failed -> pending
  let nextScheduledAt = existing.scheduled_at;
  if (body.scheduledAt !== undefined) {
    const timeValidation = validateScheduledAt(body.scheduledAt);
    if (!timeValidation.ok) {
      return c.json({ error: timeValidation.error }, 400);
    }
    nextScheduledAt = timeValidation.scheduledAt;
  } else if (existing.status === 'failed') {
    const timeValidation = validateScheduledAt(existing.scheduled_at);
    if (!timeValidation.ok) {
      return c.json(
        { error: '请重新选择晚于当前时间至少 5 分钟的发布时间' },
        400,
      );
    }
    nextScheduledAt = timeValidation.scheduledAt;
  }

  // If moving from failed -> pending, verify per-user pending quota
  if (existing.status === 'failed') {
    const pendingCount = await countPendingScheduledPosts(c.env.DB, user.id);
    if (pendingCount >= MAX_PENDING_SCHEDULED_POSTS_PER_USER) {
      return c.json(
        {
          error: `待发布定时动态已达上限（最多 ${MAX_PENDING_SCHEDULED_POSTS_PER_USER} 条），请先取消部分任务后再重新排期`,
        },
        400,
      );
    }
  }

  const currentSerialized = serializeScheduledPost(existing);
  const mergedInput = {
    content: body.content !== undefined ? body.content : existing.content,
    images: body.images !== undefined ? body.images : currentSerialized.images,
    imageUrl:
      body.imageUrl !== undefined
        ? body.imageUrl
        : body.images !== undefined
          ? undefined
          : existing.image_url,
    tags: body.tags !== undefined ? body.tags : currentSerialized.tags,
    contentWarning:
      body.contentWarning !== undefined
        ? body.contentWarning
        : existing.content_warning,
    selfLabels:
      body.selfLabels !== undefined
        ? body.selfLabels
        : currentSerialized.selfLabels,
    isSensitive:
      body.isSensitive !== undefined
        ? body.isSensitive
        : Boolean(existing.is_sensitive),
    quotedPostId:
      body.quotedPostId !== undefined
        ? body.quotedPostId
        : existing.quoted_post_id,
    replyPolicy:
      body.replyPolicy !== undefined ? body.replyPolicy : existing.reply_policy,
    replyRules:
      body.replyRules !== undefined
        ? body.replyRules
        : body.replyPolicy !== undefined
          ? undefined
          : currentSerialized.replyRules,
    quotePolicy:
      body.quotePolicy !== undefined
        ? body.quotePolicy
        : (existing.quote_policy ?? 'everyone'),
    visibility:
      body.visibility !== undefined ? body.visibility : existing.visibility,
    language:
      body.language !== undefined ? body.language : (existing.language ?? null),
    poll: body.poll !== undefined ? body.poll : currentSerialized.poll,
  };

  const payloadValidation = await validateScheduledPostPayload(
    c.env.DB,
    user.id,
    mergedInput,
  );
  if (!payloadValidation.ok) {
    return c.json({ error: payloadValidation.error }, payloadValidation.status);
  }

  const { payload } = payloadValidation;
  const nowIso = new Date().toISOString();
  const recordFields = buildScheduledPostRecordFields(
    payload,
    nextScheduledAt,
    nowIso,
  );

  const updateRes = await c.env.DB.prepare(
    `UPDATE scheduled_posts
     SET content = ?,
         image_url = ?,
         images_json = ?,
         tags_json = ?,
         content_warning = ?,
         self_labels_json = ?,
         is_sensitive = ?,
         quoted_post_id = ?,
         reply_policy = ?,
         reply_rules_json = ?,
         quote_policy = ?,
         visibility = ?,
         language = ?,
         poll_json = ?,
         scheduled_at = ?,
         status = 'pending',
         error_message = '',
         publishing_started_at = NULL,
         updated_at = ?
     WHERE id = ? AND author_id = ? AND status IN ('pending', 'failed')`,
  )
    .bind(
      ...buildScheduledPostPayloadBindValues(recordFields),
      recordFields.updated_at,
      id,
      user.id,
    )
    .run();

  if (Number(updateRes.meta?.changes ?? 0) !== 1) {
    return c.json({ error: '定时动态状态已变化，请刷新后重试' }, 409);
  }

  const updatedRow: ScheduledPostRow = {
    ...existing,
    ...recordFields,
    status: 'pending',
    error_message: '',
    publishing_started_at: null,
  };

  return c.json({
    ok: true,
    scheduledPost: serializeScheduledPost(
      updatedRow,
      payload.quotedPostSummary,
    ),
  });
});

scheduledPostRoutes.post('/:id/publish-now', async (c) => {
  const owned = await requireOwnedScheduledPost(c);
  if (!owned.ok) {
    return owned.response;
  }
  const { existing } = owned;

  if (existing.status !== 'pending' && existing.status !== 'failed') {
    return c.json({ error: '该定时动态当前状态不支持立即发布' }, 409);
  }

  let execCtx: Parameters<typeof publishScheduledPostRecord>[2];
  try {
    execCtx = {
      executionCtx: c.executionCtx,
      allowFailedStatus: true,
    };
  } catch {
    execCtx = { allowFailedStatus: true };
  }

  const outcome = await publishScheduledPostRecord(c.env, existing, execCtx);
  if (outcome.status === 'published') {
    return c.json({
      ok: true,
      postId: outcome.postId,
    });
  }
  if (outcome.status === 'skipped') {
    return c.json({ error: '该定时动态正在发布中，请稍候' }, 409);
  }
  return c.json({ error: outcome.error }, 400);
});

scheduledPostRoutes.delete('/:id', async (c) => {
  const owned = await requireOwnedScheduledPost(c);
  if (!owned.ok) {
    return owned.response;
  }
  const { user, id, existing } = owned;

  if (existing.status === 'publishing') {
    return c.json({ error: '该定时动态正在发布中，无法取消' }, 409);
  }

  if (existing.status === 'published') {
    return c.json({ error: '该定时动态已发布，请前往动态详情删除' }, 409);
  }

  await c.env.DB.prepare(
    `DELETE FROM scheduled_posts
     WHERE id = ? AND author_id = ? AND status NOT IN ('publishing', 'published')`,
  )
    .bind(id, user.id)
    .run();

  return c.json({ ok: true, id });
});
