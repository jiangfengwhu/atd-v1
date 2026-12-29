import type { DmReadAllBox } from '@shared/dm';
import type {
  DirectMessageItem,
  DmReactionItem,
  DmRequestStatus,
  NotificationItem,
  NotificationType,
  UnreadByType,
} from '@/lib/api';

export type RealtimeConnectionStatus =
  'connecting' | 'connected' | 'reconnecting' | 'offline' | 'disconnected';

export type RealtimeEvent =
  | {
      type: 'connected';
      userId: string;
      timestamp: string;
      reconnected?: boolean;
    }
  | {
      type: 'notification:new';
      notification: NotificationItem;
      unreadCount?: number;
      unreadByType?: UnreadByType;
      unreadDelta?: number;
      syncUnread?: boolean;
    }
  | {
      type: 'notification:read';
      unreadCount: number;
      unreadByType?: UnreadByType;
      ids?: string[];
      groupKey?: string;
      all?: boolean;
      category?: NotificationType;
    }
  | {
      type: 'notification:unread';
      unreadCount: number;
      unreadByType?: UnreadByType;
      ids?: string[];
      groupKey?: string;
    }
  | {
      type: 'notification:deleted';
      unreadCount: number;
      unreadByType?: UnreadByType;
      id?: string;
      groupKey?: string;
      all?: boolean;
      unreadOnly?: boolean;
      category?: NotificationType;
    }
  | {
      type: 'dm:new';
      message: DirectMessageItem & { conversationKey?: string };
      sender: {
        id: string;
        nickname: string;
        avatarSeed: string;
        avatarUrl: string;
        bio: string;
      };
      receiverId: string;
      totalUnread: number;
      requestStatus?: DmRequestStatus;
      isMuted?: boolean;
      requestCount?: number;
    }
  | {
      type: 'dm:state_updated';
      peerId: string;
      requestStatus: DmRequestStatus;
      muted: boolean;
      left?: boolean;
      totalUnread: number;
      requestCount: number;
    }
  | { type: 'dm:read'; peerId: string; totalUnread: number }
  | {
      type: 'dm:unread';
      peerId: string;
      markedUnreadAt: string;
      totalUnread: number;
    }
  | {
      type: 'dm:read_all';
      box: DmReadAllBox;
      totalUnread: number;
    }
  | { type: 'dm:peer_read'; peerId: string; readAt: string }
  | {
      type: 'dm:reaction';
      peerId: string;
      messageId: string;
      reactions: DmReactionItem[];
    }
  | {
      type: 'dm:recalled';
      peerId: string;
      messageId: string;
      recalledAt: string;
      totalUnread: number;
    }
  | { type: 'pong'; timestamp?: string };

type RealtimeListener = (event: RealtimeEvent) => void;
type RealtimeStatusListener = (status: RealtimeConnectionStatus) => void;

const HEARTBEAT_INTERVAL_MS = 45_000;
const BASE_RECONNECT_MS = 1_000;
const MAX_RECONNECT_MS = 30_000;

export class RealtimeClient {
  private ws: WebSocket | null = null;
  private shouldStayConnected = false;
  private reconnectAttempts = 0;
  private reconnectTimer: number | null = null;
  private heartbeatTimer: number | null = null;
  private listeners = new Set<RealtimeListener>();
  private statusListeners = new Set<RealtimeStatusListener>();
  private status: RealtimeConnectionStatus = 'disconnected';
  private hasConnectedOnce = false;
  private pendingReconnectSync = false;
  private visibilityBound = false;
  private networkBound = false;

  private isBrowserOnline(): boolean {
    return typeof navigator === 'undefined' || navigator.onLine !== false;
  }

  private handleVisibilityChange = () => {
    if (
      document.visibilityState === 'visible' &&
      this.shouldStayConnected &&
      this.isBrowserOnline() &&
      (!this.ws || this.ws.readyState === WebSocket.CLOSED)
    ) {
      if (this.hasConnectedOnce) {
        this.pendingReconnectSync = true;
      }
      this.clearReconnectTimer();
      this.openSocket();
    }
  };

  private handleOffline = () => {
    if (!this.shouldStayConnected) return;
    this.clearReconnectTimer();
    this.clearHeartbeat();
    if (this.hasConnectedOnce) {
      this.pendingReconnectSync = true;
    }
    if (this.ws) {
      const socket = this.ws;
      this.ws = null;
      try {
        socket.close(1000, 'Browser offline');
      } catch {
        // ignore close errors
      }
    }
    this.setStatus('offline');
  };

  private handleOnline = () => {
    if (!this.shouldStayConnected) return;
    this.reconnectAttempts = 0;
    this.clearReconnectTimer();
    if (this.hasConnectedOnce) {
      this.pendingReconnectSync = true;
    }
    if (
      !this.ws ||
      this.ws.readyState === WebSocket.CLOSED ||
      this.ws.readyState === WebSocket.CLOSING
    ) {
      this.openSocket();
    }
  };

  getStatus(): RealtimeConnectionStatus {
    return this.status;
  }

  subscribeStatus(listener: RealtimeStatusListener): () => void {
    this.statusListeners.add(listener);
    try {
      listener(this.status);
    } catch (err) {
      console.error('Realtime status listener error:', err);
    }
    return () => {
      this.statusListeners.delete(listener);
    };
  }

  private setStatus(next: RealtimeConnectionStatus) {
    if (this.status === next) return;
    this.status = next;
    for (const listener of this.statusListeners) {
      try {
        listener(next);
      } catch (err) {
        console.error('Realtime status listener error:', err);
      }
    }
  }

