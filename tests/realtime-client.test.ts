import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';
import {
  RealtimeClient,
  type RealtimeConnectionStatus,
  type RealtimeEvent,
} from '../client/src/lib/realtime';

class FakeWebSocket {
  static readonly CONNECTING = 0;
  static readonly OPEN = 1;
  static readonly CLOSING = 2;
  static readonly CLOSED = 3;
  static instances: FakeWebSocket[] = [];

  readonly CONNECTING = 0;
  readonly OPEN = 1;
  readonly CLOSING = 2;
  readonly CLOSED = 3;

  url: string;
  readyState = FakeWebSocket.CONNECTING;
  onopen: ((ev: Event) => void) | null = null;
  onmessage: ((ev: MessageEvent) => void) | null = null;
  onclose: ((ev: CloseEvent) => void) | null = null;
  onerror: ((ev: Event) => void) | null = null;
  sent: string[] = [];

  constructor(url: string) {
    this.url = url;
    FakeWebSocket.instances.push(this);
  }

  send(data: string) {
    this.sent.push(data);
  }

  close() {
    this.readyState = FakeWebSocket.CLOSED;
    this.onclose?.({} as CloseEvent);
  }

  emitOpen() {
    this.readyState = FakeWebSocket.OPEN;
    this.onopen?.({} as Event);
  }

  emitMessage(payload: unknown) {
    const data =
      typeof payload === 'string' ? payload : JSON.stringify(payload);
    this.onmessage?.({ data } as MessageEvent);
  }

  emitUnexpectedClose() {
    this.readyState = FakeWebSocket.CLOSED;
    this.onclose?.({} as CloseEvent);
  }
}

