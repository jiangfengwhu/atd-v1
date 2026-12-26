import type {
  DurableObjectNamespace,
  DurableObjectStorage,
} from '@cloudflare/workers-types';

export const PRESENCE_REGISTRY_DO_NAME = '__presence_registry_v1__';
export const DEFAULT_ONLINE_PRESENCE_TTL_MS = 120_000;
export const PRESENCE_HEARTBEAT_SYNC_MIN_INTERVAL_MS = 15_000;
export const PRESENCE_SNAPSHOT_MAX_USERS = 2_000;
const PRESENCE_STORAGE_KEY = 'online_presence_map_v1';

export interface PresenceStorageLike {
  get<T = unknown>(key: string): Promise<T | undefined>;
  put<T>(key: string, value: T): Promise<void>;
}

/**
 * Lightweight user online presence store with TTL expiration window.
 * Backed by an in-memory Map for O(1) lookups and optionally persisted to
 * Durable Object storage so presence survives DO hibernation.
 */
export class RealtimePresenceStore {
  private readonly entries = new Map<string, number>();
  private hydrated = false;
  private readonly storage?: PresenceStorageLike;

  constructor(storage?: PresenceStorageLike | DurableObjectStorage) {
    this.storage = storage as PresenceStorageLike | undefined;
  }

  private async ensureHydrated(): Promise<void> {
    if (this.hydrated) return;
    this.hydrated = true;
    if (!this.storage) return;
    try {
      const saved =
        await this.storage.get<Record<string, number>>(PRESENCE_STORAGE_KEY);
      if (saved && typeof saved === 'object') {
        for (const [userId, expiresAt] of Object.entries(saved)) {
          if (
            typeof userId === 'string' &&
            userId.length > 0 &&
            typeof expiresAt === 'number' &&
            Number.isFinite(expiresAt)
          ) {
            this.entries.set(userId, expiresAt);
          }
        }
      }
    } catch {
      // Ignore storage hydration errors and fall back to empty in-memory map
    }
  }

  private async persist(): Promise<void> {
    if (!this.storage) return;
    try {
      const serialized: Record<string, number> = {};
      for (const [userId, expiresAt] of this.entries.entries()) {
        serialized[userId] = expiresAt;
      }
      await this.storage.put(PRESENCE_STORAGE_KEY, serialized);
    } catch {
      // Ignore storage persistence failures so realtime operations stay non-blocking
    }
  }

  pruneExpired(nowMs: number = Date.now()): number {
    let removed = 0;
    for (const [userId, expiresAt] of this.entries.entries()) {
      if (expiresAt <= nowMs) {
        this.entries.delete(userId);
        removed += 1;
      }
    }
    return removed;
  }

  async markOnline(
    userId: string,
    options?: { ttlMs?: number; nowMs?: number },
  ): Promise<number> {
    await this.ensureHydrated();
    const nowMs = options?.nowMs ?? Date.now();
    const ttlMs = Math.max(
      1_000,
      Math.floor(options?.ttlMs ?? DEFAULT_ONLINE_PRESENCE_TTL_MS),
    );
    const expiresAt = nowMs + ttlMs;
    this.pruneExpired(nowMs);
    this.entries.set(userId, expiresAt);
    await this.persist();
    return expiresAt;
  }

  async markOffline(userId: string): Promise<boolean> {
    await this.ensureHydrated();
    const existed = this.entries.delete(userId);
    if (existed) {
      await this.persist();
    }
    return existed;
  }

  async filterOnline(
    userIds: readonly string[],
    nowMs: number = Date.now(),
  ): Promise<string[]> {
    await this.ensureHydrated();
    const removed = this.pruneExpired(nowMs);
    if (removed > 0) {
      await this.persist();
    }
    const online: string[] = [];
    const seen = new Set<string>();
    for (const userId of userIds) {
      if (!userId || seen.has(userId)) continue;
      seen.add(userId);
      const expiresAt = this.entries.get(userId);
      if (expiresAt !== undefined && expiresAt > nowMs) {
        online.push(userId);
      }
    }
    return online;
  }

