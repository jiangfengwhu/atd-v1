import * as React from 'react';

export interface UserPreferencesUserBase {
  id?: string | null;
}

export interface UserPreferencesSyncDetailBase {
  userId: string | null;
  activeUserChanged?: boolean;
}

interface UserSnapshotEntry<TPrefs> {
  prefs: TPrefs;
  version: number;
}

export interface ExtraStorageEventContext<TPrefs> {
  getActiveUserId: () => string | null;
  getActivePreferences: () => TPrefs;
  getExplicitSnapshot: (userId: string | null) => TPrefs | undefined;
  upsertExplicitUserSnapshot: (
    userId: string | null,
    nextPrefs: TPrefs,
  ) => boolean;
  setActivePreferences: (nextPrefs: TPrefs) => void;
  notifyStoreListeners: () => void;
}

export interface UserPreferencesStoreConfig<
  TPrefs,
  TUserLike extends UserPreferencesUserBase,
  TSyncDetail extends TPrefs & UserPreferencesSyncDetailBase,
> {
  storagePrefix: string;
  syncEventName: string;
  defaultPreferences: TPrefs;
  guestSnapshotKey?: string;
  areEqual: (a: TPrefs, b: TPrefs) => boolean;
  normalize: (prefs: TPrefs) => TPrefs;
  parseCached: (raw: string | null) => TPrefs | null;
  resolvePreferences: (user?: TUserLike | null) => TPrefs;
  hasServerPreferenceFields: (user?: TUserLike | null) => boolean;
  getServerFieldsKey: (user?: TUserLike | null) => string;
  getStorageKey: (userId?: string | null) => string;
  getUninitializedActivePreferences?: () => TPrefs;
  subscribeSyncEvent?: (listener: (event: Event) => void) => () => void;
  subscribeStorageEvent?: (
    listener: (event: StorageEvent) => void,
  ) => () => void;
  shouldKeepWindowListenersAttached?: (state: {
    activeUserInitialized: boolean;
  }) => boolean;
  attachListenersOnSyncActiveUser?: boolean;
  onExtraStorageEvent?: (
    event: StorageEvent,
    context: ExtraStorageEventContext<TPrefs>,
  ) => void;
  onActivePreferencesApplied?: (prefs: TPrefs) => void;
  onWriteExtraStorage?: (prefs: TPrefs, userId: string | null) => void;
  onAfterCacheWrite?: (
    prefs: TPrefs,
    userId: string | null,
    state: { isActiveUser: boolean; activeUserInitialized: boolean },
  ) => void;
  onSyncActiveUserWithoutServerFields?: (prefs: TPrefs) => void;
  onResetForTests?: () => void;
  createSyncDetail?: (
    userId: string | null,
    prefs: TPrefs,
    activeUserChanged?: boolean,
  ) => TSyncDetail;
}

export interface ExplicitSnapshotCache<TPrefs> {
  propKey: string;
  baseVersion: number;
  resolved: TPrefs;
}

export interface UserPreferencesStore<
  TPrefs,
  TUserLike extends UserPreferencesUserBase,
> {
  subscribe: (listener: () => void) => () => void;
  getActive: () => TPrefs;
  setCached: (
    prefs: TPrefs,
    userId?: string | null,
    options?: { emitEvent?: boolean },
  ) => void;
  syncActiveUser: (user?: TUserLike | null) => TPrefs;
  resetForTests: () => void;
  getSnapshotKey: (userId: string | null) => string | null;
  getServerFieldsKey: (user?: TUserLike | null) => string;
  syncExplicitUserCache: (user: TUserLike | null | undefined) => void;
  readExplicitSnapshot: (
    explicitRef: React.MutableRefObject<ExplicitSnapshotCache<TPrefs> | null>,
    user: TUserLike | null | undefined,
    serverFieldsKey: string,
  ) => TPrefs;
}

export function noopSubscribe(): () => void {
  return () => {};
}

export function createUserPreferencesStore<
  TPrefs extends object,
  TUserLike extends UserPreferencesUserBase,
  TSyncDetail extends TPrefs & UserPreferencesSyncDetailBase,
