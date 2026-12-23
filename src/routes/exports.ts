import { Hono } from 'hono';
import {
  buildCategoryCsv,
  buildFullUserArchive,
  checkCsvRateLimit,
  checkFullArchiveCooldown,
  csvCategoryToLogType,
  EXPORT_CSV_CATEGORIES,
  EXPORT_SCHEMA_VERSION,
  formatFilenameTimestamp,
  getExportStatus,
  isValidCsvCategory,
  recordExportLog,
  resolveExportConfig,
} from '../lib/data-export';
import type { AppEnv } from '../types';
import { getSessionUser } from './auth';

export const exportRoutes = new Hono<AppEnv>();

exportRoutes.get('/status', async (c) => {
  const sessionUser = await getSessionUser(c);
  if (!sessionUser) {
    return c.json({ error: '请先登录' }, 401);
  }

  const config = resolveExportConfig(c.env);
  const status = await getExportStatus(c.env.DB, sessionUser.id, config);

  c.header('Cache-Control', 'no-store, private');
  return c.json(status);
});

exportRoutes.get('/archive', async (c) => {
  const sessionUser = await getSessionUser(c);
  if (!sessionUser) {
    return c.json({ error: '请先登录' }, 401);
  }

  const config = resolveExportConfig(c.env);
  const now = new Date();
  const nowMs = now.getTime();
  const cooldownCheck = await checkFullArchiveCooldown(
    c.env.DB,
    sessionUser.id,
    config.fullJsonCooldownSeconds,
    nowMs,
  );

  if (!cooldownCheck.allowed) {
    c.header('Cache-Control', 'no-store, private');
    c.header('Retry-After', String(cooldownCheck.retryAfterSeconds));
    return c.json(
      {
        error: '全量数据存档正在冷却中，请稍后再试',
        code: 'EXPORT_COOLDOWN',
        retryAfterSeconds: cooldownCheck.retryAfterSeconds,
        nextAvailableAt: cooldownCheck.nextAvailableAt,
        cooldownSeconds: config.fullJsonCooldownSeconds,
      },
      429,
    );
  }

  const archive = await buildFullUserArchive(
    c.env.DB,
    sessionUser.id,
    config,
    now,
  );

  await recordExportLog(c.env.DB, {
    userId: sessionUser.id,
    exportType: 'full_json',
    recordCount: archive.summary.totalRecords,
    createdAt: archive.exportedAt,
  });

  const nextAvailableAt = new Date(
    nowMs + config.fullJsonCooldownSeconds * 1000,
  ).toISOString();
  const filename = `atd-personal-archive-${formatFilenameTimestamp(now)}.json`;
  const body = JSON.stringify(archive, null, 2);

  return new Response(body, {
    status: 200,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Cache-Control': 'no-store, private',
      'X-Export-Schema-Version': EXPORT_SCHEMA_VERSION,
      'X-Export-Truncated': archive.truncated ? 'true' : 'false',
      'X-Export-Next-Available-At': nextAvailableAt,
    },
  });
});

exportRoutes.get('/csv/:category', async (c) => {
  const sessionUser = await getSessionUser(c);
  if (!sessionUser) {
    return c.json({ error: '请先登录' }, 401);
  }

  const rawCategory = c.req.param('category');
  if (!isValidCsvCategory(rawCategory)) {
    return c.json(
      {
        error: `不支持的导出类别，可选值：${EXPORT_CSV_CATEGORIES.join(', ')}`,
      },
      400,
    );
  }

  const config = resolveExportConfig(c.env);
  const now = new Date();
  const nowMs = now.getTime();
  const rateCheck = await checkCsvRateLimit(
    c.env.DB,
    sessionUser.id,
    rawCategory,
    config.csvWindowSeconds,
    config.csvMaxPerWindow,
    nowMs,
  );

  if (!rateCheck.allowed) {
    c.header('Cache-Control', 'no-store, private');
    c.header('Retry-After', String(rateCheck.retryAfterSeconds));
    return c.json(
      {
        error: '导出操作过于频繁，请稍后再试',
        code: 'EXPORT_RATE_LIMITED',
        retryAfterSeconds: rateCheck.retryAfterSeconds,
        nextAvailableAt: rateCheck.nextAvailableAt,
      },
      429,
    );
  }

  const result = await buildCategoryCsv(
    c.env.DB,
    sessionUser.id,
    rawCategory,
    config,
    now,
  );

  await recordExportLog(c.env.DB, {
    userId: sessionUser.id,
    exportType: csvCategoryToLogType(rawCategory),
    recordCount: result.recordCount,
    createdAt: now.toISOString(),
  });

  const filename = `atd-${rawCategory}-${formatFilenameTimestamp(now)}.csv`;

  return new Response(result.csv, {
    status: 200,
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Cache-Control': 'no-store, private',
      'X-Export-Record-Count': String(result.recordCount),
      'X-Export-Truncated': result.truncated ? 'true' : 'false',
    },
  });
});
