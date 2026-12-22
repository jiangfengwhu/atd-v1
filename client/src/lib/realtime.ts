import type {
  DirectMessageItem,
  NotificationItem,
  NotificationType,
  UnreadByType,
} from '@/lib/api';

export type RealtimeEvent =
  | { type: 'connected'; userId: string; timestamp: string }
  | {
      type: 'notification:new';
      notification: NotificationItem;
      unreadCount: number;
      unreadByType?: UnreadByType;
    }
  | {
      type: 'notification:read';
      unreadCount: number;
      unreadByType?: UnreadByType;
      ids?: string[];
      all?: boolean;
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
    }
  | { type: 'dm:read'; peerId: string; totalUnread: number }
  | { type: 'pong'; timestamp?: string };

type RealtimeListener = (event: RealtimeEvent) => void;
export type RealtimeConnectionState = 'connecting' | 'connected' | 'reconnecting' | 'disconnected';
type RealtimeStateListener = (state: RealtimeConnectionState) => void;
type RealtimeReconnectListener = () => void;

const HEARTBEAT_INTERVAL_MS = 45_000;
const BASE_RECONNECT_MS = 1_000;
const MAX_RECONNECT_MS = 30_000;
const RESYNC_THROTTLE_MS = 2_000;

class RealtimeClient {
  private ws: WebSocket | null = null;
  private shouldStayConnected = false;
  private state: RealtimeConnectionState = 'disconnected';
  private hasConnectedOnce = false;
  private needsReconnectResync = false;
  private reconnectAttempts = 0;
  private reconnectTimer: number | null = null;
  private heartbeatTimer: number | null = null;
  private resyncThrottleTimer: number | null = null;
  private lastResyncAt = 0;
  private listeners = new Set<RealtimeListener>();
  private stateListeners = new Set<RealtimeStateListener>();
  private reconnectListeners = new Set<RealtimeReconnectListener>();
  private browserListenersBound = false;

  private setState(next: RealtimeConnectionState) {
    if (this.state === next) return;
    this.state = next;
    for (const listener of this.stateListeners) {
      try {
        listener(next);
      } catch (err) {
        console.error('Realtime state listener error:', err);
      }
    }
  }

  private notifyReconnect() {
    const now = Date.now();
    const elapsed = now - this.lastResyncAt;
    const emit = () => {
      this.lastResyncAt = Date.now();
      for (const listener of this.reconnectListeners) {
        try {
          listener();
        } catch (err) {
          console.error('Realtime reconnect listener error:', err);
        }
      }
    };

    if (elapsed >= RESYNC_THROTTLE_MS) {
      this.clearResyncThrottleTimer();
      emit();
    } else if (this.resyncThrottleTimer === null) {
      this.resyncThrottleTimer = window.setTimeout(() => {
        this.resyncThrottleTimer = null;
        if (this.shouldStayConnected && this.state === 'connected') {
          emit();
        }
      }, RESYNC_THROTTLE_MS - elapsed);
    }
  }

  private handleVisibilityChange = () => {
    if (
      document.visibilityState === 'visible' &&
      this.shouldStayConnected &&
      (!this.ws || this.ws.readyState === WebSocket.CLOSED)
    ) {
      this.clearReconnectTimer();
      this.openSocket();
    }
  };

  private handleOnline = () => {
    if (
      this.shouldStayConnected &&
      (!this.ws || this.ws.readyState === WebSocket.CLOSED)
    ) {
      this.clearReconnectTimer();
      this.openSocket();
    }
  };

  private handleOffline = () => {
    if (this.shouldStayConnected && this.hasConnectedOnce) {
      this.needsReconnectResync = true;
      this.setState('reconnecting');
    }
  };

  getState(): RealtimeConnectionState {
    return this.state;
  }

  subscribeState(listener: RealtimeStateListener): () => void {
    this.stateListeners.add(listener);
    return () => {
      this.stateListeners.delete(listener);
    };
  }

  onReconnect(listener: RealtimeReconnectListener): () => void {
    this.reconnectListeners.add(listener);
    return () => {
      this.reconnectListeners.delete(listener);
    };
  }

  connect() {
    this.shouldStayConnected = true;
    if (!this.browserListenersBound && typeof document !== 'undefined' && typeof window !== 'undefined') {
      document.addEventListener('visibilitychange', this.handleVisibilityChange);
      window.addEventListener('online', this.handleOnline);
      window.addEventListener('offline', this.handleOffline);
      this.browserListenersBound = true;
    }
    if (
      this.ws &&
      (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)
    ) {
      return;
    }
    this.openSocket();
  }

  disconnect() {
    this.shouldStayConnected = false;
    this.hasConnectedOnce = false;
    this.needsReconnectResync = false;
    this.reconnectAttempts = 0;
    this.clearReconnectTimer();
    this.clearHeartbeat();
    this.clearResyncThrottleTimer();
    if (this.browserListenersBound && typeof document !== 'undefined' && typeof window !== 'undefined') {
      document.removeEventListener('visibilitychange', this.handleVisibilityChange);
      window.removeEventListener('online', this.handleOnline);
      window.removeEventListener('offline', this.handleOffline);
      this.browserListenersBound = false;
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
    this.setState('disconnected');
  }

  subscribe(listener: RealtimeListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private openSocket() {
    if (!this.shouldStayConnected || typeof window === 'undefined') return;

    this.setState(
      this.hasConnectedOnce || this.reconnectAttempts > 0 ? 'reconnecting' : 'connecting'
    );

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/api/ws`;

    let socket: WebSocket;
    try {
      socket = new WebSocket(wsUrl);
    } catch {
      this.setState('reconnecting');
      this.scheduleReconnect();
      return;
    }

    this.ws = socket;

    socket.onopen = () => {
      if (this.ws !== socket) return;
      const wasReconnect = this.needsReconnectResync;
      this.hasConnectedOnce = true;
      this.needsReconnectResync = false;
      this.reconnectAttempts = 0;
      this.setState('connected');
      this.startHeartbeat();
      if (wasReconnect) {
        this.notifyReconnect();
      }
    };

    socket.onmessage = (event) => {
      if (typeof event.data !== 'string' || event.data === 'pong') {
        return;
      }
      try {
        const parsed = JSON.parse(event.data) as RealtimeEvent;
        if (!parsed || typeof parsed.type !== 'string') return;
        for (const listener of this.listeners) {
          try {
            listener(parsed);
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
      }
      this.clearHeartbeat();
      if (this.shouldStayConnected) {
        if (this.hasConnectedOnce) {
          this.needsReconnectResync = true;
        }
        this.setState('reconnecting');
        this.scheduleReconnect();
      } else {
        this.setState('disconnected');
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
    if (!this.shouldStayConnected || this.reconnectTimer !== null) return;
    const delay = Math.min(
      MAX_RECONNECT_MS,
      BASE_RECONNECT_MS * Math.pow(2, this.reconnectAttempts)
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

  private clearResyncThrottleTimer() {
    if (this.resyncThrottleTimer !== null) {
      window.clearTimeout(this.resyncThrottleTimer);
      this.resyncThrottleTimer = null;
    }
  }
}

export const realtimeClient = new RealtimeClient();
