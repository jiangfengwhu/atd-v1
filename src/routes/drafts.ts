import type { D1Database } from '@cloudflare/workers-types';
import { type Context, Hono } from 'hono';
import {
  type CloudPostDraftDto,
  MAX_SAVED_DRAFTS,
  sanitizeDraftDeviceLabel,
  sanitizeDraftId,
  sanitizePostDraft,
  validateDraftPayloadForCloud,
} from '../../shared/post-drafts';
import { parseSessionDeviceMeta } from '../lib/account-security';
import type { AppEnv } from '../types';
import { getSessionUser } from './auth';

interface UserPostDraftRow {
  id: string;
  user_id: string;
  payload_json: string;
  revision: number;
  device_label: string;
  created_at: string;
  updated_at: string;
}

function setPrivateNoStoreHeaders(c: Context<AppEnv>): void {
  c.header('Cache-Control', 'private, no-store');
  c.header('Vary', 'Cookie');
}

function resolveDraftDeviceLabel(
  c: Context<AppEnv>,
  explicitLabel: unknown,
): string {
  const sanitized = sanitizeDraftDeviceLabel(explicitLabel);
  if (sanitized) return sanitized;
  const parsed = parseSessionDeviceMeta(c.req.header('user-agent'));
  return sanitizeDraftDeviceLabel(parsed.deviceLabel) || '未知设备';
}

function mapDraftRow(row: UserPostDraftRow): CloudPostDraftDto | null {
  try {
    const parsed: unknown = JSON.parse(row.payload_json);
    const payload = sanitizePostDraft(parsed);
    if (!payload) return null;
    const updatedMs = Date.parse(row.updated_at);
    if (Number.isFinite(updatedMs)) {
      payload.updatedAt = updatedMs;
    }
    return {
      id: row.id,
      payload,
      revision: Number(row.revision) || 1,
      deviceLabel: row.device_label || '未知设备',
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  } catch {
    return null;
  }
}

async function listUserDrafts(
  db: D1Database,
  userId: string,
): Promise<CloudPostDraftDto[]> {
  const res = await db
    .prepare(
      `SELECT id, user_id, payload_json, revision, device_label, created_at, updated_at
       FROM user_post_drafts
       WHERE user_id = ?
       ORDER BY updated_at DESC, created_at DESC, id DESC
       LIMIT ?`,
    )
    .bind(userId, MAX_SAVED_DRAFTS)
    .all<UserPostDraftRow>();

  const rows = res.results ?? [];
  const out: CloudPostDraftDto[] = [];
  for (const row of rows) {
    const mapped = mapDraftRow(row);
    if (mapped) out.push(mapped);
  }
  return out;
}

async function enforceUserDraftLimit(
  db: D1Database,
  userId: string,
): Promise<void> {
  await db
    .prepare(
      `DELETE FROM user_post_drafts
       WHERE user_id = ?
         AND id NOT IN (
           SELECT id FROM user_post_drafts
           WHERE user_id = ?
           ORDER BY updated_at DESC, created_at DESC, id DESC
           LIMIT ?
         )`,
    )
    .bind(userId, userId, MAX_SAVED_DRAFTS)
    .run();
}

function resolveIsoTimestampFromMs(
  rawMs: unknown,
  fallbackIso: string,
): string {
  if (typeof rawMs !== 'number' || !Number.isFinite(rawMs) || rawMs <= 0) {
    return fallbackIso;
  }
  const nowMs = Date.now();
  // Clamp timestamps slightly in the future (clock skew) to now
  const clampedMs = Math.min(rawMs, nowMs + 60 * 1000);
  const date = new Date(clampedMs);
  return Number.isFinite(date.getTime()) ? date.toISOString() : fallbackIso;
}

export const draftRoutes = new Hono<AppEnv>();

draftRoutes.use('*', async (c, next) => {
  await next();
  setPrivateNoStoreHeaders(c);
});

draftRoutes.get('/', async (c) => {
  setPrivateNoStoreHeaders(c);

  const user = await getSessionUser(c);
  if (!user) {
    return c.json({ error: '请先登录' }, 401);
  }

  const drafts = await listUserDrafts(c.env.DB, user.id);
  return c.json({
    drafts,
    total: drafts.length,
    maxLimit: MAX_SAVED_DRAFTS,
  });
});

draftRoutes.post('/', async (c) => {
  setPrivateNoStoreHeaders(c);

  const user = await getSessionUser(c);
  if (!user) {
    return c.json({ error: '请先登录' }, 401);
  }

  let body: Record<string, unknown>;
  try {
    const parsed = await c.req.json();
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return c.json({ error: '请求体格式无效' }, 400);
    }
    body = parsed as Record<string, unknown>;
  } catch {
    return c.json({ error: '请求体格式无效' }, 400);
  }

  const rawPayload = body.payload !== undefined ? body.payload : body;
  const validated = validateDraftPayloadForCloud(rawPayload);
  if (!validated.ok) {
    return c.json(
      { error: validated.error },
      validated.code === 'too_large' ? 413 : 400,
    );
  }

  let id: string;
  if (body.id !== undefined && body.id !== null && body.id !== '') {
    const cleanId = sanitizeDraftId(body.id);
    if (!cleanId) {
      return c.json({ error: '草稿 ID 格式无效' }, 400);
    }
    id = cleanId;
  } else {
    id = crypto.randomUUID();
  }

  const nowIso = new Date().toISOString();
  const deviceLabel = resolveDraftDeviceLabel(c, body.deviceLabel);

  try {
    await c.env.DB.prepare(
      `INSERT INTO user_post_drafts
         (id, user_id, payload_json, revision, device_label, created_at, updated_at)
       VALUES (?, ?, ?, 1, ?, ?, ?)`,
    )
      .bind(id, user.id, validated.payloadJson, deviceLabel, nowIso, nowIso)
      .run();
  } catch {
    const existing = await c.env.DB.prepare(
      `SELECT id, user_id, payload_json, revision, device_label, created_at, updated_at
       FROM user_post_drafts
       WHERE user_id = ? AND id = ?
       LIMIT 1`,
    )
      .bind(user.id, id)
      .first<UserPostDraftRow>();

    if (existing) {
      const existingDto = mapDraftRow(existing);
      return c.json(
        {
          error: '该草稿已存在于云端，请确认如何处理冲突',
          conflict: true,
          draft: existingDto,
        },
        409,
      );
    }
    throw new Error('Failed to create post draft');
  }

  await enforceUserDraftLimit(c.env.DB, user.id);

  const createdRow: UserPostDraftRow = {
    id,
    user_id: user.id,
    payload_json: validated.payloadJson,
    revision: 1,
    device_label: deviceLabel,
    created_at: nowIso,
    updated_at: nowIso,
  };

  return c.json(
    {
      ok: true,
      draft: mapDraftRow(createdRow),
      maxLimit: MAX_SAVED_DRAFTS,
    },
    201,
  );
});

