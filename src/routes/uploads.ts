import { Hono } from 'hono';
import { runInBackground } from '../lib/background';
import {
  ALLOWED_IMAGE_MIME_TYPES,
  detectImageMimeFromMagicBytes,
  MAX_IMAGE_BYTES,
} from '../lib/validation';
import type { AppEnv } from '../types';
import { getSessionUser } from './auth';

function getDefaultEdgeCache(): Cache | null {
  if (typeof caches === 'undefined') {
    return null;
  }
  const defaultCache = caches?.default;
  if (
    defaultCache &&
    typeof defaultCache.match === 'function' &&
    typeof defaultCache.put === 'function'
  ) {
    return defaultCache;
  }
  return null;
}

const UPLOAD_MIME_TO_EXTENSION: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
};

const UPLOAD_EXTENSION_SUFFIX_REGEX = /\.(?:png|jpe?g|webp|gif)$/i;

export function getCanonicalUploadExtension(mimeType: string): string | null {
  return UPLOAD_MIME_TO_EXTENSION[mimeType.toLowerCase()] ?? null;
}

export function normalizeUploadAssetId(rawId: string): string {
  return rawId.replace(UPLOAD_EXTENSION_SUFFIX_REGEX, '');
}

export function buildUploadCacheKey(reqUrl: string, id: string): Request {
  const origin = new URL(reqUrl).origin;
  const normalizedId = normalizeUploadAssetId(id);
  return new Request(
    `${origin}/api/uploads/${encodeURIComponent(normalizedId)}`,
    {
      method: 'GET',
    },
  );
}

export function buildUploadHeadCacheKey(reqUrl: string, id: string): Request {
  const origin = new URL(reqUrl).origin;
  const normalizedId = normalizeUploadAssetId(id);
  return new Request(
    `${origin}/api/uploads/${encodeURIComponent(normalizedId)}?__head=1`,
    {
      method: 'GET',
    },
  );
}

export function toResponseBody(bytes: Uint8Array): ArrayBuffer | Uint8Array {
  if (
    bytes.byteOffset === 0 &&
    bytes.byteLength === bytes.buffer.byteLength &&
    bytes.buffer instanceof ArrayBuffer
  ) {
    return bytes;
  }
  return bytes.buffer.slice(
    bytes.byteOffset,
    bytes.byteOffset + bytes.byteLength,
  ) as ArrayBuffer;
}

function decodeBase64(base64Input: string): Uint8Array | null {
  try {
    const cleaned = base64Input.includes(',')
      ? base64Input.split(',')[1]
      : base64Input;
    const binary = atob(cleaned.trim());
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  } catch {
    return null;
  }
}

function toUint8Array(data: unknown): Uint8Array | null {
  if (!data) return null;
  if (data instanceof Uint8Array) return data;
  if (data instanceof ArrayBuffer) return new Uint8Array(data);
  if (Array.isArray(data)) return new Uint8Array(data);
  if (ArrayBuffer.isView(data)) {
    return new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
  }
  return null;
}

export const uploadRoutes = new Hono<AppEnv>();

