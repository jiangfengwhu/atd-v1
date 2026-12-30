import type {
  ExecutionContext,
  ExportedHandler,
  ScheduledController,
} from '@cloudflare/workers-types';
import { Hono } from 'hono';
import { handleEdgeSeoRequest } from './lib/edge-seo';
import { dispatchScheduledCron } from './lib/scheduled-cron';
import {
  applySecurityHeaders,
  securityHeadersMiddleware,
} from './lib/security-headers';
import { adminRoutes } from './routes/admin';
import { announcementRoutes } from './routes/announcements';
import { authRoutes, getSessionUser } from './routes/auth';
import { bookmarkCollectionRoutes } from './routes/bookmark-collections';
import { discoverRoutes } from './routes/discover';
import { draftRoutes } from './routes/drafts';
import { exportRoutes } from './routes/exports';
import { homePinnedTabRoutes } from './routes/home-pinned-tabs';
import { importRoutes } from './routes/imports';
import { linkPreviewRoutes } from './routes/link-preview';
import { listRoutes } from './routes/lists';
import { markerRoutes } from './routes/markers';
import { messageRoutes } from './routes/messages';
import { moderationListRoutes } from './routes/moderation-lists';
import { notificationRoutes } from './routes/notifications';
import { embedRoutes, oembedRoutes } from './routes/oembed';
import { postRoutes } from './routes/posts';
import { reportRoutes } from './routes/reports';
import { safetyRoutes } from './routes/safety';
import { savedSearchRoutes } from './routes/saved-searches';
import { scheduledPostRoutes } from './routes/scheduled-posts';
import { searchRoutes } from './routes/search';
import {
  isNoIndexPath,
  noIndexApiMiddleware,
  seoRoutes,
  withNoIndexHeader,
} from './routes/seo';
import { captureServerErrorToAutoDev, signalsRoutes } from './routes/signals';
import { starterPackRoutes } from './routes/starter-packs';
import { topicRoutes } from './routes/topics';
import { uploadRoutes } from './routes/uploads';
import { userRoutes } from './routes/users';
import type { AppEnv, Bindings } from './types';

export { UserRealtimeHub } from './realtime/user-hub';

export const app = new Hono<AppEnv>();

export function isSameOriginWebSocketRequest(
  reqUrlStr: string,
  originHeader: string,
): boolean {
  try {
    const reqUrl = new URL(reqUrlStr);
    const originUrl = new URL(originHeader);
    if (originUrl.origin === 'null' || reqUrl.origin === 'null') {
      return false;
    }
    return originUrl.origin === reqUrl.origin;
  } catch {
    return false;
  }
}

app.onError((err, c) => {
  console.error('Unhandled Worker error:', err);
  let execCtx: typeof c.executionCtx | undefined;
  try {
    execCtx = c.executionCtx;
  } catch {
    execCtx = undefined;
  }
  captureServerErrorToAutoDev({
    env: c.env,
    executionCtx: execCtx,
    err,
    reqUrl: c.req.url,
  });
  let res: Response = c.json({ error: '服务器内部错误，请稍后重试' }, 500);
  if (isNoIndexPath(c.req.path)) {
    res = withNoIndexHeader(res);
  }
  return applySecurityHeaders(res, c.req.url, c.req.raw.headers);
});

app.use('*', securityHeadersMiddleware);
app.use('/api/*', noIndexApiMiddleware);

app.route('/', seoRoutes);

app.get('/api/health', async (c) => {
  try {
    await c.env.DB.prepare('SELECT 1 AS ok').first();
    return c.json({
      ok: true,
      db: 'connected',
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    console.error('Health check failed:', err);
    return c.json({ ok: false, error: 'Database connection failed' }, 500);
  }
});

app.route('/api/auth', authRoutes);
app.route('/api/admin', adminRoutes);
app.route('/api/announcements', announcementRoutes);
app.route('/api/posts', postRoutes);
app.route('/api/drafts', draftRoutes);
app.route('/api/scheduled-posts', scheduledPostRoutes);
app.route('/api/uploads', uploadRoutes);
app.route('/api/users', userRoutes);
app.route('/api/exports', exportRoutes);
app.route('/api/imports', importRoutes);
app.route('/api/lists', listRoutes);
app.route('/api/home-pinned-tabs', homePinnedTabRoutes);
app.route('/api/moderation-lists', moderationListRoutes);
app.route('/api/bookmark-collections', bookmarkCollectionRoutes);
app.route('/api/messages', messageRoutes);
app.route('/api/markers', markerRoutes);
app.route('/api/notifications', notificationRoutes);
app.route('/api/reports', reportRoutes);
app.route('/api/safety', safetyRoutes);
app.route('/api/discover', discoverRoutes);
app.route('/api/saved-searches', savedSearchRoutes);
app.route('/api/search', searchRoutes);
app.route('/api/starter-packs', starterPackRoutes);
app.route('/api/topics', topicRoutes);
app.route('/api/link-preview', linkPreviewRoutes);
app.route('/api/oembed', oembedRoutes);
app.route('/api', signalsRoutes);

app.get('/api/ws', async (c) => {
  const user = await getSessionUser(c);
  if (!user) {
    return c.json({ error: '请先登录' }, 401);
  }

  const upgradeHeader = c.req.header('upgrade');
  if (upgradeHeader?.toLowerCase() !== 'websocket') {
    return c.json({ error: 'Expected Upgrade: websocket' }, 426);
  }

  const originHeader = c.req.header('origin');
  if (!originHeader || !isSameOriginWebSocketRequest(c.req.url, originHeader)) {
    return c.json({ error: '禁止跨站 WebSocket 连接' }, 403);
  }

  if (!c.env.USER_REALTIME) {
    return c.json({ error: '实时推送服务暂不可用' }, 503);
  }

  const stubId = c.env.USER_REALTIME.idFromName(user.id);
  const stub = c.env.USER_REALTIME.get(stubId);
  const doUrl = new URL(c.req.url);
  doUrl.pathname = '/connect';
  doUrl.searchParams.set('userId', user.id);

  const res = await stub.fetch(
    new Request(doUrl.toString(), {
      method: c.req.raw.method,
      headers: c.req.raw.headers,
    }),
  );

  return res;
});

app.all('/api/*', (c) => {
  return c.json({ error: 'API route not found' }, 404);
});

app.route('/embed', embedRoutes);

app.all('*', async (c) => {
  return await handleEdgeSeoRequest(c);
});

const workerHandler: ExportedHandler<Bindings> = {
  fetch: (request, env, ctx) => app.fetch(request, env, ctx),
  scheduled(
    controller: ScheduledController,
    env: Bindings,
    ctx: ExecutionContext,
  ) {
    dispatchScheduledCron(controller, env, ctx);
  },
};

export default workerHandler;