describe('RealtimeClient connection status and reconnect tracking', () => {
  const originalWindow = globalThis.window;
  const originalDocument = globalThis.document;
  const originalWebSocket = globalThis.WebSocket;

  let scheduledTimeouts: Array<{ id: number; fn: () => void; delay: number }> =
    [];
  let nextTimerId = 1;
  let visibilityListeners: Array<() => void> = [];
  let windowListeners: Record<string, Array<() => void>> = {};
  let visibilityState: 'visible' | 'hidden' = 'visible';
  let navigatorOnline = true;
  const originalNavigator = globalThis.navigator;

  beforeEach(() => {
    FakeWebSocket.instances = [];
    scheduledTimeouts = [];
    nextTimerId = 1;
    visibilityListeners = [];
    windowListeners = {};
    visibilityState = 'visible';
    navigatorOnline = true;

    Object.defineProperty(globalThis, 'WebSocket', {
      value: FakeWebSocket,
      configurable: true,
      writable: true,
    });

    Object.defineProperty(globalThis, 'navigator', {
      value: {
        get onLine() {
          return navigatorOnline;
        },
      },
      configurable: true,
      writable: true,
    });

    Object.defineProperty(globalThis, 'window', {
      value: {
        location: {
          protocol: 'http:',
          host: '127.0.0.1:8787',
        },
        addEventListener: (event: string, listener: () => void) => {
          windowListeners[event] ??= [];
          windowListeners[event].push(listener);
        },
        removeEventListener: (event: string, listener: () => void) => {
          if (!windowListeners[event]) return;
          windowListeners[event] = windowListeners[event].filter(
            (l) => l !== listener,
          );
        },
        setTimeout: (fn: () => void, delay: number) => {
          const id = nextTimerId++;
          scheduledTimeouts.push({ id, fn, delay });
          return id;
        },
        clearTimeout: (id: number) => {
          scheduledTimeouts = scheduledTimeouts.filter((t) => t.id !== id);
        },
        setInterval: () => nextTimerId++,
        clearInterval: () => {},
      },
      configurable: true,
      writable: true,
    });

    Object.defineProperty(globalThis, 'document', {
      value: {
        get visibilityState() {
          return visibilityState;
        },
        addEventListener: (event: string, listener: () => void) => {
          if (event === 'visibilitychange') {
            visibilityListeners.push(listener);
          }
        },
        removeEventListener: (event: string, listener: () => void) => {
          if (event === 'visibilitychange') {
            visibilityListeners = visibilityListeners.filter(
              (l) => l !== listener,
            );
          }
        },
      },
      configurable: true,
      writable: true,
    });
  });

  afterEach(() => {
    Object.defineProperty(globalThis, 'window', {
      value: originalWindow,
      configurable: true,
      writable: true,
    });
    Object.defineProperty(globalThis, 'document', {
      value: originalDocument,
      configurable: true,
      writable: true,
    });
    Object.defineProperty(globalThis, 'WebSocket', {
      value: originalWebSocket,
      configurable: true,
      writable: true,
    });
    Object.defineProperty(globalThis, 'navigator', {
      value: originalNavigator,
      configurable: true,
      writable: true,
    });
  });

  it('tracks connecting -> connected -> reconnecting -> connected -> disconnected and marks reconnected flag accurately', () => {
    const client = new RealtimeClient();
    const statuses: RealtimeConnectionStatus[] = [];
    const events: RealtimeEvent[] = [];

    client.subscribeStatus((status) => statuses.push(status));
    client.subscribe((event) => events.push(event));

    assert.deepEqual(statuses, ['disconnected']);

    // Initial connection
    client.connect();
    assert.equal(FakeWebSocket.instances.length, 1);
    assert.equal(client.getStatus(), 'connecting');

    const firstSocket = FakeWebSocket.instances[0];
    firstSocket.emitOpen();
    assert.equal(client.getStatus(), 'connected');

    firstSocket.emitMessage({
      type: 'connected',
      userId: 'user-1',
      timestamp: '2026-12-22T00:00:00.000Z',
    });
    assert.equal(events.length, 1);
    assert.equal(events[0].type, 'connected');
    if (events[0].type === 'connected') {
      assert.equal(events[0].reconnected, false);
    }

    // Unexpected disconnect -> reconnecting
    firstSocket.emitUnexpectedClose();
    assert.equal(client.getStatus(), 'reconnecting');
    assert.equal(scheduledTimeouts.length, 1);

    // Fire reconnect timer
    const reconnectTask = scheduledTimeouts.shift();
    assert.ok(reconnectTask);
    reconnectTask.fn();

    assert.equal(FakeWebSocket.instances.length, 2);
    assert.equal(client.getStatus(), 'reconnecting');

    const secondSocket = FakeWebSocket.instances[1];
    secondSocket.emitOpen();
    assert.equal(client.getStatus(), 'connected');

    secondSocket.emitMessage({
      type: 'connected',
      userId: 'user-1',
      timestamp: '2026-12-22T00:01:00.000Z',
    });
    assert.equal(events.length, 2);
    assert.equal(events[1].type, 'connected');
    if (events[1].type === 'connected') {
      assert.equal(events[1].reconnected, true);
    }

    // Explicit disconnect resets state so next connect is a fresh initial connection
    client.disconnect();
    assert.equal(client.getStatus(), 'disconnected');
    assert.deepEqual(statuses, [
      'disconnected',
      'connecting',
      'connected',
      'reconnecting',
      'connected',
      'disconnected',
    ]);

    client.connect();
    assert.equal(client.getStatus(), 'connecting');
    const thirdSocket = FakeWebSocket.instances[2];
    thirdSocket.emitOpen();
    thirdSocket.emitMessage({
      type: 'connected',
      userId: 'user-1',
      timestamp: '2026-12-22T00:02:00.000Z',
    });
    assert.equal(events.length, 3);
    if (events[2].type === 'connected') {
      assert.equal(events[2].reconnected, false);
    }

    client.disconnect();
  });

  it('reconnects immediately when tab becomes visible after a drop', () => {
    const client = new RealtimeClient();
    const events: RealtimeEvent[] = [];
    client.subscribe((event) => events.push(event));

    client.connect();
    const firstSocket = FakeWebSocket.instances[0];
    firstSocket.emitOpen();
    firstSocket.emitMessage({
      type: 'connected',
      userId: 'user-2',
      timestamp: '2026-12-22T00:00:00.000Z',
    });

    visibilityState = 'hidden';
    firstSocket.emitUnexpectedClose();
    assert.equal(client.getStatus(), 'reconnecting');
    assert.equal(scheduledTimeouts.length, 1);

    visibilityState = 'visible';
    for (const listener of visibilityListeners) {
      listener();
    }

    // Timer cleared and new socket opened immediately
    assert.equal(scheduledTimeouts.length, 0);
    assert.equal(FakeWebSocket.instances.length, 2);

    const secondSocket = FakeWebSocket.instances[1];
    secondSocket.emitOpen();
    secondSocket.emitMessage({
      type: 'connected',
      userId: 'user-2',
      timestamp: '2026-12-22T00:00:10.000Z',
    });
    assert.equal(events.length, 2);
    if (events[1].type === 'connected') {
      assert.equal(events[1].reconnected, true);
    }

    client.disconnect();
  });

  it('pauses reconnect timers when offline and immediately reconnects with reconnected flag on online', () => {
    const client = new RealtimeClient();
    const events: RealtimeEvent[] = [];
    client.subscribe((event) => events.push(event));

    client.connect();
    const firstSocket = FakeWebSocket.instances[0];
    firstSocket.emitOpen();
    firstSocket.emitMessage({
      type: 'connected',
      userId: 'user-3',
      timestamp: '2026-12-22T00:00:00.000Z',
    });

    // Drop once to schedule a backoff timer, then go offline
    firstSocket.emitUnexpectedClose();
    assert.equal(scheduledTimeouts.length, 1);

    navigatorOnline = false;
    for (const listener of windowListeners.offline ?? []) {
      listener();
    }
    // Reconnect timer should be paused/cleared while offline and status should report offline
    assert.equal(scheduledTimeouts.length, 0);
    assert.equal(client.getStatus(), 'offline');

    // Coming back online should immediately open a new socket without waiting for timer
    navigatorOnline = true;
    for (const listener of windowListeners.online ?? []) {
      listener();
    }
    assert.equal(FakeWebSocket.instances.length, 2);

    const secondSocket = FakeWebSocket.instances[1];
    secondSocket.emitOpen();
    secondSocket.emitMessage({
      type: 'connected',
      userId: 'user-3',
      timestamp: '2026-12-22T00:01:00.000Z',
    });
    assert.equal(events.length, 2);
    if (events[1].type === 'connected') {
      assert.equal(events[1].reconnected, true);
    }

    client.disconnect();
    assert.equal((windowListeners.online ?? []).length, 0);
    assert.equal((windowListeners.offline ?? []).length, 0);
  });

  it('reports offline when connecting while offline and supports reconnectNow() to clear backoff immediately', () => {
    const client = new RealtimeClient();
    const events: RealtimeEvent[] = [];
    client.subscribe((event) => events.push(event));

    // Calling connect while browser is offline -> status is 'offline', no socket opened
    navigatorOnline = false;
    client.connect();
    assert.equal(client.getStatus(), 'offline');
    assert.equal(FakeWebSocket.instances.length, 0);

    // Calling reconnectNow while still offline keeps status 'offline' without opening socket
    client.reconnectNow();
    assert.equal(client.getStatus(), 'offline');
    assert.equal(FakeWebSocket.instances.length, 0);

    // Once browser is back online, reconnectNow() opens a socket immediately
    navigatorOnline = true;
    client.reconnectNow();
    assert.equal(FakeWebSocket.instances.length, 1);

    const firstSocket = FakeWebSocket.instances[0];
    firstSocket.emitOpen();
    firstSocket.emitMessage({
      type: 'connected',
      userId: 'user-4',
      timestamp: '2026-12-22T00:00:00.000Z',
    });
    assert.equal(client.getStatus(), 'connected');

    // Drop connection -> enters reconnecting with backoff timer
    firstSocket.emitUnexpectedClose();
    assert.equal(client.getStatus(), 'reconnecting');
    assert.equal(scheduledTimeouts.length, 1);

    // Manual reconnectNow() clears backoff timer and opens a new socket immediately
    client.reconnectNow();
    assert.equal(scheduledTimeouts.length, 0);
    assert.equal(FakeWebSocket.instances.length, 2);

    const secondSocket = FakeWebSocket.instances[1];
    secondSocket.emitOpen();
    secondSocket.emitMessage({
      type: 'connected',
      userId: 'user-4',
      timestamp: '2026-12-22T00:01:00.000Z',
    });
    assert.equal(client.getStatus(), 'connected');
    assert.equal(events.length, 2);
    if (events[1].type === 'connected') {
      assert.equal(events[1].reconnected, true);
    }

    // After explicit disconnect, reconnectNow() is a no-op
    client.disconnect();
    assert.equal(client.getStatus(), 'disconnected');
    client.reconnectNow();
    assert.equal(FakeWebSocket.instances.length, 2);
    assert.equal(client.getStatus(), 'disconnected');
  });
});
