import { Hono } from 'hono';
import { projectProtectedContent } from '../lib/content-protection';
import type { AppEnv } from '../types';
import { getSessionUser } from './auth';

export const safetyRoutes = new Hono<AppEnv>();

interface MutedThreadRow {
  root_post_id: string;
  muted_at: string;
  post_id: string | null;
  post_content: string | null;
  post_image_url: string | null;
  post_content_warning: string | null;
  post_is_sensitive: number | null;
  post_created_at: string | null;
  thread_count: number | null;
  author_id: string | null;
  author_nickname: string | null;
  author_avatar_seed: string | null;
  author_avatar_url: string | null;
  author_is_official: number | null;
  author_official_badge: string | null;
}

safetyRoutes.get('/muted-threads', async (c) => {
  const user = await getSessionUser(c);
  if (!user) {
    return c.json({ error: '请先登录' }, 401);
  }

  const limitRaw = c.req.query('limit');
  const offsetRaw = c.req.query('offset');
  const limit = limitRaw !== undefined ? Number(limitRaw) : 20;
  const offset = offsetRaw !== undefined ? Number(offsetRaw) : 0;

  if (
    limitRaw === '' ||
    offsetRaw === '' ||
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > 50 ||
    !Number.isInteger(offset) ||
    offset < 0
  ) {
    return c.json({ error: '分页参数无效' }, 400);
  }

  const countStmt = c.env.DB.prepare(
    `SELECT COUNT(*) AS total
     FROM user_muted_threads umt
     JOIN posts p ON p.id = umt.root_post_id
     WHERE umt.user_id = ?`,
  ).bind(user.id);

  const listStmt = c.env.DB.prepare(
    `SELECT umt.root_post_id,
            umt.created_at AS muted_at,
            p.id AS post_id,
            SUBSTR(LTRIM(p.content, ' ' || CHAR(9) || CHAR(10) || CHAR(13)), 1, 240) AS post_content,
            p.image_url AS post_image_url,
            COALESCE(p.content_warning, '') AS post_content_warning,
            COALESCE(p.is_sensitive, 0) AS post_is_sensitive,
            p.created_at AS post_created_at,
            CASE
              WHEN p.thread_root_id IS NOT NULL THEN (
                SELECT COUNT(*) FROM posts pt_cnt WHERE pt_cnt.thread_root_id = p.thread_root_id
              )
              ELSE 1
            END AS thread_count,
            u.id AS author_id,
            u.nickname AS author_nickname,
            u.avatar_seed AS author_avatar_seed,
            COALESCE(up.avatar_url, '') AS author_avatar_url,
            CASE WHEN oa.user_id IS NOT NULL THEN 1 ELSE 0 END AS author_is_official,
            COALESCE(oa.badge_label, '') AS author_official_badge
     FROM user_muted_threads umt
     JOIN posts p ON p.id = umt.root_post_id
     JOIN users u ON u.id = p.author_id
     LEFT JOIN user_profiles up ON up.user_id = u.id
     LEFT JOIN official_accounts oa ON oa.user_id = u.id
     WHERE umt.user_id = ?
     ORDER BY umt.created_at DESC, umt.root_post_id DESC
     LIMIT ? OFFSET ?`,
  ).bind(user.id, limit, offset);

  const [countRes, listRes] = await c.env.DB.batch([countStmt, listStmt]);
  const total = Number(
    (countRes.results?.[0] as { total: number } | undefined)?.total ?? 0,
  );
  const rows = (listRes.results ?? []) as MutedThreadRow[];

  const threads = rows.map((row) => {
    const projection = projectProtectedContent({
      content: row.post_content ?? '',
      imageUrl: row.post_image_url,
      contentWarning: row.post_content_warning,
      isSensitive: row.post_is_sensitive,
      maxLength: 100,
    });
    const isOfficial = Boolean(row.author_is_official);
    return {
      rootPostId: row.root_post_id,
      mutedAt: row.muted_at,
      contentPreview: projection.summaryText,
      imageUrl: projection.imageUrl,
      ...(projection.hasContentWarning
        ? { contentWarning: projection.contentWarning }
        : {}),
      ...(projection.isSensitive ? { isSensitive: true } : {}),
      threadCount: Number(row.thread_count ?? 1),
      postCreatedAt: row.post_created_at ?? row.muted_at,
      author: {
        id: row.author_id ?? '',
        nickname: row.author_nickname ?? '未知用户',
        avatarSeed: row.author_avatar_seed ?? '',
        avatarUrl: row.author_avatar_url ?? '',
        isOfficial,
        ...(isOfficial
          ? { officialBadge: row.author_official_badge || '官方' }
          : {}),
      },
    };
  });

  return c.json({
    threads,
    total,
    hasMore: offset + threads.length < total,
  });
});