uploadRoutes.post('/', async (c) => {
  const user = await getSessionUser(c);
  if (!user) {
    return c.json({ error: '请先登录后再上传图片' }, 401);
  }

  const contentType = (c.req.header('content-type') || '').toLowerCase();
  let filename = 'image';
  let declaredMime = '';
  let bytes: Uint8Array | null = null;

  if (contentType.includes('multipart/form-data')) {
    const body = await c.req.parseBody().catch(() => null);
    const file = body?.file;
    if (!(file instanceof File)) {
      return c.json({ error: '请选择要上传的图片文件' }, 400);
    }
    filename = (file.name || 'image').slice(0, 120);
    declaredMime = file.type.toLowerCase();
    if (file.size > MAX_IMAGE_BYTES) {
      return c.json({ error: '图片大小不能超过 2MB' }, 413);
    }
    if (file.size === 0) {
      return c.json({ error: '上传文件为空' }, 400);
    }
    bytes = new Uint8Array(await file.arrayBuffer());
  } else if (contentType.includes('application/json')) {
    const body = await c.req
      .json<{ filename?: unknown; mimeType?: unknown; dataBase64?: unknown }>()
      .catch(() => null);
    if (
      !body ||
      typeof body.dataBase64 !== 'string' ||
      typeof body.mimeType !== 'string'
    ) {
      return c.json({ error: '请求体缺少图片数据或 MIME 类型' }, 400);
    }
    filename =
      typeof body.filename === 'string' && body.filename.trim()
        ? body.filename.trim().slice(0, 120)
        : 'image';
    declaredMime = body.mimeType.trim().toLowerCase();
    bytes = decodeBase64(body.dataBase64);
    if (!bytes || bytes.length === 0) {
      return c.json({ error: '图片 Base64 数据无效' }, 400);
    }
    if (bytes.length > MAX_IMAGE_BYTES) {
      return c.json({ error: '图片大小不能超过 2MB' }, 413);
    }
  } else {
    return c.json(
      { error: '不支持的上传格式，请使用 multipart/form-data 或 JSON' },
      400,
    );
  }

  if (!ALLOWED_IMAGE_MIME_TYPES.has(declaredMime)) {
    return c.json({ error: '仅支持 PNG、JPEG、WEBP 或 GIF 格式图片' }, 400);
  }

  const detectedMime = detectImageMimeFromMagicBytes(bytes);
  if (!detectedMime || !ALLOWED_IMAGE_MIME_TYPES.has(detectedMime)) {
    return c.json({ error: '文件内容不是合法的图片格式' }, 400);
  }

  const assetId = crypto.randomUUID().replace(/-/g, '');
  const nowIso = new Date().toISOString();

  await c.env.DB.prepare(
    `INSERT INTO media_assets (id, uploader_id, filename, mime_type, size_bytes, data, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(
      assetId,
      user.id,
      filename,
      detectedMime,
      bytes.byteLength,
      bytes,
      nowIso,
    )
    .run();

  const extension = getCanonicalUploadExtension(detectedMime);
  const url = extension
    ? `/api/uploads/${assetId}.${extension}`
    : `/api/uploads/${assetId}`;

  return c.json(
    {
      ok: true,
      id: assetId,
      url,
      mimeType: detectedMime,
      sizeBytes: bytes.byteLength,
    },
    201,
  );
});

uploadRoutes.get('/:id', async (c) => {
  const rawId = c.req.param('id');
  const id = normalizeUploadAssetId(rawId);
  if (!id) {
    return c.req.method === 'HEAD'
      ? new Response(null, { status: 404 })
      : c.json({ error: '图片资源不存在' }, 404);
  }

  const cache =
    c.req.method === 'GET' || c.req.method === 'HEAD'
      ? getDefaultEdgeCache()
      : null;
  const cacheKey = cache ? buildUploadCacheKey(c.req.url, id) : null;

  if (c.req.method === 'HEAD') {
    const headCacheKey = cache ? buildUploadHeadCacheKey(c.req.url, id) : null;

    if (cache && cacheKey && headCacheKey) {
      try {
        const cachedGet = await cache.match(cacheKey);
        if (cachedGet) {
          void cachedGet.body?.cancel?.().catch(() => {});
          return new Response(null, {
            status: cachedGet.status,
            headers: new Headers(cachedGet.headers),
          });
        }
        const cachedHead = await cache.match(headCacheKey);
        if (cachedHead) {
          void cachedHead.body?.cancel?.().catch(() => {});
          return new Response(null, {
            status: cachedHead.status,
            headers: new Headers(cachedHead.headers),
          });
        }
      } catch (err) {
        console.error('Upload HEAD edge cache match failed:', err);
      }
    }

    const row = await c.env.DB.prepare(
      'SELECT mime_type, size_bytes FROM media_assets WHERE id = ? LIMIT 1',
    )
      .bind(id)
      .first<{ mime_type: string; size_bytes?: number | null }>();

    if (!row) {
      return new Response(null, { status: 404 });
    }

    const headers: Record<string, string> = {
      'Content-Type': row.mime_type,
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'public, max-age=31536000, immutable',
      'Content-Security-Policy': "default-src 'none'; sandbox",
    };
    if (
      typeof row.size_bytes === 'number' &&
      Number.isFinite(row.size_bytes) &&
      row.size_bytes >= 0
    ) {
      headers['Content-Length'] = String(row.size_bytes);
    }

    const headResponse = new Response(null, { status: 200, headers });

    if (cache && headCacheKey) {
      const responseToCache = headResponse.clone();
      runInBackground(
        c,
        () => cache.put(headCacheKey, responseToCache),
        'upload-head-edge-cache-put',
      );
    }

    return headResponse;
  }

  if (cache && cacheKey) {
    try {
      const cached = await cache.match(cacheKey);
      if (cached) {
        return cached;
      }
    } catch (err) {
      console.error('Upload edge cache match failed:', err);
    }
  }

  const row = await c.env.DB.prepare(
    'SELECT mime_type, data FROM media_assets WHERE id = ? LIMIT 1',
  )
    .bind(id)
    .first<{ mime_type: string; data: unknown }>();

  if (!row) {
    return c.json({ error: '图片资源不存在' }, 404);
  }

  const bytes = toUint8Array(row.data);
  if (!bytes) {
    return c.json({ error: '图片数据损坏' }, 500);
  }

  const response = new Response(toResponseBody(bytes), {
    status: 200,
    headers: {
      'Content-Type': row.mime_type,
      'Content-Length': String(bytes.byteLength),
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'public, max-age=31536000, immutable',
      'Content-Security-Policy': "default-src 'none'; sandbox",
    },
  });

  if (cache && cacheKey) {
    const responseToCache = response.clone();
    runInBackground(
      c,
      () => cache.put(cacheKey, responseToCache),
      'upload-edge-cache-put',
    );
  }

  return response;
});
