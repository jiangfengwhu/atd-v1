import type { D1Database } from '@cloudflare/workers-types';
import { Hono } from 'hono';
import {
  CORE_READING_MARKER_TIMELINES,
  compareReadingPositions,
  isValidReadingMarkerTimeline,
  MAX_MARKER_ID_LENGTH,
  normalizeMarkerIsoTimestamp,
  type ReadingMarker,
  type ReadingMarkersMap,
  type ReadingMarkerTimeline,
} from '../../shared/reading-markers';
import type { AppEnv } from '../types';
import { getSessionUser } from './auth';

interface ReadingMarkerRow {
  user_id: string;
  timeline: string;
  last_read_id: string;
  last_read_at: string;
  version: number;
  updated_at: string;
}

function rowToMarker(row: ReadingMarkerRow): ReadingMarker {
  return {
    last_read_id: row.last_read_id,
    last_read_at: row.last_read_at,
    version: Number(row.version) || 1,
    updated_at: row.updated_at,
  };
}

function parseRequestedTimelines(urlStr: string):
  | {
      ok: true;
      timelines: ReadingMarkerTimeline[];
    }
  | {
      ok: false;
      error: string;
    } {
  const url = new URL(urlStr);
  const rawValues: string[] = [];

  for (const val of url.searchParams.getAll('timeline[]')) {
    rawValues.push(val);
  }
  for (const val of url.searchParams.getAll('timeline')) {
    for (const part of val.split(',')) {
      if (part.trim()) {
        rawValues.push(part);
      }
    }
  }

  if (rawValues.length === 0) {
    return {
      ok: true,
      timelines: [...CORE_READING_MARKER_TIMELINES],
    };
  }

  const deduped: ReadingMarkerTimeline[] = [];
  const seen = new Set<string>();
  for (const raw of rawValues) {
    const trimmed = raw.trim();
    if (!trimmed) continue;
    if (!isValidReadingMarkerTimeline(trimmed)) {
      return {
        ok: false,
        error: `不支持的时间线维度: ${trimmed}`,
      };
    }
    if (!seen.has(trimmed)) {
      seen.add(trimmed);
      deduped.push(trimmed);
    }
  }

  if (deduped.length === 0) {
    return {
      ok: true,
      timelines: [...CORE_READING_MARKER_TIMELINES],
    };
  }

  if (deduped.length > 20) {
    return {
      ok: false,
      error: '单次最多查询 20 个阅读标记维度',
    };
  }

  return { ok: true, timelines: deduped };
}

async function resolveFallbackLastReadAt(
  db: D1Database,
  userId: string,
  timeline: ReadingMarkerTimeline,
  lastReadId: string,
  nowIso: string,
): Promise<string> {
  if (timeline === 'notifications') {
    const row = await db
      .prepare(
        'SELECT created_at FROM notifications WHERE id = ? AND recipient_id = ? LIMIT 1',
      )
      .bind(lastReadId, userId)
      .first<{ created_at: string }>();
    const normalized = row?.created_at
      ? normalizeMarkerIsoTimestamp(row.created_at)
      : null;
    return normalized ?? nowIso;
  }

  const row = await db
    .prepare('SELECT created_at FROM posts WHERE id = ? LIMIT 1')
    .bind(lastReadId)
    .first<{ created_at: string }>();
  const normalized = row?.created_at
    ? normalizeMarkerIsoTimestamp(row.created_at)
    : null;
  return normalized ?? nowIso;
}

interface ParsedMarkerUpdateEntry {
  timeline: ReadingMarkerTimeline;
  lastReadId: string;
  lastReadAt: string | null;
  expectedVersion: number | null;
  reset: boolean;
}

function parseMarkerUpdatePayload(
  rawBody: unknown,
):
  | { ok: true; entries: ParsedMarkerUpdateEntry[] }
  | { ok: false; error: string } {
  if (!rawBody || typeof rawBody !== 'object' || Array.isArray(rawBody)) {
    return { ok: false, error: '请求体必须为 JSON 对象' };
  }

  const entries: ParsedMarkerUpdateEntry[] = [];
  const rawRecord = rawBody as Record<string, unknown>;
  const keys = Object.keys(rawRecord);

  if (keys.length === 0) {
    return { ok: false, error: '请至少提供一个时间线阅读标记' };
  }
  if (keys.length > 20) {
    return { ok: false, error: '单次最多更新 20 个阅读标记维度' };
  }

  for (const key of keys) {
    const timeline = key.trim();
    if (!isValidReadingMarkerTimeline(timeline)) {
      return { ok: false, error: `不支持的时间线维度: ${timeline}` };
    }

    const value = rawRecord[key];
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      return { ok: false, error: `时间线 ${timeline} 的标记参数无效` };
    }

    const item = value as Record<string, unknown>;
    const rawId = item.last_read_id ?? item.lastReadId;
    if (typeof rawId !== 'string') {
      return { ok: false, error: `时间线 ${timeline} 缺少 last_read_id` };
    }
    const lastReadId = rawId.trim();
    if (!lastReadId || lastReadId.length > MAX_MARKER_ID_LENGTH) {
      return { ok: false, error: `时间线 ${timeline} 的 last_read_id 无效` };
    }

    const rawAt = item.last_read_at ?? item.lastReadAt;
    let lastReadAt: string | null = null;
    if (rawAt !== undefined && rawAt !== null && rawAt !== '') {
      const normalized = normalizeMarkerIsoTimestamp(rawAt);
      if (!normalized) {
        return {
          ok: false,
          error: `时间线 ${timeline} 的 last_read_at 时间格式无效`,
        };
      }
      lastReadAt = normalized;
    }

    let expectedVersion: number | null = null;
    if (item.version !== undefined && item.version !== null) {
      const parsedVersion = Number(item.version);
      if (!Number.isInteger(parsedVersion) || parsedVersion < 0) {
        return {
          ok: false,
          error: `时间线 ${timeline} 的 version 参数无效`,
        };
      }
      expectedVersion = parsedVersion;
    }

    const reset = item.reset === true;

    entries.push({
      timeline,
      lastReadId,
      lastReadAt,
      expectedVersion,
      reset,
    });
  }

  return { ok: true, entries };
}

