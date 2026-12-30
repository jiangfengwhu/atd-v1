import { Hono } from 'hono';
import {
  normalizeAnnouncementTone,
  type SiteAnnouncementTone,
} from '../../shared/site-announcements';
import type { AppEnv } from '../types';
import { getSessionUser } from './auth';

interface ActiveAnnouncementRow {
  id: string;
  title: string;
  content: string;
  tone: string;
  starts_at: string | null;
  ends_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface PublicSiteAnnouncementItem {
  id: string;
  title: string;
  content: string;
  tone: SiteAnnouncementTone;
  startsAt: string | null;
  endsAt: string | null;
  createdAt: string;
  updatedAt: string;
  dismissed: boolean;
}

export const announcementRoutes = new Hono<AppEnv>();

announcementRoutes.get('/', async (c) => {
  const nowIso = new Date().toISOString();
  const [user, activeResult] = await Promise.all([
    getSessionUser(c),
    c.env.DB.prepare(
      `SELECT id, title, content, tone, starts_at, ends_at, created_at, updated_at
       FROM site_announcements
       WHERE is_published = 1
         AND (starts_at IS NULL OR starts_at <= ?)
         AND (ends_at IS NULL OR ends_at > ?)
       ORDER BY COALESCE(starts_at, created_at) DESC, created_at DESC, id DESC`,
    )
      .bind(nowIso, nowIso)
      .all<ActiveAnnouncementRow>(),
  ]);

  const rows = activeResult.results ?? [];
  c.header('Cache-Control', 'private, no-store');

  if (rows.length === 0) {
    return c.json({ announcements: [] as PublicSiteAnnouncementItem[] });
  }

  const dismissedIds = new Set<string>();
  if (user) {
    const placeholders = rows.map(() => '?').join(', ');
    const dismissedRows = await c.env.DB.prepare(
      `SELECT announcement_id
       FROM user_announcement_dismissals
       WHERE user_id = ? AND announcement_id IN (${placeholders})`,
    )
      .bind(user.id, ...rows.map((row) => row.id))
      .all<{ announcement_id: string }>();

    for (const item of dismissedRows.results ?? []) {
      dismissedIds.add(item.announcement_id);
    }
  }

  const announcements: PublicSiteAnnouncementItem[] = rows.map((row) => ({
    id: row.id,
    title: row.title,
    content: row.content,
    tone: normalizeAnnouncementTone(row.tone),
    startsAt: row.starts_at,
    endsAt: row.ends_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    dismissed: user ? dismissedIds.has(row.id) : false,
  }));

  return c.json({ announcements });
});

announcementRoutes.post('/:id/dismiss', async (c) => {
  const user = await getSessionUser(c);
  if (!user) {
    return c.json({ error: '请先登录' }, 401);
  }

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

  const nowIso = new Date().toISOString();
  await c.env.DB.prepare(
    `INSERT OR IGNORE INTO user_announcement_dismissals (user_id, announcement_id, dismissed_at)
     VALUES (?, ?, ?)`,
  )
    .bind(user.id, announcementId, nowIso)
    .run();

  return c.json({ ok: true, id: announcementId, dismissed: true });
});
