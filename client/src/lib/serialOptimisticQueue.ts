export type SerialOptimisticSavingKeys<TState extends object> = Partial<
  Record<keyof TState, boolean>
>;

export interface SerialOptimisticQueueState<TState extends object> {
  value: TState;
  savingKeys: SerialOptimisticSavingKeys<TState>;
}

interface PendingOptimisticTask<
  TState extends object,
  TKey extends keyof TState = keyof TState,
> {
  key: TKey;
  targetValue: TState[TKey];
}

export interface SerialOptimisticQueueOptions<
  TState extends object,
  TPayload = TState,
> {
  initialValue: TState;
  applyValue?: (
    base: TState,
    key: keyof TState,
    value: TState[keyof TState],
  ) => TState;
  buildPayload: (
    committed: TState,
    key: keyof TState,
    targetValue: TState[keyof TState],
  ) => TPayload;
  save: (
    payload: TPayload,
    key: keyof TState,
    targetValue: TState[keyof TState],
  ) => Promise<TState>;
  onStateChange: (state: SerialOptimisticQueueState<TState>) => void;
  canEnqueue?: () => boolean;
  onCommitted?: (committed: TState) => void;
  onError?: (error: unknown, key: keyof TState) => void;
}

export interface SerialOptimisticQueueController<TState extends object> {
  setValue: <K extends keyof TState>(key: K, value: TState[K]) => boolean;
  reset: (nextValue?: TState) => void;
  getState: () => SerialOptimisticQueueState<TState>;
}

function defaultApplyValue<TState extends object>(
  base: TState,
  key: keyof TState,
  value: TState[keyof TState],
): TState {
  return {
    ...base,
    [key]: value,
  };
}

export function createSerialOptimisticQueue<
  TState extends object,
  TPayload = TState,
>(
  options: SerialOptimisticQueueOptions<TState, TPayload>,
): SerialOptimisticQueueController<TState> {
  const applyValue = options.applyValue ?? defaultApplyValue;
  let committed: TState = { ...options.initialValue };
  let inFlight: PendingOptimisticTask<TState> | null = null;
  const queue: PendingOptimisticTask<TState>[] = [];
  let sessionId = 0;

  const computeState = (): SerialOptimisticQueueState<TState> => {
    let value: TState = { ...committed };
    const savingKeys: SerialOptimisticSavingKeys<TState> = {};

    if (inFlight) {
      value = applyValue(value, inFlight.key, inFlight.targetValue);
      savingKeys[inFlight.key] = true;
    }

    for (const task of queue) {
      value = applyValue(value, task.key, task.targetValue);
      savingKeys[task.key] = true;
    }

    return { value, savingKeys };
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
      const payload = options.buildPayload(
        committed,
        task.key,
        task.targetValue,
      );

      try {
        const saved = await options.save(payload, task.key, task.targetValue);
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

  const enqueueValue = <K extends keyof TState>(
    key: K,
    value: TState[K],
  ): boolean => {
    if (options.canEnqueue && !options.canEnqueue()) {
      return false;
    }
    if (inFlight?.key === key || queue.some((item) => item.key === key)) {
      return false;
    }
    const currentValue = computeState().value[key];
    if (currentValue === value) {
      return false;
    }

    queue.push({ key, targetValue: value });
    emit();
    void drain();
    return true;
  };

  return {
    setValue: enqueueValue,

    reset(nextValue?: TState) {
      sessionId += 1;
      if (nextValue !== undefined) {
        committed = { ...nextValue };
      }
      inFlight = null;
      queue.length = 0;
      emit();
    },

    getState: computeState,
  };
}
