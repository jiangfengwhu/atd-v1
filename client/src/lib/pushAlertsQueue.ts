import type { PushAlertKey, PushAlerts } from '@/lib/api';
import {
  createSerialOptimisticQueue,
  type SerialOptimisticQueueState,
} from '@/lib/serialOptimisticQueue';

export type SavingPushAlertKeys = Partial<Record<PushAlertKey, boolean>>;

export interface PushAlertsControllerState {
  alerts: PushAlerts;
  savingKeys: SavingPushAlertKeys;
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

function toPushAlertsState(
  state: SerialOptimisticQueueState<PushAlerts>,
): PushAlertsControllerState {
  return {
    alerts: state.value,
    savingKeys: state.savingKeys,
  };
}

export function createPushAlertsController(
  options: PushAlertsControllerOptions,
): PushAlertsController {
  const queue = createSerialOptimisticQueue<PushAlerts, Partial<PushAlerts>>({
    initialValue: options.initialAlerts,
    buildPayload: (_committed, key, targetValue) => ({
      [key]: targetValue,
    }),
    save: options.saveAlert,
    onStateChange: (state) => {
      options.onStateChange(toPushAlertsState(state));
    },
    canEnqueue: options.canEnqueue,
    onCommitted: options.onCommitted,
    onError: options.onError,
  });

  return {
    toggle(key: PushAlertKey): boolean {
      const currentValue = queue.getState().value[key];
      return queue.setValue(key, !currentValue);
    },

    setValue: queue.setValue,

    reset(nextAlerts?: PushAlerts) {
      queue.reset(nextAlerts);
    },

    getState: () => toPushAlertsState(queue.getState()),
  };
}
