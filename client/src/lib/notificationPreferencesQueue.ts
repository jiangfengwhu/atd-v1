import type { NotificationPreferences } from '@/lib/api';

export type NotificationPreferenceKey = keyof NotificationPreferences;

export type SavingPreferenceKeys = Partial<
  Record<NotificationPreferenceKey, boolean>
>;

export interface NotificationPreferencesControllerState {
  preferences: NotificationPreferences;
  savingKeys: SavingPreferenceKeys;
}

interface PendingToggleTask {
  key: NotificationPreferenceKey;
  targetValue: boolean;
}

export interface NotificationPreferencesControllerOptions {
  initialPreferences: NotificationPreferences;
  savePreferences: (
    next: NotificationPreferences,
  ) => Promise<NotificationPreferences>;
  onStateChange: (state: NotificationPreferencesControllerState) => void;
  onError?: (error: unknown, key: NotificationPreferenceKey) => void;
}

export interface NotificationPreferencesController {
  toggle: (key: NotificationPreferenceKey) => boolean;
  reset: (nextPreferences: NotificationPreferences) => void;
  getState: () => NotificationPreferencesControllerState;
}

export function createNotificationPreferencesController(
  options: NotificationPreferencesControllerOptions,
): NotificationPreferencesController {
  let committed: NotificationPreferences = { ...options.initialPreferences };
  let inFlight: PendingToggleTask | null = null;
  const queue: PendingToggleTask[] = [];
  let sessionId = 0;

  const computeState = (): NotificationPreferencesControllerState => {
    const preferences: NotificationPreferences = { ...committed };
    const savingKeys: SavingPreferenceKeys = {};

    if (inFlight) {
      preferences[inFlight.key] = inFlight.targetValue;
      savingKeys[inFlight.key] = true;
    }

    for (const task of queue) {
      preferences[task.key] = task.targetValue;
      savingKeys[task.key] = true;
    }

    return { preferences, savingKeys };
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
      const payload: NotificationPreferences = {
        ...committed,
        [task.key]: task.targetValue,
      };

      try {
        const saved = await options.savePreferences(payload);
        if (activeSessionId !== sessionId) {
          return;
        }
        committed = { ...saved };
        inFlight = null;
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

  return {
    toggle(key: NotificationPreferenceKey): boolean {
      if (inFlight?.key === key || queue.some((item) => item.key === key)) {
        return false;
      }

      const currentValue = computeState().preferences[key];
      queue.push({ key, targetValue: !currentValue });
      emit();
      void drain();
      return true;
    },

    reset(nextPreferences: NotificationPreferences) {
      sessionId += 1;
      committed = { ...nextPreferences };
      inFlight = null;
      queue.length = 0;
      emit();
    },

    getState: computeState,
  };
}