draftRoutes.post('/migrate', async (c) => {
  setPrivateNoStoreHeaders(c);

  const user = await getSessionUser(c);
  if (!user) {
    return c.json({ error: '请先登录' }, 401);
  }

  let body: Record<string, unknown>;
  try {
    const parsed = await c.req.json();
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return c.json({ error: '请求体格式无效' }, 400);
    }
    body = parsed as Record<string, unknown>;
  } catch {
    return c.json({ error: '请求体格式无效' }, 400);
  }

  if (!Array.isArray(body.drafts)) {
    return c.json({ error: '缺少待迁移的草稿列表' }, 400);
  }

  const fallbackDeviceLabel = resolveDraftDeviceLabel(c, body.deviceLabel);
  const nowIso = new Date().toISOString();

  interface PreparedMigrationItem {
    id: string;
    payloadJson: string;
    deviceLabel: string;
    updatedAtMs: number;
    updatedAtIso: string;
  }

  const deduped = new Map<string, PreparedMigrationItem>();
  let skippedCount = 0;

  for (const rawItem of body.drafts) {
    if (!rawItem || typeof rawItem !== 'object' || Array.isArray(rawItem)) {
      skippedCount += 1;
      continue;
    }
    const rec = rawItem as Record<string, unknown>;
    const rawPayload = rec.payload !== undefined ? rec.payload : rec;
    const validated = validateDraftPayloadForCloud(rawPayload);
    if (!validated.ok) {
      skippedCount += 1;
      continue;
    }

    const id = sanitizeDraftId(rec.id) ?? crypto.randomUUID();
    const rawUpdatedMs =
      typeof rec.updatedAt === 'number' && Number.isFinite(rec.updatedAt)
        ? rec.updatedAt
        : validated.payload.updatedAt;
    const updatedAtIso = resolveIsoTimestampFromMs(rawUpdatedMs, nowIso);
    const updatedAtMs = Date.parse(updatedAtIso) || Date.now();
    const itemDeviceLabel =
      sanitizeDraftDeviceLabel(rec.deviceLabel) || fallbackDeviceLabel;

    const prev = deduped.get(id);
    if (!prev || updatedAtMs > prev.updatedAtMs) {
      deduped.set(id, {
        id,
        payloadJson: validated.payloadJson,
        deviceLabel: itemDeviceLabel,
        updatedAtMs,
        updatedAtIso,
      });
    }
  }

  const candidates = Array.from(deduped.values())
    .sort((a, b) => b.updatedAtMs - a.updatedAtMs)
    .slice(0, MAX_SAVED_DRAFTS);

  let importedCount = 0;
  for (const item of candidates) {
    const insertRes = await c.env.DB.prepare(
      `INSERT OR IGNORE INTO user_post_drafts
         (id, user_id, payload_json, revision, device_label, created_at, updated_at)
       VALUES (?, ?, ?, 1, ?, ?, ?)`,
    )
      .bind(
        item.id,
        user.id,
        item.payloadJson,
        item.deviceLabel,
        item.updatedAtIso,
        item.updatedAtIso,
      )
      .run();
    if (Number(insertRes.meta?.changes ?? 0) > 0) {
      importedCount += 1;
    }
  }

  if (importedCount > 0) {
    await enforceUserDraftLimit(c.env.DB, user.id);
  }

  const drafts = await listUserDrafts(c.env.DB, user.id);
  return c.json({
    ok: true,
    importedCount,
    skippedCount,
    drafts,
    total: drafts.length,
    maxLimit: MAX_SAVED_DRAFTS,
  });
});