  async getSnapshot(
    nowMs: number = Date.now(),
    maxUsers: number = PRESENCE_SNAPSHOT_MAX_USERS,
  ): Promise<{ truncated: boolean; onlineUserIds: string[]; total: number }> {
    await this.ensureHydrated();
    const removed = this.pruneExpired(nowMs);
    if (removed > 0) {
      await this.persist();
    }
    const total = this.entries.size;
    if (total > maxUsers) {
      return { truncated: true, onlineUserIds: [], total };
    }
    return {
      truncated: false,
      onlineUserIds: Array.from(this.entries.keys()),
      total,
    };
  }
}

export interface HubWebSocketLike {
  send(message: string): void;
  close(code?: number, reason?: string): void;
}

export interface HubContextLike<
  TWebSocket extends HubWebSocketLike = HubWebSocketLike,
> {
  storage?: PresenceStorageLike | DurableObjectStorage;
  getWebSockets(tag?: string): TWebSocket[];
  getTags?(ws: TWebSocket): string[];
  acceptWebSocket(ws: TWebSocket, tags?: string[]): void;
  waitUntil?(promise: Promise<unknown>): void;
}

export interface HubEnvLike {
  USER_REALTIME?: DurableObjectNamespace;
}

export interface CreateWebSocketPairResult<
  TWebSocket extends HubWebSocketLike = HubWebSocketLike,
> {
  client: TWebSocket;
  server: TWebSocket;
  createUpgradeResponse?: () => Response;
}

/**
 * Runtime-agnostic controller backing `UserRealtimeHub`.
 * Supports both per-user WebSocket fan-out hubs and the singleton presence
 * registry instance (`PRESENCE_REGISTRY_DO_NAME`).
 */
export class UserRealtimeHubController<
  TWebSocket extends HubWebSocketLike = HubWebSocketLike,