>(
  config: UserPreferencesStoreConfig<TPrefs, TUserLike, TSyncDetail>,
): UserPreferencesStore<TPrefs, TUserLike> {
  const {
    storagePrefix,
    syncEventName,
    defaultPreferences,
    guestSnapshotKey,
    areEqual,
    normalize,
    parseCached,
    resolvePreferences,
    hasServerPreferenceFields,
    getServerFieldsKey,
    getStorageKey,
    getUninitializedActivePreferences,
    subscribeSyncEvent,
    subscribeStorageEvent,
    shouldKeepWindowListenersAttached,
    attachListenersOnSyncActiveUser = false,
    onExtraStorageEvent,
    onActivePreferencesApplied,
    onWriteExtraStorage,
    onAfterCacheWrite,
    onSyncActiveUserWithoutServerFields,
    onResetForTests,
  } = config;

  const userStoragePrefix = `${storagePrefix}:`;
  const supportsGuestSnapshots = guestSnapshotKey !== undefined;

  let activeUserId: string | null = null;
  let activeUserInitialized = false;
  let activePreferences: TPrefs = defaultPreferences;

  const storeListeners = new Set<() => void>();
  const explicitUserSnapshots = new Map<string, UserSnapshotEntry<TPrefs>>();
  let unsubscribeWindowSync: (() => void) | null = null;
  let unsubscribeWindowStorage: (() => void) | null = null;

  function getSnapshotKey(userId: string | null): string | null {
    if (supportsGuestSnapshots) {
      return userId ?? guestSnapshotKey;
    }
    return userId ? userId : null;
  }

  function buildSyncDetail(
    userId: string | null,
    prefs: TPrefs,
    activeUserChanged?: boolean,
  ): TSyncDetail {
    if (config.createSyncDetail) {
      return config.createSyncDetail(userId, prefs, activeUserChanged);
    }
    return (
      activeUserChanged !== undefined
        ? { userId, ...prefs, activeUserChanged }
        : { userId, ...prefs }
    ) as TSyncDetail;
  }

  function notifyStoreListeners(): void {
    for (const listener of storeListeners) {
      listener();
    }
  }

  function upsertExplicitUserSnapshot(
    userId: string | null,
    nextPrefs: TPrefs,
  ): boolean {
    const key = getSnapshotKey(userId);
    if (key === null) return false;
    const existing = explicitUserSnapshots.get(key);
    if (existing && areEqual(existing.prefs, nextPrefs)) {
      return false;
    }
    explicitUserSnapshots.set(key, {
      prefs: nextPrefs,
      version: (existing?.version ?? 0) + 1,
    });
    return true;
  }

  function dispatchSyncEvent(detail: TSyncDetail): void {
    if (typeof window === 'undefined') return;
    try {
      window.dispatchEvent(
        new CustomEvent<TSyncDetail>(syncEventName, { detail }),
      );
    } catch {
      // Ignore event dispatch errors
    }
  }

  function getActive(): TPrefs {
    if (!activeUserInitialized && getUninitializedActivePreferences) {
      return getUninitializedActivePreferences();
    }
    if (!supportsGuestSnapshots && !activeUserId) {
      return defaultPreferences;
    }
    return activePreferences;
  }

  function handleWindowSyncEvent(event: Event): void {
    const detail = (event as CustomEvent<TSyncDetail>).detail;
    if (!detail) return;

    const targetUserId = detail.userId ?? null;
    const nextPrefs =
      !supportsGuestSnapshots && !targetUserId
        ? defaultPreferences
        : normalize(detail);

    let changed = false;

    if (upsertExplicitUserSnapshot(targetUserId, nextPrefs)) {
      changed = true;
    }

    if (detail.activeUserChanged || targetUserId === activeUserId) {
      const prevActive = getActive();
      if (detail.activeUserChanged) {
        activeUserId = targetUserId;
      }
      activeUserInitialized = true;
      if (!areEqual(prevActive, nextPrefs)) {
        activePreferences = nextPrefs;
        changed = true;
      } else {
        activePreferences = prevActive;
      }
      onActivePreferencesApplied?.(activePreferences);
    }

    if (changed) {
      notifyStoreListeners();
    }
  }

  const extraStorageContext: ExtraStorageEventContext<TPrefs> = {
    getActiveUserId: () => activeUserId,
    getActivePreferences: getActive,
    getExplicitSnapshot: (userId) => {
      const key = getSnapshotKey(userId);
      return key === null ? undefined : explicitUserSnapshots.get(key)?.prefs;
    },
    upsertExplicitUserSnapshot,
    setActivePreferences: (nextPrefs) => {
      activePreferences = nextPrefs;
      activeUserInitialized = true;
    },
    notifyStoreListeners,
  };

  function handleWindowStorageEvent(event: StorageEvent): void {
    const key = event.key;
    if (!key) return;

    const matchesGuestKey = supportsGuestSnapshots && key === storagePrefix;
    const matchesUserKey = key.startsWith(userStoragePrefix);

    if (matchesGuestKey || matchesUserKey) {
      const targetUserId = matchesGuestKey
        ? null
        : key.slice(userStoragePrefix.length);
      if (!supportsGuestSnapshots && !targetUserId) {
        return;
      }

      const parsed = parseCached(event.newValue) ?? defaultPreferences;
      const nextPrefs = areEqual(parsed, defaultPreferences)
        ? defaultPreferences
        : parsed;

      let changed = false;

      if (upsertExplicitUserSnapshot(targetUserId, nextPrefs)) {
        changed = true;
      }

      if (targetUserId === activeUserId) {
        const prevActive = getActive();
        activeUserInitialized = true;
        if (!areEqual(prevActive, nextPrefs)) {
          activePreferences = nextPrefs;
          changed = true;
        } else {
          activePreferences = prevActive;
        }
        onActivePreferencesApplied?.(activePreferences);
      }

      if (changed) {
        notifyStoreListeners();
      }
      return;
    }

    onExtraStorageEvent?.(event, extraStorageContext);
  }

  function attachWindowListeners(): void {
    if (typeof window === 'undefined') return;
    if (!unsubscribeWindowSync) {
      unsubscribeWindowSync = subscribeSyncEvent
        ? subscribeSyncEvent(handleWindowSyncEvent)
        : (() => {
            window.addEventListener(syncEventName, handleWindowSyncEvent);
            return () => {
              if (typeof window !== 'undefined') {
                window.removeEventListener(
                  syncEventName,
                  handleWindowSyncEvent,
                );
              }
            };
          })();
    }
    if (!unsubscribeWindowStorage) {
      unsubscribeWindowStorage = subscribeStorageEvent
        ? subscribeStorageEvent(handleWindowStorageEvent)
        : (() => {
            window.addEventListener('storage', handleWindowStorageEvent);
            return () => {
              if (typeof window !== 'undefined') {
                window.removeEventListener('storage', handleWindowStorageEvent);
              }
            };
          })();
    }
  }

  function detachWindowListeners(): void {
    if (unsubscribeWindowSync) {
      unsubscribeWindowSync();
      unsubscribeWindowSync = null;
    }
    if (unsubscribeWindowStorage) {
      unsubscribeWindowStorage();
      unsubscribeWindowStorage = null;
    }
  }

  function subscribe(listener: () => void): () => void {
    if (storeListeners.size === 0) {
      attachWindowListeners();
    }
    storeListeners.add(listener);
    return () => {
      storeListeners.delete(listener);
      const keepAttached = shouldKeepWindowListenersAttached
        ? shouldKeepWindowListenersAttached({ activeUserInitialized })
        : false;
      if (storeListeners.size === 0 && !keepAttached) {
        detachWindowListeners();
      }
    };
  }

  function setCached(
    prefs: TPrefs,
    userId?: string | null,
    options?: { emitEvent?: boolean },
  ): void {
    const normalized = normalize(prefs);
    const targetUserId = userId ?? null;
    const snapshotKey = getSnapshotKey(targetUserId);
    if (snapshotKey === null) return;

    let changed = false;

    if (targetUserId === activeUserId) {
      const prevActive = getActive();
      activeUserInitialized = true;
      if (!areEqual(prevActive, normalized)) {
        activePreferences = normalized;
        changed = true;
      } else {
        activePreferences = prevActive;
      }
      onActivePreferencesApplied?.(activePreferences);
    }

    if (options?.emitEvent !== false) {
      if (upsertExplicitUserSnapshot(targetUserId, normalized)) {
        changed = true;
      }
    } else if (!explicitUserSnapshots.has(snapshotKey)) {
      explicitUserSnapshots.set(snapshotKey, { prefs: normalized, version: 0 });
    }

    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(
          getStorageKey(targetUserId),
          JSON.stringify(normalized),
        );
        onWriteExtraStorage?.(normalized, targetUserId);
      } catch {
        // Ignore storage access errors
      }
      onAfterCacheWrite?.(normalized, targetUserId, {
        isActiveUser: targetUserId === activeUserId,
        activeUserInitialized,
      });
    }

    if (options?.emitEvent !== false) {
      if (changed) {
        notifyStoreListeners();
      }
      dispatchSyncEvent(buildSyncDetail(targetUserId, normalized));
    } else if (changed) {
      notifyStoreListeners();
    }
  }

  function syncActiveUser(user?: TUserLike | null): TPrefs {
    const prevEffective = getActive();
    const nextUserId = user?.id ?? null;
    const nextPrefs = resolvePreferences(user);
    const userChanged =
      (supportsGuestSnapshots && !activeUserInitialized) ||
      activeUserId !== nextUserId;
    const prefsChanged = !areEqual(prevEffective, nextPrefs);

    activeUserId = nextUserId;
    activeUserInitialized = true;
    activePreferences = prefsChanged ? nextPrefs : prevEffective;

    if (attachListenersOnSyncActiveUser) {
      attachWindowListeners();
    }
    onActivePreferencesApplied?.(activePreferences);

    const snapshotKey = getSnapshotKey(nextUserId);
    if (snapshotKey !== null) {
      const existing = explicitUserSnapshots.get(snapshotKey);
      if (!existing) {
        explicitUserSnapshots.set(snapshotKey, {
          prefs: activePreferences,
          version: 0,
        });
      } else if (!areEqual(existing.prefs, activePreferences)) {
        explicitUserSnapshots.set(snapshotKey, {
          prefs: activePreferences,
          version: existing.version + 1,
        });
      }
    }

    if (nextUserId && hasServerPreferenceFields(user)) {
      setCached(activePreferences, nextUserId, { emitEvent: false });
    } else {
      onSyncActiveUserWithoutServerFields?.(activePreferences);
    }

    if (prefsChanged) {
      notifyStoreListeners();
      dispatchSyncEvent(
        buildSyncDetail(nextUserId, activePreferences, userChanged),
      );
    }

    return activePreferences;
  }

  function resetForTests(): void {
    activeUserId = null;
    activeUserInitialized = false;
    activePreferences = defaultPreferences;
    explicitUserSnapshots.clear();
    if (storeListeners.size === 0) {
      detachWindowListeners();
    }
    onResetForTests?.();
  }

  function syncExplicitUserCache(user: TUserLike | null | undefined): void {
    const explicitUserId = user?.id ?? null;
    if (!explicitUserId || !hasServerPreferenceFields(user)) return;
    const resolved = resolvePreferences(user);
    setCached(resolved, explicitUserId, { emitEvent: false });
  }

  function readExplicitSnapshot(
    explicitRef: React.MutableRefObject<ExplicitSnapshotCache<TPrefs> | null>,
    user: TUserLike | null | undefined,
    serverFieldsKey: string,
  ): TPrefs {
    const explicitUserId = user?.id ?? null;
    const snapshotKey = getSnapshotKey(explicitUserId);
    if (snapshotKey === null) {
      return defaultPreferences;
    }
    const propKey = `${snapshotKey}|${serverFieldsKey}`;
    const storeEntry = explicitUserSnapshots.get(snapshotKey);
    const currentVersion = storeEntry?.version ?? 0;

    if (!explicitRef.current || explicitRef.current.propKey !== propKey) {
      const resolved = resolvePreferences(user);
      explicitRef.current = {
        propKey,
        baseVersion: currentVersion,
        resolved,
      };
    }

    if (storeEntry && storeEntry.version > explicitRef.current.baseVersion) {
      return areEqual(storeEntry.prefs, explicitRef.current.resolved)
        ? explicitRef.current.resolved
        : storeEntry.prefs;
    }

    return explicitRef.current.resolved;
  }

  return {
    subscribe,
    getActive,
    setCached,
    syncActiveUser,
    resetForTests,
    getSnapshotKey,
    getServerFieldsKey,
    syncExplicitUserCache,
    readExplicitSnapshot,
  };
}

