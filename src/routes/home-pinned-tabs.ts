import type { D1PreparedStatement } from '@cloudflare/workers-types';
import { Hono } from 'hono';
import {
  type HomePinnedTabType,
  isValidHomePinnedTabType,
  MAX_HOME_PINNED_TABS,
  normalizeHomePinnedTargetId,
} from '../../shared/home-pinned-tabs';
import {
  canPinAdditionalHomeTab,
  queryHomePinnedTabsForUser,
} from '../lib/home-pinned-tabs';
import type { AppEnv } from '../types';
import { getSessionUser } from './auth';

export const homePinnedTabRoutes = new Hono<AppEnv>();

homePinnedTabRoutes.use('*', async (c, next) => {
  await next();
  c.header('Cache-Control', 'private, no-store');
  c.header('Vary', 'Cookie');
});

// GET /api/home-pinned-tabs - list user's unified home pinned tabs in global pin_order
homePinnedTabRoutes.get('/', async (c) => {
  c.header('Cache-Control', 'private, no-store');
  c.header('Vary', 'Cookie');

  const user = await getSessionUser(c);
  if (!user) {
    return c.json({ error: '请先登录' }, 401);
  }

  const { tabs } = await queryHomePinnedTabsForUser(c.env.DB, user.id);

  return c.json({
    tabs,
    total: tabs.length,
    maxLimit: MAX_HOME_PINNED_TABS,
  });
});