> {
  private readonly ctx: HubContextLike<TWebSocket>;
  private readonly env: HubEnvLike;
  private readonly presenceStore: RealtimePresenceStore;
  private readonly lastHeartbeatSyncedAt = new Map<string, number>();
  private readonly nowFn: () => number;
  private readonly createPair?: () => CreateWebSocketPairResult<TWebSocket>;

  constructor(
    ctx: HubContextLike<TWebSocket>,
    env: HubEnvLike,
    options?: {
      nowFn?: () => number;
      createPair?: () => CreateWebSocketPairResult<TWebSocket>;
    },
  ) {
    this.ctx = ctx;
    this.env = env;
    this.presenceStore = new RealtimePresenceStore(ctx.storage);
    this.nowFn = options?.nowFn ?? (() => Date.now());
    this.createPair = options?.createPair;
  }

  private scheduleBackground(promise: Promise<unknown>): void {
    const safe = promise.catch(() => {
      // Presence sync is best-effort and must never break socket lifecycle
    });
    if (typeof this.ctx.waitUntil === 'function') {
      this.ctx.waitUntil(safe);
    }
  }

  private getSocketUserId(ws: TWebSocket): string {
    if (typeof this.ctx.getTags === 'function') {
      const tags = this.ctx.getTags(ws);
      if (Array.isArray(tags) && typeof tags[0] === 'string' && tags[0]) {
        return tags[0];
      }
    }
    return '';
  }

  private async syncPresenceHeartbeat(
    userId: string,
    force = false,
  ): Promise<void> {
    if (!userId || userId === PRESENCE_REGISTRY_DO_NAME) return;
    const nowMs = this.nowFn();
    if (!force) {
      const last = this.lastHeartbeatSyncedAt.get(userId) ?? 0;
      if (nowMs - last < PRESENCE_HEARTBEAT_SYNC_MIN_INTERVAL_MS) {
        return;
      }
    }
    this.lastHeartbeatSyncedAt.set(userId, nowMs);

    if (!this.env.USER_REALTIME) return;
    const registryId = this.env.USER_REALTIME.idFromName(
      PRESENCE_REGISTRY_DO_NAME,
    );
    const registryStub = this.env.USER_REALTIME.get(registryId);
    await registryStub.fetch('https://realtime.internal/presence/heartbeat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        userId,
        ttlMs: DEFAULT_ONLINE_PRESENCE_TTL_MS,
        nowMs,
      }),
    });
  }

  private async syncPresenceOffline(userId: string): Promise<void> {
    if (!userId || userId === PRESENCE_REGISTRY_DO_NAME) return;
    this.lastHeartbeatSyncedAt.delete(userId);
    if (!this.env.USER_REALTIME) return;
    const registryId = this.env.USER_REALTIME.idFromName(
      PRESENCE_REGISTRY_DO_NAME,
    );
    const registryStub = this.env.USER_REALTIME.get(registryId);
    await registryStub.fetch('https://realtime.internal/presence/offline', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId }),
    });
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);

    // Presence registry endpoints (served by PRESENCE_REGISTRY_DO_NAME instance)
    if (url.pathname === '/presence/heartbeat' && request.method === 'POST') {
      const body = (await request.json().catch(() => null)) as {
        userId?: unknown;
        ttlMs?: unknown;
        nowMs?: unknown;
      } | null;
      const userId = typeof body?.userId === 'string' ? body.userId.trim() : '';
      if (!userId) {
        return Response.json(
          { ok: false, error: 'Missing userId' },
          { status: 400 },
        );
      }
      const ttlMs =
        typeof body?.ttlMs === 'number' && Number.isFinite(body.ttlMs)
          ? body.ttlMs
          : DEFAULT_ONLINE_PRESENCE_TTL_MS;
      const nowMs =
        typeof body?.nowMs === 'number' && Number.isFinite(body.nowMs)
          ? body.nowMs
          : this.nowFn();
      const expiresAt = await this.presenceStore.markOnline(userId, {
        ttlMs,
        nowMs,
      });
      return Response.json({ ok: true, userId, expiresAt });
    }

    if (url.pathname === '/presence/offline' && request.method === 'POST') {
      const body = (await request.json().catch(() => null)) as {
        userId?: unknown;
      } | null;
      const userId = typeof body?.userId === 'string' ? body.userId.trim() : '';
      if (!userId) {
        return Response.json(
          { ok: false, error: 'Missing userId' },
          { status: 400 },
        );
      }
      await this.presenceStore.markOffline(userId);
      return Response.json({ ok: true, userId });
    }

    if (url.pathname === '/presence/query' && request.method === 'POST') {
      const body = (await request.json().catch(() => null)) as {
        userIds?: unknown;
        nowMs?: unknown;
      } | null;
      const rawIds = Array.isArray(body?.userIds) ? body.userIds : [];
      const userIds = rawIds.filter(
        (id): id is string => typeof id === 'string' && id.length > 0,
      );
      const nowMs =
        typeof body?.nowMs === 'number' && Number.isFinite(body.nowMs)
          ? body.nowMs
          : this.nowFn();
      const onlineUserIds = await this.presenceStore.filterOnline(
        userIds,
        nowMs,
      );
      return Response.json({ ok: true, onlineUserIds });
    }

    if (url.pathname === '/presence/snapshot' && request.method === 'GET') {
      const rawNowMs = url.searchParams.get('nowMs');
      const parsedNowMs = rawNowMs !== null ? Number(rawNowMs) : Number.NaN;
      const nowMs = Number.isFinite(parsedNowMs) ? parsedNowMs : this.nowFn();
      const rawMaxUsers = url.searchParams.get('maxUsers');
      const parsedMaxUsers =
        rawMaxUsers !== null ? Number(rawMaxUsers) : Number.NaN;
      const maxUsers =
        Number.isFinite(parsedMaxUsers) && parsedMaxUsers > 0
          ? Math.floor(parsedMaxUsers)
          : PRESENCE_SNAPSHOT_MAX_USERS;
      const snapshot = await this.presenceStore.getSnapshot(nowMs, maxUsers);
      return Response.json({ ok: true, ...snapshot });
    }

    if (url.pathname === '/push' && request.method === 'POST') {
      const payload = await request.text();
      const targetUserId = url.searchParams.get('userId') || '';
      const sockets = this.ctx.getWebSockets();
      let delivered = 0;
      for (const ws of sockets) {
        try {
          ws.send(payload);
          delivered += 1;
        } catch {
          try {
            ws.close(1011, 'Send failed');
          } catch {
            // ignore already-closed socket
          }
        }
      }
      if (delivered === 0 && targetUserId) {
        this.scheduleBackground(this.syncPresenceOffline(targetUserId));
      }
      return Response.json({ ok: true, delivered });
    }

    const upgrade = request.headers.get('upgrade');
    if (upgrade && upgrade.toLowerCase() === 'websocket') {
      const userId = url.searchParams.get('userId') || '';
      if (!this.createPair) {
        return new Response('WebSocket upgrade unavailable', { status: 500 });
      }
      const pair = this.createPair();

      this.ctx.acceptWebSocket(pair.server, userId ? [userId] : undefined);
      if (userId) {
        this.scheduleBackground(this.syncPresenceHeartbeat(userId, true));
      }
      try {
        pair.server.send(
          JSON.stringify({
            type: 'connected',
            userId,
            timestamp: new Date(this.nowFn()).toISOString(),
          }),
        );
      } catch {
        // ignore initial send failure
      }

      if (pair.createUpgradeResponse) {
        return pair.createUpgradeResponse();
      }
      return Response.json({ ok: true, upgraded: true, userId });
    }

    return new Response('Not found', { status: 404 });
  }

  async webSocketMessage(
    ws: TWebSocket,
    message: string | ArrayBuffer,
  ): Promise<void> {
    if (typeof message !== 'string') return;
    const userId = this.getSocketUserId(ws);

    if (message === 'ping') {
      ws.send('pong');
      if (userId) {
        this.scheduleBackground(this.syncPresenceHeartbeat(userId, false));
      }
      return;
    }
    try {
      const parsed = JSON.parse(message) as { type?: string };
      if (parsed?.type === 'ping') {
        ws.send(
          JSON.stringify({
            type: 'pong',
            timestamp: new Date(this.nowFn()).toISOString(),
          }),
        );
        if (userId) {
          this.scheduleBackground(this.syncPresenceHeartbeat(userId, false));
        }
      }
    } catch {
      // Ignore unrecognized client messages
    }
  }

  async webSocketClose(
    ws: TWebSocket,
    code: number,
    reason: string,
    _wasClean: boolean,
  ): Promise<void> {
    const userId = this.getSocketUserId(ws);
    try {
      ws.close(code, reason);
    } catch {
      // already closed
    }
    if (userId) {
      const remaining = this.ctx
        .getWebSockets(userId)
        .filter((socket) => socket !== ws);
      if (remaining.length === 0) {
        this.scheduleBackground(this.syncPresenceOffline(userId));
      }
    }
  }

  async webSocketError(ws: TWebSocket): Promise<void> {
    const userId = this.getSocketUserId(ws);
    try {
      ws.close(1011, 'WebSocket error');
    } catch {
      // already closed
    }
    if (userId) {
      const remaining = this.ctx
        .getWebSockets(userId)
        .filter((socket) => socket !== ws);
      if (remaining.length === 0) {
        this.scheduleBackground(this.syncPresenceOffline(userId));
      }
    }
  }
}
