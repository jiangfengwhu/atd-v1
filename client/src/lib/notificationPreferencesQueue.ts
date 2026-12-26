import type {
  NotificationFilterAction,
  NotificationPreferences,
} from '@/lib/api';

export type BooleanNotificationPreferenceKey =
  | 'like'
  | 'comment'
  | 'mention'
  | 'repost'
  | 'quote'
  | 'follow'
  | 'newPost'
  | 'poll'
  | 'postEdit'
  | 'onlyFromFollowing';

export type PolicyNotificationPreferenceKey =
  'forNotFollowing' | 'forNotFollowers' | 'forNewAccounts' | 'forNoAvatar';

export type NotificationPreferenceKey = keyof NotificationPreferences;

export type SavingPreferenceKeys = Partial<
  Record<NotificationPreferenceKey, boolean>
>;

export interface NotificationPreferencesControllerState {
  preferences: NotificationPreferences;
  savingKeys: SavingPreferenceKeys;
}

interface PendingPreferenceTask {
  key: NotificationPreferenceKey;
  targetValue: NotificationPreferences[NotificationPreferenceKey];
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
  toggle: (key: BooleanNotificationPreferenceKey) => boolean;
  setValue: <K extends NotificationPreferenceKey>(
    key: K,
    value: NotificationPreferences[K],
  ) => boolean;
  reset: (nextPreferences: NotificationPreferences) => void;
  getState: () => NotificationPreferencesControllerState;
}

function applyPreferenceValue(
  base: NotificationPreferences,
  key: NotificationPreferenceKey,
  value: NotificationPreferences[NotificationPreferenceKey],
): NotificationPreferences {
  const next: NotificationPreferences = {
    ...base,
    [key]: value,
  };
  if (key === 'forNotFollowing') {
    next.onlyFromFollowing = (value as NotificationFilterAction) === 'drop';
  } else if (key === 'onlyFromFollowing') {
    next.forNotFollowing = (value as boolean) ? 'drop' : 'accept';
  }
  return next;
}

export function createNotificationPreferencesController(
  options: NotificationPreferencesControllerOptions,
): NotificationPreferencesController {
  let committed: NotificationPreferences = { ...options.initialPreferences };
  let inFlight: PendingPreferenceTask | null = null;
  const queue: PendingPreferenceTask[] = [];
  let sessionId = 0;

  const computeState = (): NotificationPreferencesControllerState => {
    let preferences: NotificationPreferences = { ...committed };
    const savingKeys: SavingPreferenceKeys = {};

    if (inFlight) {
      preferences = applyPreferenceValue(
        preferences,
        inFlight.key,
        inFlight.targetValue,
      );
      savingKeys[inFlight.key] = true;
    }

    for (const task of queue) {
      preferences = applyPreferenceValue(
        preferences,
        task.key,
        task.targetValue,
      );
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
      const payload = applyPreferenceValue(
        committed,
        task.key,
        task.targetValue,
      );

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

  const enqueueValue = <K extends NotificationPreferenceKey>(
    key: K,
    value: NotificationPreferences[K],
  ): boolean => {
    if (inFlight?.key === key || queue.some((item) => item.key === key)) {
      return false;
    }
    const currentValue = computeState().preferences[key];
    if (currentValue === value) {
      return false;
    }

    queue.push({ key, targetValue: value });
    emit();
    void drain();
    return true;
  };

  return {
    toggle(key: BooleanNotificationPreferenceKey): boolean {
      const currentValue = computeState().preferences[key];
      return enqueueValue(key, !currentValue);
    },

    setValue: enqueueValue,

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
