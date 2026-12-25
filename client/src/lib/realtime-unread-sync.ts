export const DEFAULT_UNREAD_SYNC_DEBOUNCE_MS = 600;

export interface IncomingNotificationUnreadPayload {
  unreadCount?: number;
  unreadDelta?: number;
  syncUnread?: boolean;
}

/**
 * Computes the next notification unread count from an incoming `notification:new`
 * real-time payload. Supports both full payloads (with exact `unreadCount`) and
 * lightweight fan-out payloads (with `unreadDelta` / `syncUnread: true`), avoiding
 * NaN or regressions on legacy/partial payloads.
 */
export function resolveIncomingNotificationUnreadCount(
  currentUnread: number,
  payload: IncomingNotificationUnreadPayload,
): number {
  if (
    typeof payload.unreadCount === 'number' &&
    Number.isFinite(payload.unreadCount)
  ) {
    return Math.max(0, Math.floor(payload.unreadCount));
  }
  const safeCurrent =
    typeof currentUnread === 'number' && Number.isFinite(currentUnread)
      ? Math.max(0, Math.floor(currentUnread))
      : 0;
  const delta =
    typeof payload.unreadDelta === 'number' &&
    Number.isFinite(payload.unreadDelta)
      ? Math.max(0, Math.floor(payload.unreadDelta))
      : 1;
  return safeCurrent + delta;
}

/**
 * Returns true when an incoming `notification:new` payload should trigger a
 * debounced server sync to reconcile the exact unread count (e.g. accounting
 * for muted words or muted threads).
 */
export function shouldSyncNotificationUnread(
  payload: IncomingNotificationUnreadPayload,
): boolean {
  return (
    Boolean(payload.syncUnread) ||
    typeof payload.unreadCount !== 'number' ||
    !Number.isFinite(payload.unreadCount)
  );
}

export interface DebouncedTaskController {
  schedule(): void;
  cancel(): void;
  flush(): void;
}

export function createDebouncedTask(
  task: () => void,
  delayMs: number = DEFAULT_UNREAD_SYNC_DEBOUNCE_MS,
  timers?: {
    setTimeout: (
      fn: () => void,
      delay: number,
    ) => ReturnType<typeof setTimeout>;
    clearTimeout: (id: ReturnType<typeof setTimeout>) => void;
  },
): DebouncedTaskController {
  let timerId: ReturnType<typeof setTimeout> | null = null;
  const setTimer =
    timers?.setTimeout ?? ((fn: () => void, ms: number) => setTimeout(fn, ms));
  const clearTimer =
    timers?.clearTimeout ??
    ((id: ReturnType<typeof setTimeout>) => clearTimeout(id));

  return {
    schedule() {
      if (timerId !== null) {
        clearTimer(timerId);
      }
      timerId = setTimer(
        () => {
          timerId = null;
          task();
        },
        Math.max(0, delayMs),
      );
    },
    cancel() {
      if (timerId !== null) {
        clearTimer(timerId);
        timerId = null;
      }
    },
    flush() {
      if (timerId !== null) {
        clearTimer(timerId);
        timerId = null;
        task();
      }
    },
  };
}
