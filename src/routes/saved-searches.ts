import { Hono } from 'hono';
import {
  buildSavedSearchNormalizedKey,
  hasSearchCriteria,
  MAX_SAVED_SEARCHES,
  sanitizeSavedSearchLabel,
  sanitizeSearchCriteria,
} from '../../shared/saved-searches';
import { buildRemoveHomePinnedTabStatement } from '../lib/home-pinned-tabs';
import type { AppEnv } from '../types';
import { getSessionUser } from './auth';

interface SavedSearchRow {
  id: string;
  user_id: string;
  query: string;
  author: string;
  since: string;
  until: string;
  lang: string;
  has_filter?: string;
  exclude_filter?: string;
  mentions_filter?: string;
  domain_filter?: string;
  label: string;
  normalized_key: string;
  created_at: string;
  updated_at: string;
}

export interface SavedSearchDto {
  id: string;
  query: string;
  author: string;
  since: string;
  until: string;
  lang: string;
  has: string;
  exclude: string;
  mentions: string;
  domain: string;
  label: string;
  normalizedKey: string;
  createdAt: string;
  updatedAt: string;
}

function mapSavedSearchRow(row: SavedSearchRow): SavedSearchDto {
  return {
    id: row.id,
    query: row.query ?? '',
    author: row.author ?? '',
    since: row.since ?? '',
    until: row.until ?? '',
    lang: row.lang ?? '',
    has: row.has_filter ?? '',
    exclude: row.exclude_filter ?? '',
    mentions: row.mentions_filter ?? '',
    domain: row.domain_filter ?? '',
    label: row.label ?? '',
    normalizedKey: row.normalized_key,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export const savedSearchRoutes = new Hono<AppEnv>();

savedSearchRoutes.use('*', async (c, next) => {
  await next();
  c.header('Cache-Control', 'private, no-store');
  c.header('Vary', 'Cookie');
});

savedSearchRoutes.get('/', async (c) => {
  c.header('Cache-Control', 'private, no-store');
  c.header('Vary', 'Cookie');

  const user = await getSessionUser(c);
  if (!user) {
    return c.json({ error: '请先登录' }, 401);
  }

  const listRes = await c.env.DB.prepare(
    `SELECT id, user_id, query, author, since, until, lang, has_filter, exclude_filter, mentions_filter, domain_filter, label, normalized_key, created_at, updated_at
     FROM user_saved_searches
     WHERE user_id = ?
     ORDER BY updated_at DESC, created_at DESC
     LIMIT ?`,
  )
    .bind(user.id, MAX_SAVED_SEARCHES)
    .all<SavedSearchRow>();

  const rows = listRes.results ?? [];

  return c.json({
    savedSearches: rows.map(mapSavedSearchRow),
    total: rows.length,
    maxLimit: MAX_SAVED_SEARCHES,
  });
});

savedSearchRoutes.post('/', async (c) => {
  c.header('Cache-Control', 'private, no-store');
  c.header('Vary', 'Cookie');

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

  const criteria = sanitizeSearchCriteria({
    query: typeof body.query === 'string' ? body.query : '',
    author: typeof body.author === 'string' ? body.author : '',
    since: typeof body.since === 'string' ? body.since : '',
    until: typeof body.until === 'string' ? body.until : '',
    lang: typeof body.lang === 'string' ? body.lang : '',
    has: typeof body.has === 'string' ? body.has : '',
    exclude: typeof body.exclude === 'string' ? body.exclude : '',
    mentions: typeof body.mentions === 'string' ? body.mentions : '',
    domain: typeof body.domain === 'string' ? body.domain : '',
  });

  if (!hasSearchCriteria(criteria)) {
    return c.json({ error: '请先输入搜索关键词或设置筛选条件' }, 400);
  }

  const hasExplicitLabel = typeof body.label === 'string';
  const nextLabel = hasExplicitLabel
    ? sanitizeSavedSearchLabel(body.label)
    : '';
  const normalizedKey = buildSavedSearchNormalizedKey(criteria);
  const nowIso = new Date().toISOString();

  const [existingRes, countRes] = await c.env.DB.batch([
    c.env.DB.prepare(
      `SELECT id, user_id, query, author, since, until, lang, has_filter, exclude_filter, mentions_filter, domain_filter, label, normalized_key, created_at, updated_at
       FROM user_saved_searches
       WHERE user_id = ? AND normalized_key = ?
       LIMIT 1`,
    ).bind(user.id, normalizedKey),
    c.env.DB.prepare(
      'SELECT COUNT(*) AS total FROM user_saved_searches WHERE user_id = ?',
    ).bind(user.id),
  ]);

  const existing = (existingRes.results?.[0] ?? null) as SavedSearchRow | null;
  const currentTotal = Number(
    (countRes.results?.[0] as { total: number } | undefined)?.total ?? 0,
  );

  if (existing) {
    const updatedLabel = hasExplicitLabel ? nextLabel : existing.label;
    await c.env.DB.prepare(
      `UPDATE user_saved_searches
       SET query = ?, author = ?, since = ?, until = ?, lang = ?, has_filter = ?, exclude_filter = ?, mentions_filter = ?, domain_filter = ?, label = ?, updated_at = ?
       WHERE id = ? AND user_id = ?`,
    )
      .bind(
        criteria.query,
        criteria.author,
        criteria.since,
        criteria.until,
        criteria.lang,
        criteria.has,
        criteria.exclude,
        criteria.mentions,
        criteria.domain,
        updatedLabel,
        nowIso,
        existing.id,
        user.id,
      )
      .run();

    return c.json({
      ok: true,
      alreadySaved: true,
      savedSearch: mapSavedSearchRow({
        ...existing,
        query: criteria.query,
        author: criteria.author,
        since: criteria.since,
        until: criteria.until,
        lang: criteria.lang,
        has_filter: criteria.has,
        exclude_filter: criteria.exclude,
        mentions_filter: criteria.mentions,
        domain_filter: criteria.domain,
        label: updatedLabel,
        updated_at: nowIso,
      }),
      total: currentTotal,
      maxLimit: MAX_SAVED_SEARCHES,
    });
  }

  if (currentTotal >= MAX_SAVED_SEARCHES) {
    return c.json(
      {
        error: `最多只能保存 ${MAX_SAVED_SEARCHES} 条搜索条件，请先删除部分已保存搜索`,
      },
      400,
    );
  }

  const id = crypto.randomUUID();
  try {
    await c.env.DB.prepare(
      `INSERT INTO user_saved_searches
         (id, user_id, query, author, since, until, lang, has_filter, exclude_filter, mentions_filter, domain_filter, label, normalized_key, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
      .bind(
        id,
        user.id,
        criteria.query,
        criteria.author,
        criteria.since,
        criteria.until,
        criteria.lang,
        criteria.has,
        criteria.exclude,
        criteria.mentions,
        criteria.domain,
        nextLabel,
        normalizedKey,
        nowIso,
        nowIso,
      )
      .run();
  } catch {
    // Handle concurrent insert race on (user_id, normalized_key)
    const raced = await c.env.DB.prepare(
      `SELECT id, user_id, query, author, since, until, lang, has_filter, exclude_filter, mentions_filter, domain_filter, label, normalized_key, created_at, updated_at
       FROM user_saved_searches
       WHERE user_id = ? AND normalized_key = ?
       LIMIT 1`,
    )
      .bind(user.id, normalizedKey)
      .first<SavedSearchRow>();

    if (raced) {
      return c.json({
        ok: true,
        alreadySaved: true,
        savedSearch: mapSavedSearchRow(raced),
        total: currentTotal,
        maxLimit: MAX_SAVED_SEARCHES,
      });
    }
    throw new Error('Failed to save search');
  }

  return c.json(
    {
      ok: true,
      alreadySaved: false,
      savedSearch: mapSavedSearchRow({
        id,
        user_id: user.id,
        query: criteria.query,
        author: criteria.author,
        since: criteria.since,
        until: criteria.until,
        lang: criteria.lang,
        has_filter: criteria.has,
        exclude_filter: criteria.exclude,
        mentions_filter: criteria.mentions,
        domain_filter: criteria.domain,
        label: nextLabel,
        normalized_key: normalizedKey,
        created_at: nowIso,
        updated_at: nowIso,
      }),
      total: currentTotal + 1,
      maxLimit: MAX_SAVED_SEARCHES,
    },
    201,
  );
});

savedSearchRoutes.delete('/:id', async (c) => {
  c.header('Cache-Control', 'private, no-store');
  c.header('Vary', 'Cookie');

  const user = await getSessionUser(c);
  if (!user) {
    return c.json({ error: '请先登录' }, 401);
  }

  const id = (c.req.param('id') ?? '').trim();
  if (!id) {
    return c.json({ error: '缺少已保存搜索 ID' }, 400);
  }

  const [deleteRes] = await c.env.DB.batch([
    c.env.DB.prepare(
      'DELETE FROM user_saved_searches WHERE id = ? AND user_id = ?',
    ).bind(id, user.id),
    buildRemoveHomePinnedTabStatement(c.env.DB, user.id, 'saved_search', id),
  ]);

  const changes = Number(deleteRes.meta?.changes ?? 0);
  if (changes === 0) {
    return c.json({ error: '未找到该已保存搜索' }, 404);
  }

  return c.json({ ok: true, id });
});
