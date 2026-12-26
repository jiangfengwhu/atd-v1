import type { PushAlertKey, PushAlerts } from '@/lib/api';

export type SavingPushAlertKeys = Partial<Record<PushAlertKey, boolean>>;

export interface PushAlertsControllerState {
  alerts: PushAlerts;
  savingKeys: SavingPushAlertKeys;
}

interface PendingPushAlertTask {
  key: PushAlertKey;
  targetValue: boolean;
}

export interface PushAlertsControllerOptions {
  initialAlerts: PushAlerts;
  saveAlert: (
    patch: Partial<PushAlerts>,
    key: PushAlertKey,
    targetValue: boolean,
  ) => Promise<PushAlerts>;
  onStateChange: (state: PushAlertsControllerState) => void;
  onCommitted?: (alerts: PushAlerts) => void;
  onError?: (error: unknown, key: PushAlertKey) => void;
  canEnqueue?: () => boolean;
}

export interface PushAlertsController {
  toggle: (key: PushAlertKey) => boolean;
  setValue: (key: PushAlertKey, value: boolean) => boolean;
  reset: (nextAlerts?: PushAlerts) => void;
  getState: () => PushAlertsControllerState;
}

export function createPushAlertsController(
  options: PushAlertsControllerOptions,
): PushAlertsController {
  let committed: PushAlerts = { ...options.initialAlerts };
  let inFlight: PendingPushAlertTask | null = null;
  const queue: PendingPushAlertTask[] = [];
  let sessionId = 0;

  const computeState = (): PushAlertsControllerState => {
    const alerts: PushAlerts = { ...committed };
    const savingKeys: SavingPushAlertKeys = {};

    if (inFlight) {
      alerts[inFlight.key] = inFlight.targetValue;
      savingKeys[inFlight.key] = true;
    }

    for (const task of queue) {
      alerts[task.key] = task.targetValue;
      savingKeys[task.key] = true;
    }

    return { alerts, savingKeys };
  };

  const emit = () => {
    options.onStateChange(computeState());
  };

  const drain = async () => {
    if (inFlight) return;

    while (queue.length > 0) {
      const task = queue.shift();
      if (!task) break;

      inFlight = task;
      const activeSessionId = sessionId;
      const patch: Partial<PushAlerts> = { [task.key]: task.targetValue };

      try {
        const saved = await options.saveAlert(
          patch,
          task.key,
          task.targetValue,
        );
        if (activeSessionId !== sessionId) {
          return;
        }
        committed = { ...saved };
        inFlight = null;
        options.onCommitted?.({ ...committed });
        emit();
      } catch (error) {
        if (activeSessionId !== sessionId) {
          return;
        }
        inFlight = null;
        emit();
        options.onError?.(error, task.key);
      }
    }
  };

  const enqueueValue = (key: PushAlertKey, value: boolean): boolean => {
    if (options.canEnqueue && !options.canEnqueue()) {
      return false;
    }
    if (inFlight?.key === key || queue.some((item) => item.key === key)) {
      return false;
    }
    const currentValue = computeState().alerts[key];
    if (currentValue === value) {
      return false;
    }

    queue.push({ key, targetValue: value });
    emit();
    void drain();
    return true;
  };

  return {
    toggle(key: PushAlertKey): boolean {
      const currentValue = computeState().alerts[key];
      return enqueueValue(key, !currentValue);
    },

    setValue: enqueueValue,

    reset(nextAlerts?: PushAlerts) {
      sessionId += 1;
      if (nextAlerts) {
        committed = { ...nextAlerts };
      }
      inFlight = null;
      queue.length = 0;
      emit();
    },

    getState: computeState,
  };
}