interface HiddenPostRow {
  post_id: string;
  hidden_at: string;
  post_content: string | null;
  post_image_url: string | null;
  post_content_warning: string | null;
  post_is_sensitive: number | null;
  post_created_at: string | null;
  author_id: string | null;
  author_nickname: string | null;
  author_avatar_seed: string | null;
  author_avatar_url: string | null;
  author_is_official: number | null;
  author_official_badge: string | null;
}

safetyRoutes.get('/hidden-posts', async (c) => {
  const user = await getSessionUser(c);
  if (!user) {
    return c.json({ error: '请先登录' }, 401);
  }

  const limitRaw = c.req.query('limit');
  const offsetRaw = c.req.query('offset');
  const limit = limitRaw !== undefined ? Number(limitRaw) : 20;
  const offset = offsetRaw !== undefined ? Number(offsetRaw) : 0;

  if (
    limitRaw === '' ||
    offsetRaw === '' ||
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > 50 ||
    !Number.isInteger(offset) ||
    offset < 0
  ) {
    return c.json({ error: '分页参数无效' }, 400);
  }

  const countStmt = c.env.DB.prepare(
    `SELECT COUNT(*) AS total
     FROM user_hidden_posts uhp
     JOIN posts p ON p.id = uhp.post_id
     WHERE uhp.user_id = ?`,
  ).bind(user.id);

  const listStmt = c.env.DB.prepare(
    `SELECT uhp.post_id,
            uhp.created_at AS hidden_at,
            SUBSTR(LTRIM(p.content, ' ' || CHAR(9) || CHAR(10) || CHAR(13)), 1, 240) AS post_content,
            p.image_url AS post_image_url,
            COALESCE(p.content_warning, '') AS post_content_warning,
            COALESCE(p.is_sensitive, 0) AS post_is_sensitive,
            p.created_at AS post_created_at,
            u.id AS author_id,
            u.nickname AS author_nickname,
            u.avatar_seed AS author_avatar_seed,
            COALESCE(up.avatar_url, '') AS author_avatar_url,
            CASE WHEN oa.user_id IS NOT NULL THEN 1 ELSE 0 END AS author_is_official,
            COALESCE(oa.badge_label, '') AS author_official_badge
     FROM user_hidden_posts uhp
     JOIN posts p ON p.id = uhp.post_id
     JOIN users u ON u.id = p.author_id
     LEFT JOIN user_profiles up ON up.user_id = u.id
     LEFT JOIN official_accounts oa ON oa.user_id = u.id
     WHERE uhp.user_id = ?
     ORDER BY uhp.created_at DESC, uhp.post_id DESC
     LIMIT ? OFFSET ?`,
  ).bind(user.id, limit, offset);

  const [countRes, listRes] = await c.env.DB.batch([countStmt, listStmt]);
  const total = Number(
    (countRes.results?.[0] as { total: number } | undefined)?.total ?? 0,
  );
  const rows = (listRes.results ?? []) as HiddenPostRow[];

  const posts = rows.map((row) => {
    const projection = projectProtectedContent({
      content: row.post_content ?? '',
      imageUrl: row.post_image_url,
      contentWarning: row.post_content_warning,
      isSensitive: row.post_is_sensitive,
      maxLength: 100,
    });
    const isOfficial = Boolean(row.author_is_official);
    return {
      postId: row.post_id,
      hiddenAt: row.hidden_at,
      contentPreview: projection.summaryText,
      imageUrl: projection.imageUrl,
      ...(projection.hasContentWarning
        ? { contentWarning: projection.contentWarning }
        : {}),
      ...(projection.isSensitive ? { isSensitive: true } : {}),
      postCreatedAt: row.post_created_at ?? row.hidden_at,
      author: {
        id: row.author_id ?? '',
        nickname: row.author_nickname ?? '未知用户',
        avatarSeed: row.author_avatar_seed ?? '',
        avatarUrl: row.author_avatar_url ?? '',
        isOfficial,
        ...(isOfficial
          ? { officialBadge: row.author_official_badge || '官方' }
          : {}),
      },
    };
  });

  return c.json({
    posts,
    total,
    hasMore: offset + posts.length < total,
  });
});