  connect() {
    this.shouldStayConnected = true;
    if (!this.visibilityBound && typeof document !== 'undefined') {
      document.addEventListener(
        'visibilitychange',
        this.handleVisibilityChange,
      );
      this.visibilityBound = true;
    }
    if (
      !this.networkBound &&
      typeof window !== 'undefined' &&
      typeof window.addEventListener === 'function'
    ) {
      window.addEventListener('online', this.handleOnline);
      window.addEventListener('offline', this.handleOffline);
      this.networkBound = true;
    }
    if (
      this.ws &&
      (this.ws.readyState === WebSocket.OPEN ||
        this.ws.readyState === WebSocket.CONNECTING)
    ) {
      return;
    }
    this.openSocket();
  }

  reconnectNow() {
    if (!this.shouldStayConnected) return;
    if (!this.isBrowserOnline()) {
      this.clearReconnectTimer();
      if (this.hasConnectedOnce) {
        this.pendingReconnectSync = true;
      }
      this.setStatus('offline');
      return;
    }
    if (
      this.ws &&
      (this.ws.readyState === WebSocket.OPEN ||
        this.ws.readyState === WebSocket.CONNECTING)
    ) {
      return;
    }
    this.clearReconnectTimer();
    this.reconnectAttempts = 0;
    this.pendingReconnectSync = true;
    this.openSocket();
  }

  disconnect() {
    this.shouldStayConnected = false;
    this.reconnectAttempts = 0;
    this.hasConnectedOnce = false;
    this.pendingReconnectSync = false;
    this.clearReconnectTimer();
    this.clearHeartbeat();
    if (this.visibilityBound && typeof document !== 'undefined') {
      document.removeEventListener(
        'visibilitychange',
        this.handleVisibilityChange,
      );
      this.visibilityBound = false;
    }
    if (
      this.networkBound &&
      typeof window !== 'undefined' &&
      typeof window.removeEventListener === 'function'
    ) {
      window.removeEventListener('online', this.handleOnline);
      window.removeEventListener('offline', this.handleOffline);
      this.networkBound = false;
    }
    if (this.ws) {
      const socket = this.ws;
      this.ws = null;
      try {
        socket.close(1000, 'Client disconnect');
      } catch {
        // ignore close errors
      }
    }
    this.setStatus('disconnected');
  }

  subscribe(listener: RealtimeListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private openSocket() {
    if (!this.shouldStayConnected || typeof window === 'undefined') return;
    if (!this.isBrowserOnline()) {
      if (this.hasConnectedOnce) {
        this.pendingReconnectSync = true;
      }
      this.setStatus('offline');
      return;
    }

    this.setStatus(
      this.hasConnectedOnce ||
        this.pendingReconnectSync ||
        this.reconnectAttempts > 0
        ? 'reconnecting'
        : 'connecting',
    );

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/api/ws`;

    let socket: WebSocket;
    try {
      socket = new WebSocket(wsUrl);
    } catch {
      this.pendingReconnectSync = true;
      this.setStatus('reconnecting');
      this.scheduleReconnect();
      return;
    }

    this.ws = socket;

    socket.onopen = () => {
      if (this.ws !== socket) return;
      this.reconnectAttempts = 0;
      this.startHeartbeat();
      this.setStatus('connected');
    };

    socket.onmessage = (event) => {
      if (this.ws !== socket) return;
      if (typeof event.data !== 'string' || event.data === 'pong') {
        return;
      }
      try {
        const parsed = JSON.parse(event.data) as RealtimeEvent;
        if (!parsed || typeof parsed.type !== 'string') return;
        let payload: RealtimeEvent = parsed;
        if (parsed.type === 'connected') {
          this.setStatus('connected');
          const reconnected =
            this.hasConnectedOnce || this.pendingReconnectSync;
          this.hasConnectedOnce = true;
          this.pendingReconnectSync = false;
          payload = { ...parsed, reconnected };
        }
        for (const listener of this.listeners) {
          try {
            listener(payload);
          } catch (err) {
            console.error('Realtime listener error:', err);
          }
        }
      } catch {
        // Ignore non-JSON frames
      }
    };

    socket.onclose = () => {
      if (this.ws === socket) {
        this.ws = null;
      } else {
        return;
      }
      this.clearHeartbeat();
      if (this.shouldStayConnected) {
        this.pendingReconnectSync = true;
        if (!this.isBrowserOnline()) {
          this.setStatus('offline');
        } else {
          this.setStatus('reconnecting');
          this.scheduleReconnect();
        }
      } else {
        this.setStatus('disconnected');
      }
    };

    socket.onerror = () => {
      // onclose handles cleanup and backoff reconnect
    };
  }

  private startHeartbeat() {
    this.clearHeartbeat();
    this.heartbeatTimer = window.setInterval(() => {
      if (
        document.visibilityState === 'visible' &&
        this.ws &&
        this.ws.readyState === WebSocket.OPEN
      ) {
        try {
          this.ws.send('ping');
        } catch {
          // ignore
        }
      }
    }, HEARTBEAT_INTERVAL_MS);
  }

  private scheduleReconnect() {
    if (
      !this.shouldStayConnected ||
      this.reconnectTimer !== null ||
      !this.isBrowserOnline()
    ) {
      return;
    }
    const delay = Math.min(
      MAX_RECONNECT_MS,
      BASE_RECONNECT_MS * 2 ** this.reconnectAttempts,
    );
    this.reconnectAttempts += 1;
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      this.openSocket();
    }, delay);
  }

  private clearReconnectTimer() {
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private clearHeartbeat() {
    if (this.heartbeatTimer !== null) {
      window.clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
  }
}

export const realtimeClient = new RealtimeClient();