draftRoutes.put('/:id', async (c) => {
  setPrivateNoStoreHeaders(c);

  const user = await getSessionUser(c);
  if (!user) {
    return c.json({ error: '请先登录' }, 401);
  }

  const id = sanitizeDraftId(c.req.param('id'));
  if (!id) {
    return c.json({ error: '草稿 ID 格式无效' }, 400);
  }

  let body: Record<string, unknown>;
  try {
    const parsed = await c.req.json();
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return c.json({ error: '请求体格式无效' }, 400);
    }
    body = parsed as Record<string, unknown>;
  } catch {
    return c.json({ error: '请求体格式无效' }, 400);
  }

  const expectedRevision = body.expectedRevision;
  if (
    typeof expectedRevision !== 'number' ||
    !Number.isInteger(expectedRevision) ||
    expectedRevision < 1
  ) {
    return c.json({ error: '缺少有效的草稿版本号 expectedRevision' }, 400);
  }

  const rawPayload = body.payload !== undefined ? body.payload : body;
  const validated = validateDraftPayloadForCloud(rawPayload);
  if (!validated.ok) {
    return c.json(
      { error: validated.error },
      validated.code === 'too_large' ? 413 : 400,
    );
  }

  const nowIso = new Date().toISOString();
  const deviceLabel = resolveDraftDeviceLabel(c, body.deviceLabel);

  const updateRes = await c.env.DB.prepare(
    `UPDATE user_post_drafts
     SET payload_json = ?, revision = revision + 1, device_label = ?, updated_at = ?
     WHERE user_id = ? AND id = ? AND revision = ?`,
  )
    .bind(
      validated.payloadJson,
      deviceLabel,
      nowIso,
      user.id,
      id,
      expectedRevision,
    )
    .run();

  const changes = Number(updateRes.meta?.changes ?? 0);
  if (changes === 0) {
    const latest = await c.env.DB.prepare(
      `SELECT id, user_id, payload_json, revision, device_label, created_at, updated_at
       FROM user_post_drafts
       WHERE user_id = ? AND id = ?
       LIMIT 1`,
    )
      .bind(user.id, id)
      .first<UserPostDraftRow>();

    if (!latest) {
      return c.json({ error: '未找到该草稿' }, 404);
    }

    return c.json(
      {
        error: '该草稿已在其他设备更新，请确认如何处理冲突',
        conflict: true,
        draft: mapDraftRow(latest),
      },
      409,
    );
  }

  const updated = await c.env.DB.prepare(
    `SELECT id, user_id, payload_json, revision, device_label, created_at, updated_at
     FROM user_post_drafts
     WHERE user_id = ? AND id = ?
     LIMIT 1`,
  )
    .bind(user.id, id)
    .first<UserPostDraftRow>();

  return c.json({
    ok: true,
    draft: updated ? mapDraftRow(updated) : null,
  });
});

draftRoutes.delete('/:id', async (c) => {
  setPrivateNoStoreHeaders(c);

  const user = await getSessionUser(c);
  if (!user) {
    return c.json({ error: '请先登录' }, 401);
  }

  const id = sanitizeDraftId(c.req.param('id'));
  if (!id) {
    return c.json({ error: '草稿 ID 格式无效' }, 400);
  }

  const deleteRes = await c.env.DB.prepare(
    'DELETE FROM user_post_drafts WHERE id = ? AND user_id = ?',
  )
    .bind(id, user.id)
    .run();

  const changes = Number(deleteRes.meta?.changes ?? 0);
  if (changes === 0) {
    return c.json({ error: '未找到该草稿' }, 404);
  }

  return c.json({ ok: true, id });
});