// POST /api/home-pinned-tabs - pin a list (owned/subscribed), followed topic, or saved search to home
homePinnedTabRoutes.post('/', async (c) => {
  c.header('Cache-Control', 'private, no-store');
  c.header('Vary', 'Cookie');

  const user = await getSessionUser(c);
  if (!user) {
    return c.json({ error: '请先登录' }, 401);
  }

  const body = await c.req
    .json<{ targetType?: unknown; targetId?: unknown }>()
    .catch(() => null);
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return c.json({ error: '请求体格式无效' }, 400);
  }

  if (!isValidHomePinnedTabType(body.targetType)) {
    return c.json({ error: '置顶标签类型无效' }, 400);
  }
  const targetType: HomePinnedTabType = body.targetType;
  const targetId = normalizeHomePinnedTargetId(targetType, body.targetId);
  if (!targetId) {
    return c.json({ error: '置顶目标标识无效' }, 400);
  }

  let listAccessMode: 'owner' | 'subscriber' | null = null;

  if (targetType === 'list') {
    const listRow = await c.env.DB.prepare(
      `SELECT ul.id, ul.owner_id, ul.visibility,
              sub.list_id AS sub_list_id,
              CASE WHEN EXISTS (
                SELECT 1 FROM user_blocks ub
                WHERE (ub.blocker_id = ? AND ub.blocked_id = ul.owner_id)
                   OR (ub.blocker_id = ul.owner_id AND ub.blocked_id = ?)
              ) THEN 1 ELSE 0 END AS is_blocked
       FROM user_lists ul
       JOIN users u ON u.id = ul.owner_id AND u.status = 'active'
       LEFT JOIN user_list_subscriptions sub
         ON sub.list_id = ul.id AND sub.subscriber_id = ?
       WHERE ul.id = ?
       LIMIT 1`,
    )
      .bind(user.id, user.id, user.id, targetId)
      .first<{
        id: string;
        owner_id: string;
        visibility: string;
        sub_list_id: string | null;
        is_blocked: number;
      }>();

    if (!listRow) {
      return c.json({ error: '列表不存在' }, 404);
    }

    if (listRow.owner_id === user.id) {
      listAccessMode = 'owner';
    } else {
      if (listRow.visibility === 'private' || listRow.is_blocked) {
        return c.json({ error: '无权访问该私密列表' }, 403);
      }
      if (!listRow.sub_list_id) {
        return c.json({ error: '请先订阅该列表后再固定到首页' }, 403);
      }
      listAccessMode = 'subscriber';
    }
  } else if (targetType === 'topic') {
    const followedRow = await c.env.DB.prepare(
      `SELECT tag FROM user_followed_tags
       WHERE user_id = ? AND LOWER(tag) = LOWER(?)
       LIMIT 1`,
    )
      .bind(user.id, targetId)
      .first<{ tag: string }>();

    if (!followedRow) {
      return c.json({ error: '请先关注该话题后再固定到首页' }, 400);
    }
  } else if (targetType === 'saved_search') {
    const savedRow = await c.env.DB.prepare(
      `SELECT id, user_id FROM user_saved_searches
       WHERE id = ?
       LIMIT 1`,
    )
      .bind(targetId)
      .first<{ id: string; user_id: string }>();

    if (!savedRow) {
      return c.json({ error: '未找到该已保存搜索' }, 404);
    }
    if (savedRow.user_id !== user.id) {
      return c.json({ error: '无权固定他人的保存搜索' }, 403);
    }
  }

  const quota = await canPinAdditionalHomeTab(
    c.env.DB,
    user.id,
    targetType,
    targetId,
  );
  if (!quota.ok) {
    return c.json({ error: quota.error }, 400);
  }

  if (quota.alreadyPinned) {
    const { tabs } = await queryHomePinnedTabsForUser(c.env.DB, user.id);
    const existingTab =
      tabs.find(
        (t) =>
          t.targetType === targetType &&
          normalizeHomePinnedTargetId(t.targetType, t.targetId) === targetId,
      ) ?? null;
    return c.json({
      ok: true,
      alreadyPinned: true,
      tab: existingTab,
      tabs,
      total: tabs.length,
      maxLimit: MAX_HOME_PINNED_TABS,
    });
  }

  const nowIso = new Date().toISOString();
  const nextOrder = quota.maxOrder + 1;
  const tabId = `${targetType}:${user.id}:${targetId}`;
  const stmts: D1PreparedStatement[] = [
    c.env.DB.prepare(
      `INSERT OR IGNORE INTO user_home_pinned_tabs
         (id, user_id, target_type, target_id, pin_order, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    ).bind(tabId, user.id, targetType, targetId, nextOrder, nowIso, nowIso),
  ];

  // Bidirectional sync with legacy list pinning columns
  if (targetType === 'list' && listAccessMode === 'owner') {
    stmts.push(
      c.env.DB.prepare(
        `UPDATE user_lists
         SET is_pinned = 1, pin_order = ?, updated_at = ?
         WHERE id = ? AND owner_id = ?`,
      ).bind(nextOrder, nowIso, targetId, user.id),
    );
  } else if (targetType === 'list' && listAccessMode === 'subscriber') {
    stmts.push(
      c.env.DB.prepare(
        `UPDATE user_list_subscriptions
         SET is_pinned = 1, pinned_order = ?, updated_at = ?
         WHERE subscriber_id = ? AND list_id = ?`,
      ).bind(nextOrder, nowIso, user.id, targetId),
    );
  }

  await c.env.DB.batch(stmts);

  const { tabs } = await queryHomePinnedTabsForUser(c.env.DB, user.id);
  const createdTab =
    tabs.find(
      (t) =>
        t.targetType === targetType &&
        normalizeHomePinnedTargetId(t.targetType, t.targetId) === targetId,
    ) ?? null;

  return c.json(
    {
      ok: true,
      alreadyPinned: false,
      tab: createdTab,
      tabs,
      total: tabs.length,
      maxLimit: MAX_HOME_PINNED_TABS,
    },
    201,
  );
});

// PUT /api/home-pinned-tabs/order - atomically reorder pinned tabs across all types
homePinnedTabRoutes.put('/order', async (c) => {
  c.header('Cache-Control', 'private, no-store');
  c.header('Vary', 'Cookie');

  const user = await getSessionUser(c);
  if (!user) {
    return c.json({ error: '请先登录' }, 401);
  }

  const body = await c.req.json<{ tabIds?: unknown }>().catch(() => null);
  if (!body || typeof body !== 'object' || !Array.isArray(body.tabIds)) {
    return c.json({ error: '请求格式错误，请提供有序标签 ID 数组' }, 400);
  }

  const tabIds: string[] = [];
  const seen = new Set<string>();
  for (const rawId of body.tabIds) {
    if (typeof rawId !== 'string' || !rawId.trim()) {
      return c.json({ error: '置顶标签 ID 格式无效' }, 400);
    }
    const id = rawId.trim();
    if (seen.has(id)) {
      return c.json({ error: '置顶标签 ID 不能重复' }, 400);
    }
    seen.add(id);
    tabIds.push(id);
  }

  if (tabIds.length === 0) {
    return c.json({ error: '请至少提供一个需要排序的置顶标签' }, 400);
  }

  if (tabIds.length > MAX_HOME_PINNED_TABS) {
    return c.json(
      { error: `最多只能固定 ${MAX_HOME_PINNED_TABS} 个首页标签` },
      400,
    );
  }

  const { tabs: currentTabs } = await queryHomePinnedTabsForUser(
    c.env.DB,
    user.id,
  );
  const currentById = new Map(currentTabs.map((t) => [t.id, t]));

  for (const id of tabIds) {
    if (!currentById.has(id)) {
      return c.json({ error: '部分置顶标签不存在或无权操作' }, 404);
    }
  }

  // Place requested IDs first in specified order, followed by any remaining tabs in existing order
  const orderedIds = [
    ...tabIds,
    ...currentTabs.filter((t) => !seen.has(t.id)).map((t) => t.id),
  ];

  const nowIso = new Date().toISOString();
  const batchStmts: D1PreparedStatement[] = [];

  orderedIds.forEach((id, idx) => {
    const nextOrder = idx + 1;
    batchStmts.push(
      c.env.DB.prepare(
        `UPDATE user_home_pinned_tabs
         SET pin_order = ?, updated_at = ?
         WHERE id = ? AND user_id = ?`,
      ).bind(nextOrder, nowIso, id, user.id),
    );

    const tab = currentById.get(id);
    if (tab?.targetType === 'list' && tab.list) {
      if (tab.list.isOwner) {
        batchStmts.push(
          c.env.DB.prepare(
            `UPDATE user_lists
             SET pin_order = ?
             WHERE id = ? AND owner_id = ? AND is_pinned = 1`,
          ).bind(nextOrder, tab.targetId, user.id),
        );
      } else {
        batchStmts.push(
          c.env.DB.prepare(
            `UPDATE user_list_subscriptions
             SET pinned_order = ?
             WHERE list_id = ? AND subscriber_id = ? AND is_pinned = 1`,
          ).bind(nextOrder, tab.targetId, user.id),
        );
      }
    }
  });

  await c.env.DB.batch(batchStmts);

  const { tabs } = await queryHomePinnedTabsForUser(c.env.DB, user.id);

  return c.json({
    ok: true,
    tabs,
    total: tabs.length,
    maxLimit: MAX_HOME_PINNED_TABS,
  });
});

// DELETE /api/home-pinned-tabs - unpin by query params (?targetType=...&targetId=...)
homePinnedTabRoutes.delete('/', async (c) => {
  c.header('Cache-Control', 'private, no-store');
  c.header('Vary', 'Cookie');

  const user = await getSessionUser(c);
  if (!user) {
    return c.json({ error: '请先登录' }, 401);
  }

  const rawType = c.req.query('targetType');
  const rawTargetId = c.req.query('targetId');
  if (!isValidHomePinnedTabType(rawType)) {
    return c.json({ error: '置顶标签类型无效' }, 400);
  }
  const targetId = normalizeHomePinnedTargetId(rawType, rawTargetId);
  if (!targetId) {
    return c.json({ error: '置顶目标标识无效' }, 400);
  }

  const existing = await c.env.DB.prepare(
    `SELECT id, target_type, target_id
     FROM user_home_pinned_tabs
     WHERE user_id = ? AND target_type = ? AND LOWER(target_id) = LOWER(?)
     LIMIT 1`,
  )
    .bind(user.id, rawType, targetId)
    .first<{ id: string; target_type: HomePinnedTabType; target_id: string }>();

  if (!existing) {
    return c.json({ error: '未找到该置顶标签' }, 404);
  }

  const stmts: D1PreparedStatement[] = [
    c.env.DB.prepare(
      'DELETE FROM user_home_pinned_tabs WHERE id = ? AND user_id = ?',
    ).bind(existing.id, user.id),
  ];

  if (existing.target_type === 'list') {
    const nowIso = new Date().toISOString();
    stmts.push(
      c.env.DB.prepare(
        `UPDATE user_lists
         SET is_pinned = 0, pin_order = 0, updated_at = ?
         WHERE id = ? AND owner_id = ?`,
      ).bind(nowIso, existing.target_id, user.id),
      c.env.DB.prepare(
        `UPDATE user_list_subscriptions
         SET is_pinned = 0, pinned_order = 0, updated_at = ?
         WHERE list_id = ? AND subscriber_id = ?`,
      ).bind(nowIso, existing.target_id, user.id),
    );
  }

  await c.env.DB.batch(stmts);

  const { tabs } = await queryHomePinnedTabsForUser(c.env.DB, user.id);

  return c.json({
    ok: true,
    id: existing.id,
    tabs,
    total: tabs.length,
    maxLimit: MAX_HOME_PINNED_TABS,
  });
});

// DELETE /api/home-pinned-tabs/:id - unpin by tab ID
homePinnedTabRoutes.delete('/:id', async (c) => {
  c.header('Cache-Control', 'private, no-store');
  c.header('Vary', 'Cookie');

  const user = await getSessionUser(c);
  if (!user) {
    return c.json({ error: '请先登录' }, 401);
  }

  const rawId = c.req.param('id') ?? '';
  let tabId = rawId;
  try {
    tabId = decodeURIComponent(rawId).trim();
  } catch {
    tabId = rawId.trim();
  }
  if (!tabId) {
    return c.json({ error: '缺少置顶标签 ID' }, 400);
  }

  const existing = await c.env.DB.prepare(
    `SELECT id, target_type, target_id
     FROM user_home_pinned_tabs
     WHERE id = ? AND user_id = ?
     LIMIT 1`,
  )
    .bind(tabId, user.id)
    .first<{ id: string; target_type: HomePinnedTabType; target_id: string }>();

  if (!existing) {
    return c.json({ error: '未找到该置顶标签' }, 404);
  }

  const stmts: D1PreparedStatement[] = [
    c.env.DB.prepare(
      'DELETE FROM user_home_pinned_tabs WHERE id = ? AND user_id = ?',
    ).bind(existing.id, user.id),
  ];

  if (existing.target_type === 'list') {
    const nowIso = new Date().toISOString();
    stmts.push(
      c.env.DB.prepare(
        `UPDATE user_lists
         SET is_pinned = 0, pin_order = 0, updated_at = ?
         WHERE id = ? AND owner_id = ?`,
      ).bind(nowIso, existing.target_id, user.id),
      c.env.DB.prepare(
        `UPDATE user_list_subscriptions
         SET is_pinned = 0, pinned_order = 0, updated_at = ?
         WHERE list_id = ? AND subscriber_id = ?`,
      ).bind(nowIso, existing.target_id, user.id),
    );
  }

  await c.env.DB.batch(stmts);

  const { tabs } = await queryHomePinnedTabsForUser(c.env.DB, user.id);

  return c.json({
    ok: true,
    id: existing.id,
    tabs,
    total: tabs.length,
    maxLimit: MAX_HOME_PINNED_TABS,
  });
});
