import { DurableObject } from 'cloudflare:workers';
import type { Bindings } from '../types';
import {
  DEFAULT_ONLINE_PRESENCE_TTL_MS,
  PRESENCE_HEARTBEAT_SYNC_MIN_INTERVAL_MS,
  PRESENCE_REGISTRY_DO_NAME,
  PRESENCE_SNAPSHOT_MAX_USERS,
  RealtimePresenceStore,
  UserRealtimeHubController,
} from './presence';

export {
  DEFAULT_ONLINE_PRESENCE_TTL_MS,
  PRESENCE_HEARTBEAT_SYNC_MIN_INTERVAL_MS,
  PRESENCE_REGISTRY_DO_NAME,
  PRESENCE_SNAPSHOT_MAX_USERS,
  RealtimePresenceStore,
};

/**
 * Per-user Durable Object using the WebSocket Hibernation API to fan out
 * real-time notification and direct-message events across active tabs,
 * and also hosts the lightweight online presence registry instance
 * (`PRESENCE_REGISTRY_DO_NAME`) for batch online subscriber lookups.
 */
export class UserRealtimeHub extends DurableObject<Bindings> {
  private readonly controller: UserRealtimeHubController;

  constructor(ctx: DurableObjectState, env: Bindings) {
    super(ctx, env);
    // Note: Do not auto-respond to 'ping' without waking the DO so heartbeat
    // messages refresh the user's online presence TTL window.
    this.controller = new UserRealtimeHubController(
      {
        storage: ctx.storage,
        getWebSockets: (tag) => ctx.getWebSockets(tag),
        getTags: (ws) => ctx.getTags(ws as unknown as WebSocket),
        acceptWebSocket: (ws, tags) =>
          ctx.acceptWebSocket(ws as unknown as WebSocket, tags),
        waitUntil: (promise) => ctx.waitUntil(promise),
      },
      env,
      {
        createPair: () => {
          const pair = new WebSocketPair();
          const client = pair[0];
          const server = pair[1];
          return {
            client,
            server,
            createUpgradeResponse: () =>
              new Response(null, {
                status: 101,
                webSocket: client,
              }),
          };
        },
      },
    );
  }

  async fetch(request: Request): Promise<Response> {
    return this.controller.fetch(request);
  }

  async webSocketMessage(
    ws: WebSocket,
    message: string | ArrayBuffer,
  ): Promise<void> {
    await this.controller.webSocketMessage(ws, message);
  }

  async webSocketClose(
    ws: WebSocket,
    code: number,
    reason: string,
    wasClean: boolean,
  ): Promise<void> {
    await this.controller.webSocketClose(ws, code, reason, wasClean);
  }

  async webSocketError(ws: WebSocket): Promise<void> {
    await this.controller.webSocketError(ws);
  }
}
