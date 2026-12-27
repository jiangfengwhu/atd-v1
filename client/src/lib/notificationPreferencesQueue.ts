import type {
  NotificationFilterAction,
  NotificationPreferences,
} from '@/lib/api';
import {
  createSerialOptimisticQueue,
  type SerialOptimisticQueueState,
} from '@/lib/serialOptimisticQueue';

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

function toPreferencesState(
  state: SerialOptimisticQueueState<NotificationPreferences>,
): NotificationPreferencesControllerState {
  return {
    preferences: state.value,
    savingKeys: state.savingKeys,
  };
}

export function createNotificationPreferencesController(
  options: NotificationPreferencesControllerOptions,
): NotificationPreferencesController {
  const queue = createSerialOptimisticQueue<NotificationPreferences>({
    initialValue: options.initialPreferences,
    applyValue: applyPreferenceValue,
    buildPayload: applyPreferenceValue,
    save: (payload) => options.savePreferences(payload),
    onStateChange: (state) => {
      options.onStateChange(toPreferencesState(state));
    },
    onError: options.onError,
  });

  return {
    toggle(key: BooleanNotificationPreferenceKey): boolean {
      const currentValue = queue.getState().value[key];
      return queue.setValue(key, !currentValue);
    },

    setValue: queue.setValue,

    reset(nextPreferences: NotificationPreferences) {
      queue.reset(nextPreferences);
    },

    getState: () => toPreferencesState(queue.getState()),
  };
}
