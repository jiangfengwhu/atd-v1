import { type Context, Hono } from 'hono';
import { EXPORT_CSV_CATEGORIES, isValidCsvCategory } from '../lib/data-export';
import {
  type CsvImportMode,
  CsvImportValidationError,
  checkCsvImportRateLimit,
  executeCategoryCsvImport,
  isValidImportMode,
  MAX_IMPORT_CSV_BYTES,
  previewCategoryCsvImport,
  recordImportLog,
  resolveImportConfig,
} from '../lib/data-import';
import type { AppEnv } from '../types';
import { getSessionUser } from './auth';

export const importRoutes = new Hono<AppEnv>();

const textEncoder = new TextEncoder();

interface ExtractedCsvPayload {
  csvText: string;
  mode: CsvImportMode;
}

async function extractCsvImportPayload(
  c: Context<AppEnv>,
): Promise<
  { ok: true; data: ExtractedCsvPayload } | { ok: false; error: string }
> {
  const contentLengthHeader = c.req.header('content-length');
  if (contentLengthHeader) {
    const parsedLength = Number.parseInt(contentLengthHeader, 10);
    // Allow small multipart/JSON overhead above 1 MiB before exact CSV byte measurement
    if (
      Number.isFinite(parsedLength) &&
      parsedLength > MAX_IMPORT_CSV_BYTES + 256 * 1024
    ) {
      return {
        ok: false,
        error: 'CSV 文件大小不能超过 1 MiB',
      };
    }
  }

  const contentType = (c.req.header('content-type') ?? '').toLowerCase();
  const queryMode = c.req.query('mode')?.trim();

  let rawCsv = '';
  let rawMode: string | undefined = queryMode;

  if (contentType.includes('multipart/form-data')) {
    const formData = await c.req.formData().catch(() => null);
    if (!formData) {
      return { ok: false, error: '无法解析上传的表单数据' };
    }
    const modeField = formData.get('mode');
    if (typeof modeField === 'string' && modeField.trim()) {
      rawMode = modeField.trim();
    }
    const fileField = formData.get('file');
    if (fileField instanceof File) {
      if (fileField.size > MAX_IMPORT_CSV_BYTES) {
        return { ok: false, error: 'CSV 文件大小不能超过 1 MiB' };
      }
      rawCsv = await fileField.text();
    } else if (typeof fileField === 'string') {
      rawCsv = fileField;
    } else {
      const csvField = formData.get('csv');
      if (typeof csvField === 'string') {
        rawCsv = csvField;
      } else {
        return { ok: false, error: '请上传 CSV 文件' };
      }
    }
  } else if (contentType.includes('application/json')) {
    const body = await c.req
      .json<{ csv?: unknown; mode?: unknown }>()
      .catch(() => null);
    if (!body || typeof body !== 'object') {
      return { ok: false, error: '请求格式错误' };
    }
    if (typeof body.csv !== 'string') {
      return { ok: false, error: '请提供有效的 CSV 内容' };
    }
    rawCsv = body.csv;
    if (typeof body.mode === 'string' && body.mode.trim()) {
      rawMode = body.mode.trim();
    }
  } else {
    rawCsv = await c.req.text();
  }

  const byteSize = textEncoder.encode(rawCsv).byteLength;
  if (byteSize > MAX_IMPORT_CSV_BYTES) {
    return { ok: false, error: 'CSV 文件大小不能超过 1 MiB' };
  }

  const modeValue = rawMode || 'merge';
  if (!isValidImportMode(modeValue)) {
    return {
      ok: false,
      error: '不支持的导入模式，可选值：merge, overwrite',
    };
  }

  return {
    ok: true,
    data: {
      csvText: rawCsv,
      mode: modeValue,
    },
  };
}

importRoutes.post('/csv/:category/preview', async (c) => {
  c.header('Cache-Control', 'no-store, private');
  const sessionUser = await getSessionUser(c);
  if (!sessionUser) {
    return c.json({ error: '请先登录' }, 401);
  }

  const rawCategory = c.req.param('category');
  if (!isValidCsvCategory(rawCategory)) {
    return c.json(
      {
        error: `不支持的导入类别，可选值：${EXPORT_CSV_CATEGORIES.join(', ')}`,
      },
      400,
    );
  }

  const payload = await extractCsvImportPayload(c);
  if (!payload.ok) {
    return c.json({ error: payload.error }, 400);
  }

  try {
    const preview = await previewCategoryCsvImport(
      c.env.DB,
      sessionUser.id,
      rawCategory,
      payload.data.csvText,
      payload.data.mode,
    );
    return c.json(preview);
  } catch (err) {
    if (err instanceof CsvImportValidationError) {
      return c.json({ error: err.message }, 400);
    }
    throw err;
  }
});

importRoutes.post('/csv/:category', async (c) => {
  c.header('Cache-Control', 'no-store, private');
  const sessionUser = await getSessionUser(c);
  if (!sessionUser) {
    return c.json({ error: '请先登录' }, 401);
  }

  const rawCategory = c.req.param('category');
  if (!isValidCsvCategory(rawCategory)) {
    return c.json(
      {
        error: `不支持的导入类别，可选值：${EXPORT_CSV_CATEGORIES.join(', ')}`,
      },
      400,
    );
  }

  const config = resolveImportConfig(c.env);
  const now = new Date();
  const rateCheck = await checkCsvImportRateLimit(
    c.env.DB,
    sessionUser.id,
    rawCategory,
    config.windowSeconds,
    config.maxPerWindow,
    now.getTime(),
  );

  if (!rateCheck.allowed) {
    c.header('Retry-After', String(rateCheck.retryAfterSeconds));
    return c.json(
      {
        error: '导入操作过于频繁，请稍后再试',
        code: 'IMPORT_RATE_LIMITED',
        retryAfterSeconds: rateCheck.retryAfterSeconds,
        nextAvailableAt: rateCheck.nextAvailableAt,
      },
      429,
    );
  }

  const payload = await extractCsvImportPayload(c);
  if (!payload.ok) {
    return c.json({ error: payload.error }, 400);
  }

  try {
    const result = await executeCategoryCsvImport(
      c.env.DB,
      sessionUser.id,
      rawCategory,
      payload.data.csvText,
      payload.data.mode,
      now,
    );

    await recordImportLog(c.env.DB, {
      userId: sessionUser.id,
      category: rawCategory,
      mode: payload.data.mode,
      totalRows: result.summary.totalRows,
      importedCount:
        result.summary.imported +
        result.summary.updated +
        result.summary.requested,
      skippedCount: result.summary.skipped,
      failedCount: result.summary.failed,
      removedCount: result.summary.removed,
      createdAt: result.importedAt,
    });

    return c.json(result);
  } catch (err) {
    if (err instanceof CsvImportValidationError) {
      return c.json({ error: err.message }, 400);
    }
    throw err;
  }
});
