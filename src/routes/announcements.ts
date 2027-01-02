import { type Context, Hono } from 'hono';
import { getCookie } from 'hono/cookie';
import {
  normalizeAnnouncementTone,
  type SiteAnnouncementTone,
} from '../../shared/site-announcements';
import { USER_SESSION_COOKIE, USER_SESSION_VAULT_COOKIE } from '../lib/cookies';
import { withPublicApiCache } from '../lib/public-api-cache';
import type { AppEnv } from '../types';
import { getSessionUser } from './auth';

const ANNOUNCEMENTS_GUEST_CACHE_TTL_SECONDS = 30;
const ANNOUNCEMENTS_GUEST_CACHE_SWR_SECONDS = 60;
const ANNOUNCEMENTS_GUEST_CACHE_CONTROL =
  'public, s-maxage=30, stale-while-revalidate=60';
const ANNOUNCEMENTS_PRIVATE_CACHE_CONTROL = 'private, no-store';

function hasSessionCookies(c: Context<AppEnv>): boolean {
  return Boolean(
    getCookie(c, USER_SESSION_COOKIE) ||
      getCookie(c, USER_SESSION_VAULT_COOKIE),
  );
}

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

async function queryActiveAnnouncements(
  db: AppEnv['Bindings']['DB'],
  nowIso: string,
): Promise<ActiveAnnouncementRow[]> {
  const activeResult = await db
    .prepare(
      `SELECT id, title, content, tone, starts_at, ends_at, created_at, updated_at
       FROM site_announcements
       WHERE is_published = 1
         AND (starts_at IS NULL OR starts_at <= ?)
         AND (ends_at IS NULL OR ends_at > ?)
       ORDER BY COALESCE(starts_at, created_at) DESC, created_at DESC, id DESC`,
    )
    .bind(nowIso, nowIso)
    .all<ActiveAnnouncementRow>();

  return activeResult.results ?? [];
}

function mapAnnouncementRow(
  row: ActiveAnnouncementRow,
  dismissed: boolean,
): PublicSiteAnnouncementItem {
  return {
    id: row.id,
    title: row.title,
    content: row.content,
    tone: normalizeAnnouncementTone(row.tone),
    startsAt: row.starts_at,
    endsAt: row.ends_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    dismissed,
  };
}

export const announcementRoutes = new Hono<AppEnv>();

announcementRoutes.get('/', async (c) => {
  if (!hasSessionCookies(c)) {
    return withPublicApiCache(
      c,
      {
        prefix: 'announcements:list',
        routePath: '/api/announcements',
        ttlSeconds: ANNOUNCEMENTS_GUEST_CACHE_TTL_SECONDS,
        swrSeconds: ANNOUNCEMENTS_GUEST_CACHE_SWR_SECONDS,
        cacheControl: ANNOUNCEMENTS_GUEST_CACHE_CONTROL,
        vary: 'Cookie',
      },
      async () => {
        const nowIso = new Date().toISOString();
        const rows = await queryActiveAnnouncements(c.env.DB, nowIso);
        const announcements: PublicSiteAnnouncementItem[] = rows.map((row) =>
          mapAnnouncementRow(row, false),
        );
        c.header('Cache-Control', ANNOUNCEMENTS_GUEST_CACHE_CONTROL);
        c.header('Vary', 'Cookie');
        return c.json({ announcements });
      },
    );
  }

  const nowIso = new Date().toISOString();
  const [user, rows] = await Promise.all([
    getSessionUser(c),
    queryActiveAnnouncements(c.env.DB, nowIso),
  ]);

  c.header('Cache-Control', ANNOUNCEMENTS_PRIVATE_CACHE_CONTROL);
  c.header('Vary', 'Cookie');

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

  const announcements: PublicSiteAnnouncementItem[] = rows.map((row) =>
    mapAnnouncementRow(row, user ? dismissedIds.has(row.id) : false),
  );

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