export function useExplicitUserPreferencesSnapshotGetter<
  TPrefs,
  TUserLike extends UserPreferencesUserBase,
>(
  store: UserPreferencesStore<TPrefs, TUserLike>,
  user?: TUserLike | null,
): {
  hasExplicitUser: boolean;
  explicitUserId: string | null;
  subscribe: (listener: () => void) => () => void;
  getPrefsSnapshot: () => TPrefs;
} {
  const hasExplicitUser = user !== undefined;
  const explicitUserId = hasExplicitUser ? (user?.id ?? null) : null;
  const serverFieldsKey = hasExplicitUser ? store.getServerFieldsKey(user) : '';

  const latestUserRef = React.useRef(user);
  latestUserRef.current = user;

  React.useEffect(() => {
    if (!hasExplicitUser || !explicitUserId || serverFieldsKey === '') return;
    store.syncExplicitUserCache(latestUserRef.current);
  }, [store, hasExplicitUser, explicitUserId, serverFieldsKey]);

  const explicitRef = React.useRef<ExplicitSnapshotCache<TPrefs> | null>(null);

  const getPrefsSnapshot = (): TPrefs => {
    if (!hasExplicitUser) {
      return store.getActive();
    }
    return store.readExplicitSnapshot(explicitRef, user, serverFieldsKey);
  };

  const subscribe =
    hasExplicitUser && store.getSnapshotKey(explicitUserId) === null
      ? noopSubscribe
      : store.subscribe;

  return {
    hasExplicitUser,
    explicitUserId,
    subscribe,
    getPrefsSnapshot,
  };
}