async function upsertReadingMarker(
  db: D1Database,
  userId: string,
  entry: ParsedMarkerUpdateEntry,
  nowIso: string,
): Promise<ReadingMarker> {
  const effectiveLastReadAt =
    entry.lastReadAt ??
    (await resolveFallbackLastReadAt(
      db,
      userId,
      entry.timeline,
      entry.lastReadId,
      nowIso,
    ));

  const readExisting = () =>
    db
      .prepare(
        `SELECT user_id, timeline, last_read_id, last_read_at, version, updated_at
         FROM user_reading_markers
         WHERE user_id = ? AND timeline = ?
         LIMIT 1`,
      )
      .bind(userId, entry.timeline)
      .first<ReadingMarkerRow>();

  let existing = await readExisting();

  if (!existing) {
    const insertRes = await db
      .prepare(
        `INSERT INTO user_reading_markers (user_id, timeline, last_read_id, last_read_at, version, updated_at)
         VALUES (?, ?, ?, ?, 1, ?)
         ON CONFLICT(user_id, timeline) DO NOTHING`,
      )
      .bind(
        userId,
        entry.timeline,
        entry.lastReadId,
        effectiveLastReadAt,
        nowIso,
      )
      .run();

    if ((insertRes.meta?.changes ?? 0) > 0) {
      return {
        last_read_id: entry.lastReadId,
        last_read_at: effectiveLastReadAt,
        version: 1,
        updated_at: nowIso,
      };
    }

    existing = await readExisting();
    if (!existing) {
      return {
        last_read_id: entry.lastReadId,
        last_read_at: effectiveLastReadAt,
        version: 1,
        updated_at: nowIso,
      };
    }
  }

  const currentVersion = Number(existing.version) || 1;

  // Optimistic lock check: never let a stale tab overwrite a newer server version.
  if (
    entry.expectedVersion !== null &&
    entry.expectedVersion < currentVersion
  ) {
    return rowToMarker(existing);
  }

  // Monotonic progression guard unless explicit reset with up-to-date version.
  if (!entry.reset) {
    if (existing.last_read_id === entry.lastReadId) {
      return rowToMarker(existing);
    }
    const cmp = compareReadingPositions(
      { lastReadAt: effectiveLastReadAt, lastReadId: entry.lastReadId },
      { lastReadAt: existing.last_read_at, lastReadId: existing.last_read_id },
    );
    if (cmp <= 0) {
      return rowToMarker(existing);
    }
  }

  const updateRes = await db
    .prepare(
      `UPDATE user_reading_markers
       SET last_read_id = ?, last_read_at = ?, version = version + 1, updated_at = ?
       WHERE user_id = ? AND timeline = ? AND version = ?`,
    )
    .bind(
      entry.lastReadId,
      effectiveLastReadAt,
      nowIso,
      userId,
      entry.timeline,
      currentVersion,
    )
    .run();

  if ((updateRes.meta?.changes ?? 0) > 0) {
    return {
      last_read_id: entry.lastReadId,
      last_read_at: effectiveLastReadAt,
      version: currentVersion + 1,
      updated_at: nowIso,
    };
  }

  // Concurrent update won the optimistic lock race; return the latest persisted row.
  const latest = await readExisting();
  return latest
    ? rowToMarker(latest)
    : {
        last_read_id: entry.lastReadId,
        last_read_at: effectiveLastReadAt,
        version: currentVersion,
        updated_at: nowIso,
      };
}

export const markerRoutes = new Hono<AppEnv>();

markerRoutes.get('/', async (c) => {
  const user = await getSessionUser(c);
  if (!user) {
    return c.json({ error: '请先登录' }, 401);
  }

  const parsed = parseRequestedTimelines(c.req.url);
  if (!parsed.ok) {
    return c.json({ error: parsed.error }, 400);
  }

  const placeholders = parsed.timelines.map(() => '?').join(', ');
  const result = await c.env.DB.prepare(
    `SELECT user_id, timeline, last_read_id, last_read_at, version, updated_at
     FROM user_reading_markers
     WHERE user_id = ? AND timeline IN (${placeholders})`,
  )
    .bind(user.id, ...parsed.timelines)
    .all<ReadingMarkerRow>();

  const markers: ReadingMarkersMap = {};
  for (const row of result.results ?? []) {
    markers[row.timeline] = rowToMarker(row);
  }

  c.header('Cache-Control', 'private, no-store');
  return c.json(markers);
});

markerRoutes.post('/', async (c) => {
  const user = await getSessionUser(c);
  if (!user) {
    return c.json({ error: '请先登录' }, 401);
  }

  let rawBody: unknown;
  try {
    const rawText = await c.req.text();
    rawBody = rawText ? JSON.parse(rawText) : null;
  } catch {
    return c.json({ error: '请求体 JSON 格式无效' }, 400);
  }

  const parsed = parseMarkerUpdatePayload(rawBody);
  if (!parsed.ok) {
    return c.json({ error: parsed.error }, 400);
  }

  const nowIso = new Date().toISOString();
  const updated: ReadingMarkersMap = {};
  for (const entry of parsed.entries) {
    updated[entry.timeline] = await upsertReadingMarker(
      c.env.DB,
      user.id,
      entry,
      nowIso,
    );
  }

  c.header('Cache-Control', 'private, no-store');
  return c.json(updated);
});
